"""Exercise editing and icon persistence against a disposable local Wrangler DB.
Start `wrangler dev --local --port 8799 --var BOOTSTRAP_SECRET:local-disposable-test`
with a fresh local DB containing all migrations before running this script.
Never run this script against production.
"""
import base64
import json
import urllib.request
import urllib.error

BASE = 'http://127.0.0.1:8799'
TOKEN = ''

def call(method, path, data=None, auth=True, expected=200):
    headers = {'Content-Type':'application/json'}
    if auth:
        headers['Authorization'] = 'Bearer ' + TOKEN
    if path == '/auth/bootstrap':
        headers['x-bootstrap-secret'] = 'local-disposable-test'
    req = urllib.request.Request(BASE+path, headers=headers, method=method,
        data=None if data is None else json.dumps(data).encode())
    try:
        response = urllib.request.urlopen(req)
    except urllib.error.HTTPError as e:
        response = e
    body = response.read()
    assert response.status == expected, (method, path, response.status, body)
    assert 'worker;dur=' in response.headers.get('Server-Timing', '')
    assert response.headers.get('X-Foodnote-Timing') == response.headers.get('Server-Timing')
    assert response.headers.get('X-Foodnote-Release') == '2026-12-17.1'
    if method == 'GET' and auth and expected == 200:
        timing = response.headers.get('Server-Timing', '')
        assert 'auth;dur=' in timing and 'db;dur=' in timing, timing
    return json.loads(body) if body else None

session=call('POST','/auth/bootstrap',{'email':'preview@example.test','password':'local-preview-only'},auth=False,expected=201)
TOKEN=session['token']
assert call('GET','/records') == []
assert call('GET','/wheels') == []
wheel=call('POST','/wheels',{'name':'本地测试转盘'},expected=201)
item=call('POST','/wheels/'+wheel['id']+'/items',{'name':'粉面','weight':2},expected=201)
wheels=call('GET','/wheels')
assert wheels[0]['id']==wheel['id'] and wheels[0]['items'][0]['id']==item['id']
category=call('POST','/categories',{'name':'本地轻食','icon_key':'drink'},expected=201)
assert category['icon_key']=='drink'
call('PATCH','/categories/'+category['id'],{'name':'轻食','icon_key':'burger'})
assert next(c for c in call('GET','/categories') if c['id']==category['id'])['icon_key']=='burger'
call('POST','/categories',{'name':'坏图标','icon_key':'invalid'},expected=400)
record=call('POST','/records',{'dish_name':'酸汤面','shop_name':'测试面馆','rating':'ok','category_id':category['id'],'price_cents':1800,'eaten_at':'2026-12-15T04:20:51.012801Z','notes':'备注保留','location_text':'巷口'},expected=201)
record_id=record['id']
call('PATCH','/records/'+record_id,{'price_cents':1850})
updated=call('GET','/records/'+record_id)
assert updated['dish_name']=='酸汤面' and updated['price_cents']==1850
assert updated['notes']=='备注保留' and updated['eaten_at']=='2026-12-15T04:20:51.012801Z'
assert updated['category_icon_key']=='burger'
assert len(updated['dishes'])==1 and updated['dishes'][0]['dish_name']=='酸汤面'
call('PATCH','/records/'+record_id,{'dish_name':''},expected=400)
call('PATCH','/records/'+record_id,{'price_cents':-1},expected=400)
call('PATCH','/records/'+record_id,{'category_id':'another-user-category'},expected=422)
call('GET','/records/'+record_id,auth=False,expected=401)
meal=call('POST','/records',{'dishes':[{'dish_name':'烤生蚝','category_id':category['id'],'rating':'good','stall_name':'阿强档口'},{'dish_name':'炒米粉','category_id':None,'rating':'ok','stall_name':'3号摊'}],'shop_name':'夜市大排档','price_cents':8650,'eaten_at':'2026-12-16T11:00:00.000Z'},expected=201)
meal_id=meal['id']
meal_detail=call('GET','/records/'+meal_id)
assert [d['dish_name'] for d in meal_detail['dishes']]==['烤生蚝','炒米粉']
assert meal_detail['dishes'][0]['stall_name']=='阿强档口' and meal_detail['price_cents']==8650
call('PATCH','/records/'+meal_id,{'notes':'和朋友一起吃的'})
meal_detail=call('GET','/records/'+meal_id)
assert len(meal_detail['dishes'])==2 and meal_detail['dishes'][1]['stall_name']=='3号摊'
call('PATCH','/records/'+meal_id,{'dishes':[]},expected=400)
call('PATCH','/records/'+meal_id,{'dishes':None},expected=400)
call('PATCH','/records/'+meal_id,{'dishes':[{'dish_name':'越权分类','category_id':'another-user-category'}]},expected=422)
assert len(call('GET','/records/'+meal_id)['dishes'])==2
call('PATCH','/records/'+meal_id,{'dishes':[{'dish_name':'炒米粉加蛋','rating':'good','stall_name':'3号摊'}]})
meal_detail=call('GET','/records/'+meal_id)
assert len(meal_detail['dishes'])==1 and meal_detail['dishes'][0]['dish_name']=='炒米粉加蛋'
assert meal_detail['dish_name']=='炒米粉加蛋' and meal_detail['price_cents']==8650
call('POST','/records',{'dishes':'not-an-array','dish_name':'不应保存'},expected=400)
# Upload a disposable local PNG and verify edit retains its metadata and bytes.
raw=base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aD1sAAAAASUVORK5CYII=')
boundary='ui-local-boundary'
body=(f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="test.png"\r\nContent-Type: image/png\r\n\r\n'.encode()+raw+f'\r\n--{boundary}--\r\n'.encode())
req=urllib.request.Request(BASE+f'/records/{record_id}/images',data=body,headers={'Authorization':'Bearer '+TOKEN,'Content-Type':'multipart/form-data; boundary='+boundary},method='POST')
with urllib.request.urlopen(req) as res:
    assert res.status==201
    image=json.loads(res.read())
call('PATCH','/records/'+record_id,{'notes':'更新后的备注'})
updated=call('GET','/records/'+record_id)
assert len(updated['images'])==1 and updated['images'][0]['id']==image['id']
listed=call('GET','/records?limit=200')
assert len(listed)==2 and next(row for row in listed if row['id']==record_id)['id']==record_id
legacy_row=next(row for row in listed if row['id']==record_id)
assert legacy_row['images'][0]['id']==image['id'] and legacy_row['category_icon_key']=='burger'
req=urllib.request.Request(BASE+'/images/'+image['id'],headers={'Authorization':'Bearer '+TOKEN})
with urllib.request.urlopen(req) as res:
    assert res.read()==raw
    timing=res.headers.get('Server-Timing','')
    assert all(name+';dur=' in timing for name in ['auth','db','r2','worker']), timing
call('GET','/images/'+image['id'],auth=False,expected=401)
print('PASS: meal records support multiple dishes and stalls; edits preserve dishes, dates, and images; icon choice persists; invalid fields and unauthenticated access rejected.')
print('Local preview login: preview@example.test (disposable test account only)')
