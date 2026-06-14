import json
import urllib.request
import urllib.error

BASE_URL = "http://localhost:8006/api"

def api_call(method, path, body=None, user_id=None):
    url = BASE_URL + path
    data = json.dumps(body).encode('utf-8') if body else None
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header('Content-Type', 'application/json')
    if user_id:
        req.add_header('X-User-Id', user_id)
    try:
        with urllib.request.urlopen(req) as resp:
            return json.loads(resp.read().decode('utf-8'))
    except urllib.error.HTTPError as e:
        return json.loads(e.read().decode('utf-8'))

print("=== 1. 登录 ===")
result = api_call('POST', '/login', {'username': 'registrar'})
registrar_id = result['data']['user']['id']
print(f"登记员: {result['data']['user']['name']} (ID: {registrar_id})")

result = api_call('POST', '/login', {'username': 'supervisor'})
supervisor_id = result['data']['user']['id']
print(f"审核主管: {result['data']['user']['name']} (ID: {supervisor_id})")

print("\n=== 2. 获取列表 ===")
result = api_call('GET', '/inspections?page=1&page_size=8', user_id=registrar_id)
items = result['data']['items']
print(f"共 {result['data']['total']} 条记录")
for item in items:
    print(f"  {item['inspection_no']}: {item['status']} v{item['version']}")

print("\n=== 3. 找到 MI-2026-0005 (退回补正/缺材料样例) ===")
insp_5 = None
for item in items:
    if item['inspection_no'] == 'MI-2026-0005':
        insp_5 = item
        break
print(f"  ID: {insp_5['id']}")
print(f"  状态: {insp_5['status']}")
print(f"  版本: v{insp_5['version']}")

print("\n=== 4. 获取详情（验证附件和异常原因）===")
detail = api_call('GET', f"/inspections/{insp_5['id']}", user_id=registrar_id)
d = detail['data']
print(f"  附件数: {len(d['attachments'])}")
for att in d['attachments']:
    print(f"    - {att['file_name']} ({att.get('evidence_type', '无')})")
print(f"  异常原因数: {len(d['exceptions'])}")
for ex in d['exceptions']:
    status = '已解决' if ex['resolved'] else '未解决'
    print(f"    - {ex['exception_type']} [{status}]: {ex['description'][:40]}")

print("\n=== 5. 测试必填证据校验（提交缺材料的报验单）===")
result = api_call('POST', f"/inspections/{insp_5['id']}/submit", 
                  {'version': 1, 'opinion': '补正后重新提交'},
                  user_id=registrar_id)
print(f"  成功: {result['success']}")
print(f"  消息: {result['message']}")

print("\n=== 6. 测试版本冲突（用旧版本号再次提交）===")
insp_2 = None
for item in items:
    if item['inspection_no'] == 'MI-2026-0002':
        insp_2 = item
        break
print(f"  测试报验单: {insp_2['inspection_no']} v{insp_2['version']}")
result = api_call('POST', f"/inspections/{insp_2['id']}/submit", 
                  {'version': 0, 'opinion': '测试版本冲突'},
                  user_id=registrar_id)
print(f"  成功: {result['success']}")
print(f"  消息: {result['message']}")

print("\n=== 7. 测试越权操作（登记员审核）===")
result = api_call('POST', f"/inspections/{insp_2['id']}/supervisor-review", 
                  {'version': 1, 'approved': True, 'opinion': '越权审核'},
                  user_id=registrar_id)
print(f"  成功: {result['success']}")
print(f"  消息: {result['message']}")

print("\n=== 测试完成 ===")
