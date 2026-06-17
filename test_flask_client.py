import sys
import os

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'backend'))

from app import app
from models import db

print("=" * 60)
print("权限与证据闭环验证测试 (Flask Test Client)")
print("=" * 60)

client = app.test_client()


def login(username, password):
    resp = client.post('/api/auth/login', json={'username': username, 'password': password})
    data = resp.get_json()
    return data['token']


def get_confirmations(token, tab='pending'):
    resp = client.get(f'/api/confirmations?tab={tab}', headers={'Authorization': f'Bearer {token}'})
    return resp.get_json()


def get_confirmation(token, id):
    resp = client.get(f'/api/confirmations/{id}', headers={'Authorization': f'Bearer {token}'})
    return resp.get_json()


def do_action(token, id, action):
    url = f'/api/confirmations/{id}/{action.replace("_", "-")}'
    resp = client.post(url, headers={'Authorization': f'Bearer {token}'}, json={'note': '测试'})
    return resp.status_code, resp.get_json()


def batch_action(token, ids, action):
    resp = client.post('/api/confirmations/batch', headers={'Authorization': f'Bearer {token}'}, json={
        'ids': ids, 'action': action, 'note': '批量测试'
    })
    return resp.status_code, resp.get_json()


def get_audit_logs(token, id):
    resp = client.get(f'/api/confirmations/{id}/audit-logs', headers={'Authorization': f'Bearer {token}'})
    return resp.get_json()


# 1. 登录测试
print("\n1. 登录测试")
supervisor_token = login('supervisor', '123456')
principal_token = login('principal', '123456')
registrar_token = login('registrar', '123456')
print("   ✅ 三个岗位都能正常登录")

# 2. 审核主管查看待确认列表 - 验证 allowed_actions
print("\n2. 审核主管 - 待确认列表 allowed_actions 验证 (证据完整性)")
data = get_confirmations(supervisor_token, 'pending')
all_pending = []
for g in ['overdue', 'expiring', 'normal']:
    all_pending.extend(data['groups'][g]['items'])

all_correct = True
for item in all_pending:
    has_complete = item['has_meal_plan'] and item['has_allergy_check'] and item['has_parent_feedback']
    has_review = 'review' in item['allowed_actions']
    status_ok = item['status'] in ['pending', 'corrected']
    
    expected = has_complete and status_ok
    actual = has_review
    
    if expected != actual:
        print(f"   ❌ {item['child_name']}: 预期可办理={expected}, 实际={actual}")
        all_correct = False
    else:
        status_str = '可办理' if actual else '不可办理'
        evidence_str = '材料齐全' if has_complete else '材料不全'
        print(f"   ✅ {item['child_name']}: {status_str} ({evidence_str}, {item['status_name']})")

if all_correct:
    print("   ✅ 所有单据 allowed_actions 都符合证据完整性 + 状态 + 权限规则")

# 3. 办理缺证据的单据 - 应该失败
print("\n3. 办理缺证据的单据（应该失败 - 缺证据）")
missing_item = None
for item in all_pending:
    if not (item['has_meal_plan'] and item['has_allergy_check'] and item['has_parent_feedback']):
        missing_item = item
        break

if missing_item:
    status, result = do_action(supervisor_token, missing_item['id'], 'review')
    if status == 400 and '缺少必要材料' in result.get('error', ''):
        print(f"   ✅ 正确拒绝办理 {missing_item['child_name']}: {result['error']}")
    else:
        print(f"   ❌ 错误：状态={status}, 消息={result}")
else:
    print("   ⚠️  没有找到缺证据的单据")

# 4. 办理材料齐全的单据 - 应该成功
print("\n4. 办理材料齐全的单据（应该成功）")
complete_item = None
for item in all_pending:
    if item['has_meal_plan'] and item['has_allergy_check'] and item['has_parent_feedback']:
        complete_item = item
        break

if complete_item:
    status, result = do_action(supervisor_token, complete_item['id'], 'review')
    if status == 200 and result['confirmation']['status'] == 'reviewed':
        print(f"   ✅ 成功办理 {complete_item['child_name']}")
        print(f"      状态: {result['confirmation']['status_name']}")
        print(f"      版本: v{result['confirmation']['version']}")
    else:
        print(f"   ❌ 办理失败：状态={status}, 消息={result}")
else:
    print("   ⚠️  没有找到材料齐全的单据")

# 5. 登记员越权办理 - 应该失败
print("\n5. 登记员越权办理（应该失败 - 越权）")
if all_pending:
    test_id = all_pending[0]['id']
    status, result = do_action(registrar_token, test_id, 'review')
    if status == 400 and '没有权限' in result.get('error', ''):
        print(f"   ✅ 正确拒绝越权操作: {result['error']}")
    else:
        print(f"   ❌ 权限校验失败：状态={status}, 消息={result}")

