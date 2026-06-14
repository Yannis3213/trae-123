import json
import urllib.request
import urllib.error

BASE = 'http://localhost:8109/api'

def api_get(url):
    req = urllib.request.Request(f'{BASE}{url}')
    with urllib.request.urlopen(req) as r:
        return json.loads(r.read())

def api_put(url, body):
    data = json.dumps(body).encode()
    req = urllib.request.Request(f'{BASE}{url}', data=data, method='PUT')
    req.add_header('Content-Type', 'application/json')
    try:
        with urllib.request.urlopen(req) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:
        return json.loads(e.read())

def api_post(url, body):
    data = json.dumps(body).encode()
    req = urllib.request.Request(f'{BASE}{url}', data=data, method='POST')
    req.add_header('Content-Type', 'application/json')
    with urllib.request.urlopen(req) as r:
        return json.loads(r.read())

print('====== 退回补正责任人闭环测试 ======\n')

# 先准备数据：把 o6 保持待复核，再找另一个待复核
print('--- 步骤 1: 提交 o1，让 o1 和 o6 都处于待复核 ---')
res = api_put('/orders/o1/submit', {'userId': 'u1', 'version': 1})
print(f'  o1 提交: {res["message"]}')

print()
print('--- 步骤 2: 单条退回 o6（带退回原因） ---')
res = api_put('/orders/o6/review', {
    'userId': 'u2',
    'version': 1,
    'action': 'return',
    'remark': '证据不完整，需补充巡检照片'
})
print(f'  结果: {res["message"]}')

detail6 = api_get('/orders/o6')['data']
print(f'  状态: {detail6["status_label"]}')
print(f'  当前处理人: {detail6["current_handler_name"]}')
print(f'  补正次数: {detail6["correction_count"]}')

# 找最新的异常记录
latest_ex = None
for ex in detail6['exception_logs']:
    if ex['type'] == 'return_for_correction':
        latest_ex = ex
        break

if latest_ex:
    print(f'  异常类型: {latest_ex["type"]}')
    print(f'  异常原因: {latest_ex["reason"]}')
    print(f'  操作人: {latest_ex.get("operator_name", "无")}')
    print(f'  责任人: {latest_ex.get("timeout_handler_name", "无")}')
else:
    print('  ⚠️  未找到 return_for_correction 异常记录')

print()
print('--- 步骤 3: 批量退回 o1 和另一个待复核单 ---')
# 先看看有哪些待复核
all_orders = api_get('/orders?status=pending_review')['data']
pending_ids = [o['id'] for o in all_orders]
print(f'  当前待复核工单: {pending_ids}')

if len(pending_ids) >= 1:
    batch_ids = pending_ids[:2]
    print(f'  批量退回工单: {batch_ids}')

    # 获取 versions
    versions = {}
    for o in all_orders:
        if o['id'] in batch_ids:
            versions[o['id']] = o['version']

    res = api_post('/orders/batch-review', {
        'orderIds': batch_ids,
        'action': 'return',
        'userId': 'u2',
        'versions': versions
    })
    print(f'  批量结果: {res["message"]}')
    print(f'  成功: {res["data"]["success"]} 条, 失败: {res["data"]["failed"]} 条')

    print()
    print('--- 步骤 4: 验证批量退回后的数据一致性 ---')
    for r in res['data']['results']:
        if r['success']:
            detail = api_get(f'/orders/{r["orderId"]}')['data']
            print(f'  [{r["orderId"]}] {r["title"]}')
            print(f'    状态: {detail["status_label"]}')
            print(f'    当前处理人: {detail["current_handler_name"]}')

            # 找批量退回异常
            batch_ex = None
            for ex in detail['exception_logs']:
                if ex['type'] == 'batch_return_for_correction':
                    batch_ex = ex
                    break

            if batch_ex:
                print(f'    异常类型: {batch_ex["type"]}')
                print(f'    操作人: {batch_ex.get("operator_name", "无")}')
                print(f'    责任人: {batch_ex.get("timeout_handler_name", "无")}')
            else:
                print(f'    ⚠️  未找到批量退回异常记录')
            print()

print('--- 步骤 5: 验证列表页统计同步 ---')
stats = api_get('/orders/stats')['data']
print(f'  总数: {stats["total"]}')
print(f'  草稿: {stats["byStatus"]["draft"]}')
print(f'  待复核: {stats["byStatus"]["pending_review"]}')
print(f'  待确认: {stats["byStatus"]["pending_confirm"]}')
print(f'  已归档: {stats["byStatus"]["archived"]}')

print()
print('✅ 测试完成')
