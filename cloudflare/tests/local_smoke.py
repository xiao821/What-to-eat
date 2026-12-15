"""Exercise editing and icon persistence against a disposable local Wrangler DB.
Start `wrangler dev --local --port 8799 --var BOOTSTRAP_SECRET:local-disposable-test`
with a fresh local DB containing both migrations before running this script.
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
    return json.loads(body) if body else None

session=call('POST','/auth/bootstrap',{'email':'preview@example.test','password':'local-preview-only'},auth=False,expected=201)
TOKEN=session['token']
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
call('PATCH','/records/'+record_id,{'dish_name':''},expected=400)
call('PATCH','/records/'+record_id,{'price_cents':-1},expected=400)
call('PATCH','/records/'+record_id,{'category_id':'another-user-category'},expected=422)
call('GET','/records/'+record_id,auth=False,expected=401)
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
req=urllib.request.Request(BASE+'/images/'+image['id'],headers={'Authorization':'Bearer '+TOKEN})
with urllib.request.urlopen(req) as res: assert res.read()==raw
call('GET','/images/'+image['id'],auth=False,expected=401)
print('PASS: record patch preserves fields/date/images; icon choice persists; invalid fields and unauthenticated access rejected.')
print('Local preview login: preview@example.test (disposable test account only)')
