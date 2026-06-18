import os, django
os.environ['DJANGO_SETTINGS_MODULE'] = 'aquaculture.settings'
django.setup()

import requests

BASE = 'http://localhost:8003/api'

def login(username):
    r = requests.post(f'{BASE}/auth/login', json={'username': username, 'password': '123456'})
    return r.json()['token']

token_pa = login('pond_admin')
token_we = login('water_engineer')
token_bm = login('base_manager')
print('✅ 三个账号登录成功')
print()

def test(method, path, token=None, json_data=None, desc='', expected_status=None, expected_action=None):
    headers = {}
    if token:
        headers['Authorization'] = f'Bearer {token}'
    r = requests.request(method, f'{BASE}{path}', headers=headers, json=json_data)
    status = r.status_code
    if expected_status is not None:
        ok = status == expected_status
    else:
        ok = status < 400
    icon = '✅' if ok else '❌'
    try:
        body = r.json()
        if isinstance(body, dict) and 'status' in body:
            info = f'status={body["status"]}'
        elif isinstance(body, dict) and 'items' in body:
            info = f'items={len(body["items"])}'
        elif isinstance(body, dict) and 'id' in body:
            info = f'id={body["id"]}'
        else:
            info = str(body)[:40]
    except:
        info = r.text[:40]
    print(f'  {icon} {method} {path:42s} -> {status} | {desc}')
    if not ok:
        print(f'     {r.text[:100]}')
    if expected_action and ok:
        try:
            records = body.get('processing_records', [])
            if records:
                last = records[-1]
                action = last.get('action', '')
                if action == expected_action:
                    print(f'       ✅ action 正确: {action}')
                else:
                    print(f'       ❌ action 错误: 期望 {expected_action}, 实际 {action}')
        except:
            pass
    return r, ok

print('=== 1. 获取初始数据 ===')
r, ok = test('GET', '/tasks', token_pa, desc='任务列表')
tasks = r.json()['items']
t_booking = next(t for t in tasks if t['stage'] == 'booking' and t['status'] == 'pending_verify')
t_failed = next(t for t in tasks if t['status'] == 'verify_failed')
t_sales = next(t for t in tasks if t['stage'] == 'sales' and t['status'] == 'pending_verify')
t_completed = next(t for t in tasks if t['status'] == 'verify_completed')
print(f'  booking任务: id={t_booking["id"]}, no={t_booking["task_no"]}')
print(f'  failed任务: id={t_failed["id"]}, no={t_failed["task_no"]}')
print(f'  sales任务: id={t_sales["id"]}, no={t_sales["task_no"]}')
print(f'  completed任务: id={t_completed["id"]}, no={t_completed["task_no"]}')
print()

print('=== 2. 验证演示数据中的阶段动作类型 ===')
r, ok = test('GET', f'/tasks/{t_completed["id"]}', token_pa, desc='核验完成任务详情')
if ok:
    records = r.json()['processing_records']
    actions = [r['action'] for r in records]
    print(f'  处理记录 actions: {actions}')
    has_booking_to_sorting = 'stage_booking_to_sorting' in actions
    has_sorting_to_sales = 'stage_sorting_to_sales' in actions
    print(f'  stage_booking_to_sorting: {"✅" if has_booking_to_sorting else "❌"}')
    print(f'  stage_sorting_to_sales: {"✅" if has_sorting_to_sales else "❌"}')
print()

print('=== 3. 主路径 /tasks/actions/* 验证 ===')
print('--- 核验 ---')
test('POST', '/tasks/actions/verify', token_we,
     json_data={'task_ids': [t_booking['id']], 'passed': True, 'remark': '核验通过'},
     desc='核验通过（主路径）')

print('--- 阶段推进 booking→sorting ---')
r, ok = test('POST', '/tasks/actions/stage', token_pa,
     json_data={'task_id': t_booking['id'], 'stage': 'sorting',
                'actual_weight': 500, 'sorting_weight': 490,
                'sorting_date': '2024-06-18', 'sorting_operator': '张管理员'},
     desc='阶段推进（主路径）',
     expected_action='stage_booking_to_sorting')

print('--- 核验失败 ---')
test('POST', '/tasks/actions/verify', token_we,
     json_data={'task_ids': [t_booking['id']], 'passed': False, 'remark': '数据有问题'},
     desc='核验失败（主路径）')

print('--- 退回 ---')
test('POST', '/tasks/actions/return', token_we,
     json_data={'task_id': t_booking['id'], 'return_opinion': '请重新核实',
                'previous_handler_result': '核验不通过'},
     desc='退回（主路径）')

