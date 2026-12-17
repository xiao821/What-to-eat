interface Env {
  DB: D1Database;
  PHOTOS: R2Bucket;
  BOOTSTRAP_SECRET: string;
  APP_NAME: string;
  DEEPSEEK_BASE_URL?: string;
  DEEPSEEK_MODEL?: string;
  DEEPSEEK_API_KEY?: string;
}

const iconKeys = new Set(['rice','hotpot','bbq','noodles','drink','snack','breakfast','night','western','sushi','dessert','other','burger','pizza']);
const validIcon = (value: unknown): value is string => typeof value === 'string' && iconKeys.has(value);

type AuthUser = { id: string; email: string };
type Timings = Record<string, number>;
type MealDishInput = { dish_name: string; category_id: string | null; rating: 'good' | 'ok' | 'bad'; stall_name: string };
async function timed<T>(timings: Timings, name: string, operation: () => Promise<T>): Promise<T> {
  const start = performance.now();
  try { return await operation(); }
  finally { timings[name] = (timings[name] || 0) + performance.now() - start; }
}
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

function parseMealDishes(value: unknown, fallback?: Record<string, unknown>): { dishes?: MealDishInput[]; error?: string } {
  if (value !== undefined && !Array.isArray(value)) return { error: '菜品列表格式不正确' };
  const rows = Array.isArray(value) ? value : fallback && typeof fallback.dish_name === 'string' ? [fallback] : null;
  if (!rows || rows.length < 1 || rows.length > 20) return { error: '一顿饭需包含 1–20 道菜' };
  const dishes: MealDishInput[] = [];
  for (const value of rows) {
    if (!value || typeof value !== 'object') return { error: '菜品信息格式不正确' };
    const row = value as Record<string, unknown>;
    const dish_name = typeof row.dish_name === 'string' ? row.dish_name.trim() : '';
    const rating = row.rating ?? 'good';
    const category_id = row.category_id ?? null;
    const stall_name = typeof row.stall_name === 'string' ? row.stall_name.trim() : '';
    if (!dish_name || dish_name.length > 120) return { error: '菜名需为 1–120 个字符' };
    if (!['good','ok','bad'].includes(String(rating))) return { error: '菜品评价无效' };
    if (category_id !== null && typeof category_id !== 'string') return { error: '菜品分类无效' };
    if (stall_name.length > 120) return { error: '档口名称最多 120 个字符' };
    dishes.push({dish_name,category_id:category_id as string|null,rating:rating as MealDishInput['rating'],stall_name});
  }
  return {dishes};
}

async function validateDishCategories(env: Env, userId: string, dishes: MealDishInput[]): Promise<boolean> {
  const ids = [...new Set(dishes.flatMap((dish) => dish.category_id ? [dish.category_id] : []))];
  for (const categoryId of ids) {
    if (!await env.DB.prepare('SELECT id FROM categories WHERE id=? AND user_id=?').bind(categoryId,userId).first()) return false;
  }
  return true;
}

function mealDishStatements(db: D1Database, recordId: string, dishes: MealDishInput[]) {
  return dishes.map((dish,index) => db.prepare(`INSERT INTO meal_dishes(id,record_id,category_id,dish_name,rating,stall_name,sort_order)
    VALUES(?,?,?,?,?,?,?)`).bind(id(),recordId,dish.category_id,dish.dish_name,dish.rating,dish.stall_name,index));
}

type ChatTurn = { role: 'user' | 'assistant'; content: string };
type FoodSuggestion = { name: string; reason: string; source: string; emoji: string; number: string };

function parseModelJson(value: string): { reply: string; recommendations: Array<{name:string;reason:string}> } | null {
  const cleaned = value.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try {
    const result = JSON.parse(cleaned) as {reply?:unknown;recommendations?:unknown};
    if (typeof result.reply !== 'string' || !Array.isArray(result.recommendations)) return null;
    const recommendations = result.recommendations.slice(0,3).flatMap((item) => {
      if (!item || typeof item !== 'object') return [];
      const row = item as {name?:unknown;reason?:unknown};
      const name = typeof row.name === 'string' ? row.name.trim().slice(0,60) : '';
      const reason = typeof row.reason === 'string' ? row.reason.trim().slice(0,180) : '';
      return name && reason ? [{name,reason}] : [];
    });
    return { reply: result.reply.slice(0,500), recommendations };
  } catch { return null; }
}

