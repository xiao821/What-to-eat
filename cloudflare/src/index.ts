interface Env {
  DB: D1Database;
  PHOTOS: R2Bucket;
  BOOTSTRAP_SECRET: string;
  APP_NAME: string;
}

const iconKeys = new Set(['rice','hotpot','bbq','noodles','drink','snack','breakfast','night','western','sushi','dessert','other','burger','pizza']);
const validIcon = (value: unknown): value is string => typeof value === 'string' && iconKeys.has(value);

type AuthUser = { id: string; email: string };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
});
const fail = (message: string, status = 400) => json({ error: message }, status);
const id = () => crypto.randomUUID();
const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const fromB64 = (value: string) => Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0));
const digest = async (value: string) => b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))));

async function passwordHash(password: string, salt: Uint8Array): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  // Cloudflare Workers currently caps PBKDF2 at 100,000 iterations.
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 100_000, hash: 'SHA-256' }, key, 256);
  return b64(new Uint8Array(bits));
}

async function userFromRequest(request: Request, env: Env): Promise<AuthUser | null> {
  const token = request.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return null;
  const row = await env.DB.prepare(`SELECT u.id, u.email FROM sessions s JOIN users u ON u.id=s.user_id
    WHERE s.token_hash=? AND s.expires_at > strftime('%Y-%m-%dT%H:%M:%fZ','now')`).bind(await digest(token)).first<AuthUser>();
  return row ?? null;
}

async function issueSession(env: Env, user: AuthUser) {
  const token = b64(crypto.getRandomValues(new Uint8Array(32)));
  const tokenHash = await digest(token);
  await env.DB.prepare(`INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,datetime('now','+90 days'))`).bind(tokenHash, user.id).run();
  return { token, user };
}