print('--- 补正 ---')
test('POST', '/tasks/actions/correct', token_pa,
     json_data={'task_id': t_booking['id'], 'correct_reason': '已重新称重',
                'previous_handler_result': '水质工程师退回',
                'task_data': {'sorting_weight': '495'}},
     desc='补正（主路径）')

print('--- 重新提交 ---')
test('POST', '/tasks/actions/resubmit', token_pa,
     json_data={'task_id': t_booking['id'], 'correct_reason': '已重新核实',
                'return_opinion': '请重新核实',
                'previous_handler_result': '水质工程师退回'},
     desc='重新提交（主路径）')

print('--- 基地负责人确认 ---')
test('POST', '/tasks/actions/confirm', token_bm,
     json_data={'task_id': t_sales['id'], 'remark': '销售交接完成'},
     desc='基地负责人确认（主路径）')
print()

print('=== 4. 旧路径 /tasks/xxx 验证（兼容层）===')
print('--- 核验 ---')
test('POST', '/tasks/verify', token_we,
     json_data={'task_ids': [t_failed['id']], 'passed': True, 'remark': '补正后通过'},
     desc='核验通过（旧路径）')

print('--- 阶段推进 ---')
test('POST', '/tasks/stage', token_pa,
     json_data={'task_id': t_booking['id'], 'stage': 'sales',
                'sales_weight': 480, 'sales_date': '2024-06-20',
                'sales_operator': '李销售', 'buyer_name': '鲜丰水产'},
     desc='阶段推进 sorting→sales（旧路径）',
     expected_action='stage_sorting_to_sales')

print('--- 退回 ---')
test('POST', '/tasks/return', token_we,
     json_data={'task_id': t_booking['id'], 'return_opinion': '销售量有偏差',
                'previous_handler_result': '核验不通过'},
     desc='退回（旧路径）')

print('--- 补正 ---')
test('POST', '/tasks/correct', token_pa,
     json_data={'task_id': t_booking['id'], 'correct_reason': '已核实销售量',
                'previous_handler_result': '水质工程师退回',
                'task_data': {'sales_weight': '485'}},
     desc='补正（旧路径）')

print('--- 重新提交 ---')
test('POST', '/tasks/resubmit', token_pa,
     json_data={'task_id': t_booking['id'], 'correct_reason': '销售量已核实',
                'return_opinion': '销售量有偏差',
                'previous_handler_result': '水质工程师退回'},
     desc='重新提交（旧路径）')

print('--- 确认 ---')
test('POST', '/tasks/confirm', token_bm,
     json_data={'task_id': t_booking['id'], 'remark': '确认完成'},
     desc='基地负责人确认（旧路径）')
print()

print('=== 5. ops 别名路径 /tasks/ops/* 验证 ===')
print('--- 核验 ---')
r2, ok2 = test('POST', '/tasks/ops/verify', token_we,
     json_data={'task_ids': [t_booking['id']], 'passed': True, 'remark': '再次核验'},
     desc='核验（ops 别名）')

print('--- 退回 ---')
test('POST', '/tasks/ops/return', token_we,
     json_data={'task_id': t_booking['id'], 'return_opinion': '数据有问题',
                'previous_handler_result': '核验通过'},
     desc='退回（ops 别名）')

print('--- 重新提交 ---')
test('POST', '/tasks/ops/resubmit', token_pa,
     json_data={'task_id': t_booking['id'], 'correct_reason': '数据已修正',
                'return_opinion': '数据有问题',
                'previous_handler_result': '水质工程师退回'},
     desc='重新提交（ops 别名）')
print()

print('=== 6. 状态同步验证 ===')
r3, ok3 = test('GET', '/tasks', token_pa, desc='任务列表')
if ok3:
    items = r3.json()['items']
    t1 = next(t for t in items if t['id'] == t_booking['id'])
    t2 = next(t for t in items if t['id'] == t_failed['id'])
    t3 = next(t for t in items if t['id'] == t_sales['id'])
    print(f'  任务1: status={t1["status"]}, stage={t1["stage"]}')
    print(f'  任务2: status={t2["status"]}, stage={t2["stage"]}')
    print(f'  任务3: status={t3["status"]}, stage={t3["stage"]}')

r4, ok4 = test('GET', f'/tasks/{t_booking["id"]}', token_pa, desc='任务详情')
if ok4:
    detail = r4.json()
    records = detail['processing_records']
    excs = detail['exception_reasons']
    notes = detail['audit_notes']
    print(f'  处理记录: {len(records)}条')
    print(f'  异常原因: {len(excs)}条')
    print(f'  审计备注: {len(notes)}条')
    print(f'  最近3条动作:')
    for r in records[-3:]:
        print(f'    - {r["action"]:30s} | {r["remark"][:40]}')

print()
print('=== 全部验证完成 ===')