function foodEmoji(name: string): string {
  if (/面|粉|面条|拉面/.test(name)) return '🍜';
  if (/饭|盖饭|炒饭/.test(name)) return '🍚';
  if (/火锅|汤|馄饨|饺/.test(name)) return '🍲';
  if (/寿司|刺身/.test(name)) return '🍣';
  if (/肉|烤/.test(name)) return '🍖';
  if (/沙拉|蔬菜/.test(name)) return '🥗';
  if (/鱼|海鲜/.test(name)) return '🐟';
  return '🍽️';
}

async function recommendFood(request: Request, env: Env, user: AuthUser, timings: Timings): Promise<Response> {
  if (!env.DEEPSEEK_API_KEY || !env.DEEPSEEK_BASE_URL || !env.DEEPSEEK_MODEL) return fail('AI 服务尚未配置',503);
  const body = await request.json<{messages?:unknown}>().catch(() => null);
  if (!Array.isArray(body?.messages) || body.messages.length < 1 || body.messages.length > 12) return fail('对话内容格式不正确');
  const messages: ChatTurn[] = [];
  for (const value of body.messages) {
    if (!value || typeof value !== 'object') return fail('对话内容格式不正确');
    const row = value as {role?:unknown;content?:unknown};
    if (!['user','assistant'].includes(String(row.role)) || typeof row.content !== 'string' || !row.content.trim() || row.content.length > 700) return fail('单条对话需为 1–700 个字符');
    messages.push({role:row.role as ChatTurn['role'],content:row.content.trim()});
  }
  if (messages[messages.length-1].role !== 'user') return fail('请先发送你的想法');

  const [wheelRows, recordRows] = await timed(timings,'db',() => Promise.all([
    env.DB.prepare(`SELECT i.name FROM wheel_items i JOIN wheels w ON w.id=i.wheel_id WHERE w.user_id=? ORDER BY w.created_at,i.name LIMIT 80`).bind(user.id).all<{name:string}>(),
    env.DB.prepare(`SELECT d.dish_name,d.rating FROM meal_dishes d JOIN food_records r ON r.id=d.record_id WHERE r.user_id=? ORDER BY r.eaten_at DESC,d.sort_order LIMIT 80`).bind(user.id).all<{dish_name:string;rating:string}>(),
  ]));
  const wheelItems = [...new Set(wheelRows.results.map((row) => row.name))];
  const recordRatings = recordRows.results.map((row) => ({dish:row.dish_name,rating:row.rating}));
  const system = [
    '你是“吃了没”里的今晚吃什么助手。请用简体中文，语气自然简短。',
    '根据用户当前明确提出的预算、口味、场景和排除项推荐 0 到 3 种菜品。可以推荐候选清单外的菜品方向，但绝不能编造具体餐厅、地址、实时营业状态、价格或地图点评。',
    '用户数据很少时不要推断固定偏好。历史评价仅作弱参考；当前明确要求优先。不要催促用户记录饮食。',
    '严格只返回 JSON：{"reply":"简短回应","recommendations":[{"name":"菜品名","reason":"与用户条件匹配的简短理由"}]}。不需要 Markdown 代码围栏。若需要追问，recommendations 返回空数组。',
    `用户转盘候选：${JSON.stringify(wheelItems)}`,
    `用户近期记录中的菜名和评价（good=好吃，ok=一般，bad=踩雷；仅供参考）：${JSON.stringify(recordRatings)}`,
  ].join('\n');
  const base = env.DEEPSEEK_BASE_URL.replace(/\/+$/,'');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 35_000);
  let upstream: Response;
  try {
    upstream = await fetch(`${base}/chat/completions`, {
      method:'POST',
      headers:{authorization:`Bearer ${env.DEEPSEEK_API_KEY}`,'content-type':'application/json'},
      body:JSON.stringify({model:env.DEEPSEEK_MODEL,messages:[{role:'system',content:system},...messages],temperature:0.7,max_tokens:700}),
      signal:controller.signal,
    });
  } catch (error) {
    return fail(error instanceof Error && error.name === 'AbortError' ? 'AI 响应超时，请稍后重试' : '暂时连不上 AI 服务，请稍后重试',502);
  } finally { clearTimeout(timeout); }
  if (!upstream.ok) {
    // Do not return provider response bodies, which can contain account details.
    console.error('DeepSeek request failed',upstream.status);
    return fail(upstream.status === 429 ? 'AI 服务繁忙，请稍后重试' : 'AI 暂时无法完成推荐，请稍后重试',502);
  }
  const payload = await upstream.json<{choices?:Array<{message?:{content?:unknown}}>}>().catch(() => null);
  const content = payload?.choices?.[0]?.message?.content;
  const parsed = typeof content === 'string' ? parseModelJson(content) : null;
  if (!parsed) return fail('AI 返回格式暂不可用，请重试',502);
  const wheelSet = new Set(wheelItems.map((name) => name.trim().toLocaleLowerCase()));
  const rated = new Map(recordRatings.map((row) => [row.dish.trim().toLocaleLowerCase(),row.rating]));
  const recommendations: FoodSuggestion[] = parsed.recommendations.map((item,index) => {
    const key = item.name.trim().toLocaleLowerCase();
    const rating = rated.get(key);
    const source = wheelSet.has(key) ? '你的转盘选项' : rating === 'good' ? '你记录过好评' : rating === 'bad' ? '你记录过踩雷' : '菜品灵感 · 非附近店铺';
    return { ...item, source, emoji:foodEmoji(item.name), number:String(index+1).padStart(2,'0') };
  });
  return json({reply:parsed.reply,recommendations});
}