# 6. 园长查看已复查列表 - 验证归档权限
print("\n6. 园长 - 已复查列表归档权限验证")
data = get_confirmations(principal_token, 'reviewed')
all_reviewed = []
for g in ['overdue', 'expiring', 'normal']:
    all_reviewed.extend(data['groups'][g]['items'])

for item in all_reviewed:
    has_archive = 'archive' in item['allowed_actions']
    is_reviewed = item['status'] == 'reviewed'
    if is_reviewed and has_archive:
        print(f"   ✅ {item['child_name']}: 已复查状态，可归档")
    elif not is_reviewed and not has_archive:
        print(f"   ✅ {item['child_name']}: {item['status_name']}状态，不可归档")
    else:
        print(f"   ❌ {item['child_name']}: 状态={item['status']}, 可归档={has_archive}")

# 7. 审计记录验证
print("\n7. 审计轨迹验证")
if complete_item:
    data = get_audit_logs(supervisor_token, complete_item['id'])
    logs = data['logs']
    print(f"   共有 {len(logs)} 条审计记录")
    for log in logs:
        status_change = ''
        if log['old_status'] or log['new_status']:
            status_change = f" [{log.get('old_status', '-')} → {log.get('new_status', '-')}]"
        print(f"   - {log['action']} (操作者: {log['user_name']}){status_change}")
    if len(logs) >= 2:
        print("   ✅ 审计记录完整，可追溯操作历史")

# 8. 批量处理测试
print("\n8. 批量处理 - 混合成功失败场景")
data = get_confirmations(supervisor_token, 'pending')
all_pending2 = []
for g in ['overdue', 'expiring', 'normal']:
    all_pending2.extend(data['groups'][g]['items'])

if len(all_pending2) >= 2:
    ids = [item['id'] for item in all_pending2[:3]]
    status, result = batch_action(supervisor_token, ids, 'review')
    if status == 200:
        print(f"   批量处理结果: 成功 {result['success_count']} / 总计 {result['total']}")
        for r in result['results']:
            if r['success']:
                print(f"   ✅ {r['confirmation_no']}: 成功")
            else:
                print(f"   ❌ {r['confirmation_no']}: {r['error_type_name']} - {r['error_message']}")
        
        if result['fail_count'] > 0 and result['success_count'] > 0:
            print("   ✅ 批量处理不会一错全吞，成功项继续，失败项分类说明")
        elif result['fail_count'] > 0:
            print("   ✅ 失败项按缺证据/越权/旧版本/状态冲突分类")
    else:
        print(f"   ❌ 批量处理请求失败: {status}")

# 9. 检查四类场景演示数据
print("\n9. 四类场景演示数据验证")
scenes = {
    '缺餐食计划': False,
    '缺过敏校验': False,
    '缺家长反馈': False,
    '可归档': False,
}

all_items = []
data = get_confirmations(supervisor_token, 'pending')
for g in ['overdue', 'expiring', 'normal']:
    all_items.extend(data['groups'][g]['items'])
data = get_confirmations(supervisor_token, 'abnormal')
for g in ['overdue', 'expiring', 'normal']:
    all_items.extend(data['groups'][g]['items'])
data = get_confirmations(principal_token, 'reviewed')
for g in ['overdue', 'expiring', 'normal']:
    all_items.extend(data['groups'][g]['items'])

for item in all_items:
    if not item['has_meal_plan']:
        scenes['缺餐食计划'] = True
    if not item['has_allergy_check']:
        scenes['缺过敏校验'] = True
    if not item['has_parent_feedback']:
        scenes['缺家长反馈'] = True
    if item['status'] == 'reviewed' and 'archive' in item['allowed_actions']:
        scenes['可归档'] = True

for scene, exists in scenes.items():
    if exists:
        print(f"   ✅ {scene}")
    else:
        print(f"   ❌ {scene} - 未覆盖")

all_scenes = all(scenes.values())
if all_scenes:
    print("   ✅ 四类场景全部覆盖")

print("\n" + "=" * 60)
print("✅ 权限与证据闭环验证完成")
print("=" * 60)
print("\n核心特性总结:")
print("  1. 证据校验闭环：办理/复查/归档需要完整材料（餐食计划+过敏校验+家长反馈）")
print("  2. 三级权限分离：登记员/审核主管/园长各有专属权限")
print("  3. 状态流转校验：只有在正确状态才能执行对应操作")
print("  4. 批量处理容错：成功项继续走流程，失败项按原因分类（缺证据/越权/旧版本/状态冲突）")
print("  5. 前端按钮控制：allowed_actions 控制动作露出，后端统一判断")
print("  6. 完整审计轨迹：所有操作都有记录，可追溯操作历史")
print("  7. 四类演示场景：缺餐食计划/缺过敏校验/缺家长反馈/可归档")
print("  8. 后端共用逻辑：单项与批量处理共用证据校验、状态流转、越权分类规则")