async function handle(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/$/, '') || '/';
  const method = request.method.toUpperCase();
  if (method === 'OPTIONS') return new Response(null, { status: 204 });
  if (method === 'GET' && path === '/health') return json({ ok: true, app: env.APP_NAME || '吃了没' });

  if (method === 'POST' && path === '/auth/bootstrap') {
    if (!env.BOOTSTRAP_SECRET || request.headers.get('x-bootstrap-secret') !== env.BOOTSTRAP_SECRET) return fail('Invalid bootstrap secret', 401);
    const body = await request.json<{ email?: string; password?: string }>().catch(() => null);
    const email = body?.email?.trim().toLowerCase();
    const password = body?.password ?? '';
    if (!email || !email.includes('@') || password.length < 12) return fail('Provide a valid email and a password of at least 12 characters');
    const existing = await env.DB.prepare('SELECT id FROM users LIMIT 1').first();
    if (existing) return fail('Account is already initialized', 409);
    const userId = id();
    const salt = crypto.getRandomValues(new Uint8Array(16));
    await env.DB.prepare('INSERT INTO users(id,email,password_salt,password_hash) VALUES(?,?,?,?)')
      .bind(userId, email, b64(salt), await passwordHash(password, salt)).run();
    const session = await issueSession(env, { id: userId, email });
    const defaults = ['米饭/快餐','火锅','烤肉','粉面','奶茶/饮品','小吃','早餐','夜宵','西餐','日料/韩餐','甜品','其他'];
    await env.DB.batch(defaults.map((name, index) => env.DB.prepare('INSERT INTO categories(id,user_id,name,sort_order) VALUES(?,?,?,?)').bind(id(), userId, name, index)));
    return json(session, 201);
  }

  if (method === 'POST' && path === '/auth/login') {
    const body = await request.json<{ email?: string; password?: string }>().catch(() => null);
    const email = body?.email?.trim().toLowerCase();
    const row = email ? await env.DB.prepare('SELECT id,email,password_salt,password_hash FROM users WHERE email=?').bind(email).first<{id:string;email:string;password_salt:string;password_hash:string}>() : null;
    if (!row || !body?.password || await passwordHash(body.password, fromB64(row.password_salt)) !== row.password_hash) return fail('Email or password is incorrect', 401);
    return json(await issueSession(env, { id: row.id, email: row.email }));
  }

  const user = await userFromRequest(request, env);
  if (!user) return fail('Sign in required', 401);
  if (method === 'POST' && path === '/auth/logout') {
    const token = request.headers.get('authorization')!.slice(7);
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(await digest(token)).run();
    return json({ ok: true });
  }
  if (method === 'GET' && path === '/categories') {
    const result = await env.DB.prepare('SELECT id,name,icon_key,sort_order FROM categories WHERE user_id=? ORDER BY sort_order,name').bind(user.id).all();
    return json(result.results);
  }
  if (method === 'POST' && path === '/categories') {
    const body = await request.json<{name?:string;icon_key?:string}>().catch(() => null);
    const name = body?.name?.trim();
    if (!name || name.length > 40) return fail('Category name must be 1–40 characters');
    if (body?.icon_key !== undefined && !validIcon(body.icon_key)) return fail('请选择有效的分类图标');
    const icon = body?.icon_key ?? null;
    const categoryId = id();
    try { await env.DB.prepare('INSERT INTO categories(id,user_id,name,icon_key) VALUES(?,?,?,?)').bind(categoryId,user.id,name,icon).run(); }
    catch { return fail('Category already exists',409); }
    return json({ id: categoryId, name, icon_key: icon },201);
  }
  const categoryMatch = path.match(/^\/categories\/([\w-]+)$/);
  if (method === 'PATCH' && categoryMatch) {
    const existing = await env.DB.prepare('SELECT id,name,icon_key FROM categories WHERE id=? AND user_id=?').bind(categoryMatch[1],user.id).first<{id:string;name:string;icon_key:string|null}>();
    if (!existing) return fail('分类不存在',404);
    const body = await request.json<{name?:string;icon_key?:string}>().catch(()=>null);
    if (!body) return fail('分类信息格式不正确');
    const name = body.name === undefined ? existing.name : typeof body.name === 'string' ? body.name.trim() : '';
    if (!name || name.length > 40) return fail('分类名称需为 1–40 个字符');
    if (body.icon_key !== undefined && !validIcon(body.icon_key)) return fail('请选择有效的分类图标');
    const icon = body.icon_key ?? existing.icon_key;
    try { await env.DB.prepare('UPDATE categories SET name=?,icon_key=? WHERE id=? AND user_id=?').bind(name,icon,existing.id,user.id).run(); }
    catch { return fail('分类名称已存在',409); }
    return json({id:existing.id,name,icon_key:icon});
  }
  if (method === 'DELETE' && categoryMatch) {
    await env.DB.prepare('DELETE FROM categories WHERE id=? AND user_id=?').bind(categoryMatch[1],user.id).run();
    return json({ok:true});
  }

  if (method === 'GET' && path === '/records') {
    const limit = Math.min(Math.max(Number(url.searchParams.get('limit') || 100),1),200);
    const result = await env.DB.prepare(`SELECT r.*, c.name AS category_name, c.icon_key AS category_icon_key FROM food_records r LEFT JOIN categories c ON c.id=r.category_id
      WHERE r.user_id=? ORDER BY r.eaten_at DESC LIMIT ?`).bind(user.id,limit).all();
    const records = result.results as Array<Record<string, unknown>>;
    if (!records.length) return json([]);
    // Subquery avoids D1's bound-parameter limit for a 200-record list.
    const images = await env.DB.prepare(`SELECT id,record_id,content_type,byte_size FROM food_images WHERE user_id=? AND record_id IN (SELECT id FROM food_records WHERE user_id=? ORDER BY eaten_at DESC LIMIT ?)`)
      .bind(user.id,user.id,limit).all<{id:string;record_id:string;content_type:string;byte_size:number}>();
    return json(records.map(r=>({...r,images:images.results.filter(i=>i.record_id===r.id)})));
  }
  if (method === 'POST' && path === '/records') {
    const body = await request.json<Record<string,unknown>>().catch(() => null);
    const dish = typeof body?.dish_name === 'string' ? body.dish_name.trim() : '';
    const rating = body?.rating;
    if (!dish || dish.length > 120 || !['good','ok','bad'].includes(String(rating))) return fail('Dish name and a valid rating are required');
    const categoryId = typeof body?.category_id === 'string' ? body.category_id : null;
    if (categoryId && !await env.DB.prepare('SELECT id FROM categories WHERE id=? AND user_id=?').bind(categoryId,user.id).first()) return fail('Invalid category',422);
    const recordId = id();
    const eatenAt = typeof body?.eaten_at === 'string' ? body.eaten_at : new Date().toISOString();
    const price = Number.isInteger(body?.price_cents) ? body?.price_cents as number : null;
    await env.DB.prepare(`INSERT INTO food_records(id,user_id,category_id,shop_name,dish_name,rating,price_cents,location_text,notes,eaten_at)
      VALUES(?,?,?,?,?,?,?,?,?,?)`).bind(recordId,user.id,categoryId,String(body?.shop_name||'').slice(0,120),dish,String(rating),price,String(body?.location_text||'').slice(0,200),String(body?.notes||'').slice(0,2000),eatenAt).run();
    return json({id:recordId},201);
  }
  const recordMatch = path.match(/^\/records\/([\w-]+)$/);
  if (recordMatch && method === 'GET') {
    const record = await env.DB.prepare(`SELECT r.*,c.name AS category_name,c.icon_key AS category_icon_key FROM food_records r LEFT JOIN categories c ON c.id=r.category_id WHERE r.id=? AND r.user_id=?`).bind(recordMatch[1],user.id).first<Record<string,unknown>>();
    if (!record) return fail('记录不存在',404);
    const images = await env.DB.prepare('SELECT id,record_id,content_type,byte_size FROM food_images WHERE record_id=? AND user_id=? ORDER BY created_at').bind(recordMatch[1],user.id).all();
    return json({...record,images:images.results});
  }
  if (recordMatch && method === 'PATCH') {
    const existing = await env.DB.prepare('SELECT * FROM food_records WHERE id=? AND user_id=?').bind(recordMatch[1],user.id).first<Record<string,unknown>>();
    if (!existing) return fail('记录不存在',404);
    const body = await request.json<Record<string,unknown>>().catch(() => null);
    if (!body || Array.isArray(body)) return fail('记录格式不正确');
    // Merge omitted fields so changing only the price never erases other data.
    const next = {...existing,...body};
    const dish = typeof next.dish_name === 'string' ? next.dish_name.trim() : '';
    if (!dish || dish.length > 120) return fail('菜名需为 1–120 个字符');
    if (!['good','ok','bad'].includes(String(next.rating))) return fail('评价无效');
    if (next.price_cents !== null && (!Number.isSafeInteger(next.price_cents) || Number(next.price_cents)<0 || Number(next.price_cents)>99_999_900)) return fail('价格格式不正确');
    if (typeof next.eaten_at !== 'string' || !Number.isFinite(Date.parse(next.eaten_at))) return fail('用餐日期无效');
    if (next.category_id !== null && typeof next.category_id !== 'string') return fail('分类无效',422);
    if (next.category_id && !await env.DB.prepare('SELECT id FROM categories WHERE id=? AND user_id=?').bind(next.category_id,user.id).first()) return fail('分类不存在',422);
    await env.DB.prepare(`UPDATE food_records SET category_id=?,shop_name=?,dish_name=?,rating=?,price_cents=?,location_text=?,notes=?,eaten_at=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND user_id=?`)
      .bind(next.category_id,String(next.shop_name||'').slice(0,120),dish,next.rating,next.price_cents,String(next.location_text||'').slice(0,200),String(next.notes||'').slice(0,2000),next.eaten_at,recordMatch[1],user.id).run();
    return json({id:recordMatch[1],ok:true});
  }
  if (recordMatch && method === 'DELETE') {
    const rows = await env.DB.prepare('SELECT object_key FROM food_images WHERE record_id=? AND user_id=?').bind(recordMatch[1],user.id).all<{object_key:string}>();
    await Promise.all(rows.results.map(r=>env.PHOTOS.delete(r.object_key)));
    await env.DB.prepare('DELETE FROM food_records WHERE id=? AND user_id=?').bind(recordMatch[1],user.id).run();
    return json({ok:true});
  }

  const uploadMatch = path.match(/^\/records\/([\w-]+)\/images$/);
  if (uploadMatch && method === 'POST') {
    const recordId = uploadMatch[1];
    if (!await env.DB.prepare('SELECT id FROM food_records WHERE id=? AND user_id=?').bind(recordId,user.id).first()) return fail('Record not found',404);
    const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM food_images WHERE record_id=?').bind(recordId).first<{n:number}>();
    if ((count?.n ?? 0) >= 5) return fail('A record can have at most five photos',413);
    const form = await request.formData();
    const file = form.get('file') as File | null;
    if (file === null || typeof (file as unknown) === 'string') return fail('Upload a file field named file');
    const type = file.type.toLowerCase();
    if (!['image/jpeg','image/png','image/webp'].includes(type) || file.size > 5*1024*1024) return fail('Use JPEG, PNG, or WebP up to 5 MB',413);
    const imageId = id();
    const key = `${user.id}/${recordId}/${imageId}`;
    await env.PHOTOS.put(key,file.stream(),{httpMetadata:{contentType:type,cacheControl:'private, no-store'}});
    await env.DB.prepare('INSERT INTO food_images(id,record_id,user_id,object_key,content_type,byte_size) VALUES(?,?,?,?,?,?)').bind(imageId,recordId,user.id,key,type,file.size).run();
    return json({id:imageId},201);
  }
  if (method === 'GET' && path === '/wheels') {
    const rows = await env.DB.prepare('SELECT id,name FROM wheels WHERE user_id=? ORDER BY created_at').bind(user.id).all<{id:string;name:string}>();
    const allItems = rows.results.length ? await env.DB.prepare(`SELECT i.id,i.wheel_id,i.name,i.weight FROM wheel_items i JOIN wheels w ON w.id=i.wheel_id WHERE w.user_id=?`).bind(user.id).all<{id:string;wheel_id:string;name:string;weight:number}>() : {results:[]};
    return json(rows.results.map(w=>({...w,items:allItems.results.filter(i=>i.wheel_id===w.id)})));
  }
  if (method === 'POST' && path === '/wheels') {
    const body = await request.json<{name?:string}>().catch(()=>null); const name=body?.name?.trim();
    if(!name || name.length>60) return fail('Wheel name must be 1–60 characters');
    const wheelId=id(); await env.DB.prepare('INSERT INTO wheels(id,user_id,name) VALUES(?,?,?)').bind(wheelId,user.id,name).run();
    return json({id:wheelId,name,items:[]},201);
  }
  const wheelItemMatch=path.match(/^\/wheels\/([\w-]+)\/items$/);
  if(wheelItemMatch && method==='POST') {
    const wheelId=wheelItemMatch[1]; if(!await env.DB.prepare('SELECT id FROM wheels WHERE id=? AND user_id=?').bind(wheelId,user.id).first()) return fail('Wheel not found',404);
    const body=await request.json<{name?:string;weight?:number}>().catch(()=>null); const name=body?.name?.trim(); const weight=Number.isInteger(body?.weight)&&Number(body?.weight)>0?Number(body?.weight):1;
    if(!name || name.length>80) return fail('Item name must be 1–80 characters');
    const itemId=id(); await env.DB.prepare('INSERT INTO wheel_items(id,wheel_id,name,weight) VALUES(?,?,?,?)').bind(itemId,wheelId,name,weight).run(); return json({id:itemId,name,weight},201);
  }
  const wheelMatch=path.match(/^\/wheels\/([\w-]+)$/);
  if(wheelMatch && method==='DELETE') { await env.DB.prepare('DELETE FROM wheels WHERE id=? AND user_id=?').bind(wheelMatch[1],user.id).run(); return json({ok:true}); }
  const wheelItemDelete=path.match(/^\/wheel-items\/([\w-]+)$/);
  if(wheelItemDelete && method==='DELETE') { await env.DB.prepare('DELETE FROM wheel_items WHERE id=? AND wheel_id IN (SELECT id FROM wheels WHERE user_id=?)').bind(wheelItemDelete[1],user.id).run(); return json({ok:true}); }

  const imageMatch = path.match(/^\/images\/([\w-]+)$/);
  if (imageMatch && method === 'GET') {
    const image = await env.DB.prepare('SELECT object_key,content_type FROM food_images WHERE id=? AND user_id=?').bind(imageMatch[1],user.id).first<{object_key:string;content_type:string}>();
    if (!image) return fail('Image not found',404);
    const object = await env.PHOTOS.get(image.object_key);
    if (!object) return fail('Image not found',404);
    return new Response(object.body,{headers:{'content-type':image.content_type,'cache-control':'private, no-store','x-content-type-options':'nosniff'}});
  }
  if (imageMatch && method === 'DELETE') {
    const image = await env.DB.prepare('SELECT object_key FROM food_images WHERE id=? AND user_id=?').bind(imageMatch[1],user.id).first<{object_key:string}>();
    if (image) { await env.PHOTOS.delete(image.object_key); await env.DB.prepare('DELETE FROM food_images WHERE id=? AND user_id=?').bind(imageMatch[1],user.id).run(); }
    return json({ok:true});
  }
  return fail('Not found',404);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    try {
      const response = await handle(request, env);
      const headers = new Headers(response.headers);
      headers.set('access-control-allow-origin','*');
      headers.set('access-control-allow-methods','GET,POST,PATCH,DELETE,OPTIONS');
      headers.set('access-control-allow-headers','authorization,content-type,x-bootstrap-secret');
      headers.set('x-content-type-options','nosniff');
      return new Response(response.body,{status:response.status,headers});
    } catch (error) {
      console.error(error);
      return fail('Internal server error',500);
    }
  }
};