async function handle(request: Request, env: Env, timings: Timings): Promise<Response> {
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

  const user = await timed(timings, 'auth', () => userFromRequest(request, env));
  if (!user) return fail('Sign in required', 401);
  if (method === 'POST' && path === '/auth/logout') {
    const token = request.headers.get('authorization')!.slice(7);
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(await digest(token)).run();
    return json({ ok: true });
  }
  if (method === 'POST' && path === '/ai/recommend') return recommendFood(request,env,user,timings);
  if (method === 'GET' && path === '/categories') {
    const result = await timed(timings, 'db', () => env.DB.prepare('SELECT id,name,icon_key,sort_order FROM categories WHERE user_id=? ORDER BY sort_order,name').bind(user.id).all());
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
    const [result, images, dishes] = await timed(timings, 'db', () => Promise.all([
      env.DB.prepare(`SELECT r.*, c.name AS category_name, c.icon_key AS category_icon_key FROM food_records r LEFT JOIN categories c ON c.id=r.category_id
        WHERE r.user_id=? ORDER BY r.eaten_at DESC LIMIT ?`).bind(user.id,limit).all(),
      // Subquery avoids D1's bound-parameter limit for a 200-record list.
      env.DB.prepare(`SELECT id,record_id,content_type,byte_size FROM food_images WHERE user_id=? AND record_id IN (SELECT id FROM food_records WHERE user_id=? ORDER BY eaten_at DESC LIMIT ?)`)
        .bind(user.id,user.id,limit).all<{id:string;record_id:string;content_type:string;byte_size:number}>(),
      env.DB.prepare(`SELECT d.id,d.record_id,d.category_id,d.dish_name,d.rating,d.stall_name,d.sort_order,c.name AS category_name,c.icon_key AS category_icon_key
        FROM meal_dishes d LEFT JOIN categories c ON c.id=d.category_id
        WHERE d.record_id IN (SELECT id FROM food_records WHERE user_id=? ORDER BY eaten_at DESC LIMIT ?) ORDER BY d.sort_order,d.created_at`)
        .bind(user.id,limit).all<Record<string,unknown> & {record_id:string}>(),
    ]));
    const records = result.results as Array<Record<string, unknown>>;
    if (!records.length) return json([]);
    return json(records.map(r=>({...r,dishes:dishes.results.filter(d=>d.record_id===r.id),images:images.results.filter(i=>i.record_id===r.id)})));
  }
  if (method === 'POST' && path === '/records') {
    const body = await request.json<Record<string,unknown>>().catch(() => null);
    if (!body) return fail('记录信息格式不正确');
    const parsed = parseMealDishes(body.dishes,body);
    if (!parsed.dishes) return fail(parsed.error || '菜品信息格式不正确');
    const mealDishes = parsed.dishes;
    if (!await validateDishCategories(env,user.id,mealDishes)) return fail('菜品分类无效',422);
    const first = mealDishes[0];
    const recordId = id();
    const eatenAt = typeof body?.eaten_at === 'string' ? body.eaten_at : new Date().toISOString();
    if (!Number.isFinite(Date.parse(eatenAt))) return fail('用餐日期无效');
    const price = body.price_cents ?? null;
    if (price !== null && (!Number.isSafeInteger(price) || Number(price)<0 || Number(price)>99_999_900)) return fail('价格格式不正确');
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO food_records(id,user_id,category_id,shop_name,dish_name,rating,price_cents,location_text,notes,eaten_at)
        VALUES(?,?,?,?,?,?,?,?,?,?)`).bind(recordId,user.id,first.category_id,String(body.shop_name||'').trim().slice(0,120),first.dish_name,first.rating,price,String(body.location_text||'').slice(0,200),String(body.notes||'').slice(0,2000),eatenAt),
      ...mealDishStatements(env.DB,recordId,mealDishes),
    ]);
    return json({id:recordId},201);
  }
  const recordMatch = path.match(/^\/records\/([\w-]+)$/);
  if (recordMatch && method === 'GET') {
    const [record, images, dishes] = await timed(timings, 'db', () => Promise.all([
      env.DB.prepare(`SELECT r.*,c.name AS category_name,c.icon_key AS category_icon_key FROM food_records r LEFT JOIN categories c ON c.id=r.category_id WHERE r.id=? AND r.user_id=?`).bind(recordMatch[1],user.id).first<Record<string,unknown>>(),
      env.DB.prepare('SELECT id,record_id,content_type,byte_size FROM food_images WHERE record_id=? AND user_id=? ORDER BY created_at').bind(recordMatch[1],user.id).all(),
      env.DB.prepare(`SELECT d.id,d.category_id,d.dish_name,d.rating,d.stall_name,d.sort_order,c.name AS category_name,c.icon_key AS category_icon_key
        FROM meal_dishes d LEFT JOIN categories c ON c.id=d.category_id WHERE d.record_id=? ORDER BY d.sort_order,d.created_at`).bind(recordMatch[1]).all(),
    ]));
    if (!record) return fail('记录不存在',404);
    return json({...record,dishes:dishes.results,images:images.results});
  }
  if (recordMatch && method === 'PATCH') {
    const [record, existingDishes] = await Promise.all([
      env.DB.prepare('SELECT * FROM food_records WHERE id=? AND user_id=?').bind(recordMatch[1],user.id).first<Record<string,unknown>>(),
      env.DB.prepare('SELECT id,category_id,dish_name,rating,stall_name FROM meal_dishes WHERE record_id=? ORDER BY sort_order,created_at').bind(recordMatch[1]).all(),
    ]);
    if (!record) return fail('记录不存在',404);
    const existing: Record<string,unknown> = {...record,dishes:existingDishes.results};
    const body = await request.json<Record<string,unknown>>().catch(() => null);
    if (!body || Array.isArray(body)) return fail('记录格式不正确');
    // Merge omitted fields so changing only the price never erases other data.
    const next = {...existing,...body};
    if (!Object.hasOwn(body,'dishes')) {
      const legacyFields = ['dish_name','category_id','rating'] as const;
      if (legacyFields.some((key) => Object.hasOwn(body,key))) {
        const current = existing.dishes as Array<Record<string,unknown>>;
        next.dishes = current.map((dish,index) => index === 0 ? {...dish,...Object.fromEntries(legacyFields.filter((key) => Object.hasOwn(body,key)).map((key) => [key,body[key]]))} : dish);
      }
    }
    const parsed = parseMealDishes(next.dishes,next);
    if (!parsed.dishes) return fail(parsed.error || '菜品信息格式不正确');
    const mealDishes = parsed.dishes;
    if (!await validateDishCategories(env,user.id,mealDishes)) return fail('菜品分类无效',422);
    const first = mealDishes[0];
    if (next.price_cents !== null && (!Number.isSafeInteger(next.price_cents) || Number(next.price_cents)<0 || Number(next.price_cents)>99_999_900)) return fail('价格格式不正确');
    if (typeof next.eaten_at !== 'string' || !Number.isFinite(Date.parse(next.eaten_at))) return fail('用餐日期无效');
    await env.DB.batch([
      env.DB.prepare(`UPDATE food_records SET category_id=?,shop_name=?,dish_name=?,rating=?,price_cents=?,location_text=?,notes=?,eaten_at=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND user_id=?`)
        .bind(first.category_id,String(next.shop_name||'').trim().slice(0,120),first.dish_name,first.rating,next.price_cents,String(next.location_text||'').slice(0,200),String(next.notes||'').slice(0,2000),next.eaten_at,recordMatch[1],user.id),
      env.DB.prepare('DELETE FROM meal_dishes WHERE record_id=?').bind(recordMatch[1]),
      ...mealDishStatements(env.DB,recordMatch[1],mealDishes),
    ]);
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
    const [rows, allItems] = await timed(timings, 'db', () => Promise.all([
      env.DB.prepare('SELECT id,name FROM wheels WHERE user_id=? ORDER BY created_at').bind(user.id).all<{id:string;name:string}>(),
      env.DB.prepare(`SELECT i.id,i.wheel_id,i.name,i.weight FROM wheel_items i JOIN wheels w ON w.id=i.wheel_id WHERE w.user_id=?`).bind(user.id).all<{id:string;wheel_id:string;name:string;weight:number}>(),
    ]));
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
    const image = await timed(timings, 'db', () => env.DB.prepare('SELECT object_key,content_type FROM food_images WHERE id=? AND user_id=?').bind(imageMatch[1],user.id).first<{object_key:string;content_type:string}>());
    if (!image) return fail('Image not found',404);
    const object = await timed(timings, 'r2', () => env.PHOTOS.get(image.object_key));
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
    const startedAt = performance.now();
    const timings: Timings = {};
    let response: Response;
    try {
      response = await handle(request, env, timings);
    } catch (error) {
      console.error(error);
      response = fail('Internal server error',500);
    }
    const headers = new Headers(response.headers);
    headers.set('access-control-allow-origin','*');
    headers.set('access-control-allow-methods','GET,POST,PATCH,DELETE,OPTIONS');
    headers.set('access-control-allow-headers','authorization,content-type,x-bootstrap-secret');
    headers.set('access-control-expose-headers','server-timing,x-foodnote-timing,x-foodnote-release,cf-ray');
    headers.set('x-content-type-options','nosniff');
    timings.worker = performance.now() - startedAt;
    const timingHeader = Object.entries(timings).map(([name, duration]) => `${name};dur=${duration.toFixed(1)}`).join(', ');
    headers.set('server-timing', timingHeader);
    // Preserve application timing even if an edge service replaces Server-Timing.
    headers.set('x-foodnote-timing', timingHeader);
    headers.set('x-foodnote-release', '2026-12-17.1');
    return new Response(response.body,{status:response.status,headers});
  }
};
