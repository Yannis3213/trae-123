import urllib.request
import urllib.error
import json

BASE = 'http://localhost:8006'

def req(method, path, token=None, data=None):
    body = None
    headers = {}
    if data is not None:
        body = json.dumps(data).encode()
        headers['Content-Type'] = 'application/json'
    if token:
        headers['Authorization'] = f'Bearer {token}'
    r = urllib.request.Request(f'{BASE}{path}', data=body, headers=headers, method=method)
    with urllib.request.urlopen(r, timeout=10) as resp:
        return resp.status, json.loads(resp.read().decode())

def p(x): print(x)

print('=== 服装加工厂尾货处理单系统 - 接口验证 ===')

s, health = req('GET', '/api/health')
p(f'✓ 健康检查: HTTP {s}, frontend={health["frontend_port"]}, backend={health["backend_port"]}')

s, d = req('POST', '/api/auth/login', data={'username': 'dengji', 'password': '123456'})
t = d['access_token']
p(f'✓ 登记员登录: {d["user"]["full_name"]} ({d["user"]["role_name"]})')

s, d = req('POST', '/api/auth/login', data={'username': 'shenhe', 'password': '123456'})
p(f'✓ 主管登录: {d["user"]["full_name"]} ({d["user"]["role_name"]})')

s, d = req('POST', '/api/auth/login', data={'username': 'fuhe', 'password': '123456'})
p(f'✓ 复核登录: {d["user"]["full_name"]} ({d["user"]["role_name"]})')

s, d = req('GET', '/api/orders', token=t)
p(f'✓ 订单列表: 总数={d["total"]}')
states = d['stats']['by_status']
abnormal = sum([states.get('缺材料',0), states.get('逾期',0), states.get('退回',0), states.get('并发冲突',0)])
p(f'  - 正常状态: 待登记={states.get("待登记",0)}, 待核验={states.get("待核验",0)}, 待复核={states.get("待复核",0)}, 已归档={states.get("已归档",0)}')
p(f'  - 异常状态(共{abnormal}): 缺材料={states.get("缺材料",0)}, 逾期={states.get("逾期",0)}, 退回={states.get("退回",0)}, 并发冲突={states.get("并发冲突",0)}')

if d['items']:
    oid = d['items'][0]['id']
    s, od = req('GET', f'/api/orders/{oid}', token=t)
    p(f'✓ 订单详情: {od["order_no"]} 状态={od["status"]} 审计轨迹={len(od["audit_trails"])}条')

s, bd = req('GET', '/api/batches', token=t)
p(f'✓ 批次列表: {bd["total"]}个批次')
if bd['items']:
    b = bd['items'][0]
    p(f'  - 批次{b["batch_no"]}: 新增{b["new_count"]},覆盖{b["overwrite_count"]},冲突{b["conflict_count"]},失败{b["fail_count"]}')

s, sd = req('GET', '/api/status-definitions', token=t)
p(f'✓ 状态定义: {len(sd["roles"])}角色, {len(sd["order_statuses"])}状态, {len(sd["business_lines"])}业务线')
p(f'  业务线: {[x["name"] for x in sd["business_lines"]]}')

p('\n=== 全部接口验证通过 ✓ ===')
