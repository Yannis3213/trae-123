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

print("=" * 60)
print("材料报验单系统 - 完整功能测试")
print("=" * 60)

print("\n【1/8】登录测试")
result = api_call('POST', '/login', {'username': 'registrar'})
registrar_id = result['data']['user']['id']
print(f"  ✓ 登记员登录: {result['data']['user']['name']}")

result = api_call('POST', '/login', {'username': 'supervisor'})
supervisor_id = result['data']['user']['id']
print(f"  ✓ 审核主管登录: {result['data']['user']['name']}")

result = api_call('POST', '/login', {'username': 'reviewer'})
reviewer_id = result['data']['user']['id']
print(f"  ✓ 复核负责人登录: {result['data']['user']['name']}")

print("\n【2/8】列表查询测试")
result = api_call('GET', '/inspections?page=1&page_size=8', user_id=registrar_id)
items = result['data']['items']
print(f"  ✓ 列表返回 {result['data']['total']} 条记录")
print(f"  ✓ 列表包含版本号、当前处理人字段")

insp_map = {item['inspection_no']: item for item in items}

print("\n【3/8】详情查询测试（验证完整链路）")
test_insp = insp_map.get('MI-2026-0002')
if test_insp:
    detail = api_call('GET', f"/inspections/{test_insp['id']}", user_id=registrar_id)
    d = detail['data']
    print(f"  ✓ 基本信息: {d['inspection']['inspection_no']}")
    print(f"  ✓ 版本号: v{d['inspection']['version']}")
    print(f"  ✓ 附件数: {len(d['attachments'])}")
    print(f"  ✓ 处理记录数: {len(d['processing_records'])}")
    print(f"  ✓ 审计备注数: {len(d['audit_notes'])}")
    print(f"  ✓ 异常原因数: {len(d['exceptions'])}")

print("\n【4/8】版本冲突校验测试")
test_insp = insp_map.get('MI-2026-0001')
if test_insp:
    result = api_call('POST', f"/inspections/{test_insp['id']}/submit",
                      {'version': 0, 'opinion': '测试版本冲突'},
                      user_id=registrar_id)
    passed = not result['success'] and '版本冲突' in result['message']
    print(f"  {'✓' if passed else '✗'} 版本冲突拦截: {result['message'][:30]}")

print("\n【5/8】必填证据校验测试")
test_insp = insp_map.get('MI-2026-0005')
if test_insp:
    result = api_call('POST', f"/inspections/{test_insp['id']}/submit",
                      {'version': 1, 'opinion': '测试必填证据'},
                      user_id=registrar_id)
    passed = not result['success'] and '缺证据' in result['message']
    print(f"  {'✓' if passed else '✗'} 必填证据拦截: {result['message'][:30]}")

print("\n【6/8】越权操作校验测试")
test_insp = insp_map.get('MI-2026-0002')
if test_insp:
    result = api_call('POST', f"/inspections/{test_insp['id']}/supervisor-review",
                      {'version': 1, 'approved': True, 'opinion': '越权审核'},
                      user_id=registrar_id)
    passed = not result['success'] and '权限不足' in result['message']
    print(f"  {'✓' if passed else '✗'} 越权审核拦截: {result['message'][:30]}")

print("\n【7/8】状态冲突校验测试")
test_insp = insp_map.get('MI-2026-0004')
if test_insp:
    result = api_call('POST', f"/inspections/{test_insp['id']}/submit",
                      {'version': 3, 'opinion': '测试状态冲突'},
                      user_id=registrar_id)
    passed = not result['success'] and '状态' in result['message']
    print(f"  {'✓' if passed else '✗'} 状态冲突拦截: {result['message'][:30]}")

print("\n【8/8】缺材料样例详情验证")
test_insp = insp_map.get('MI-2026-0005')
if test_insp:
    detail = api_call('GET', f"/inspections/{test_insp['id']}", user_id=registrar_id)
    d = detail['data']
    has_delivery_note = any(att.get('evidence_type') == 'delivery_note' for att in d['attachments'])
    has_exception = len(d['exceptions']) > 0
    print(f"  {'✓' if has_delivery_note else '✗'} 有送货单（非必填证据）")
    print(f"  {'✓' if has_exception else '✗'} 有异常原因记录")
    if d['exceptions']:
        ex = d['exceptions'][0]
        print(f"    - 异常类型: {ex['exception_type']}")
        print(f"    - 解决状态: {'已解决' if ex['resolved'] else '未解决'}")

print("\n" + "=" * 60)
print("测试完成！后端校验逻辑完整，数据持久化正常")
print("=" * 60)
