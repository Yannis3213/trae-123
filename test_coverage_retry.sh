#!/bin/bash
set -e

BASE_URL="http://localhost:8005"

echo "=== 登录 ==="
LOGIN_RESP=$(curl -s -X POST "$BASE_URL/api/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"username":"prodmanager","password":"123456"}')
TOKEN=$(echo "$LOGIN_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin)['token'])")
echo "Token 已获取"
echo

echo "=== 1. 验证 PS20260619002 单据（覆盖补正后状态回流） ==="
ORDER_ID=$(curl -s "$BASE_URL/api/delivery-orders" -H "Authorization: Bearer $TOKEN" | python3 -c "
import sys, json
data = json.load(sys.stdin)
for d in data:
    if d['orderNo'] == 'PS20260619002':
        print(d['id'])
        break
")

ORDER_DETAIL=$(curl -s "$BASE_URL/api/delivery-orders/$ORDER_ID" -H "Authorization: Bearer $TOKEN")
echo "$ORDER_DETAIL" | python3 -c "
import sys, json
d = json.load(sys.stdin)['order']
checks = [
    ('状态', d['status'], '待核验'),
    ('当前处理人', d['currentHandler'], '王强'),
    ('版本号', d['version'], 3),
    ('配送装车（补正）', d['loadingDetail'], '补正后'),
    ('门店签收（补正）', d['signDetail'], '补正后'),
    ('差异反馈（补正）', d['differenceNote'], '核验失败'),
    ('审计备注（补正）', d['auditRemark'], '重试补正覆盖'),
]
all_ok = True
for name, val, expect in checks:
    ok = expect in str(val)
    if not ok: all_ok = False
    print(f\"  {'✅' if ok else '❌'} {name}: {val}\")

trails = json.loads(sys.stdin.read()) if False else json.loads('''$ORDER_DETAIL''')['auditTrails']
print(f\"  审计轨迹: {len(trails)} 条\")
cover_trail = [t for t in trails if '重试导入覆盖' in t['action']]
if cover_trail:
    t = cover_trail[0]
    print(f\"  ✅ 覆盖审计: oldStatus={t['oldStatus']}, newStatus={t['newStatus']}\")
    print(f\"     备注: {t['remark']}\")
    if '含补正数据' in t['remark'] and t['oldStatus'] == '核验失败' and t['newStatus'] == '待核验':
        print('  ✅ 状态回流验证通过')
    else:
        all_ok = False
        print('  ❌ 状态回流验证失败')
else:
    all_ok = False
    print('  ❌ 未找到重试导入覆盖审计轨迹')

print()
print('🎉 PS20260619002 覆盖补正+状态回流验证通过！' if all_ok else '❌ 验证失败')
"
echo

echo "=== 2. 导入记录列表验证 ==="
RECORDS=$(curl -s "$BASE_URL/api/import-records" -H "Authorization: Bearer $TOKEN")
echo "$RECORDS" | python3 -c "
import sys, json
records = json.load(sys.stdin)
print(f'  导入记录数: {len(records)}')
for r in records:
    print(f\"    - {r['batchNo']}: 总计{r['totalCount']}, 成功{r['successCount']}, 失败{r['failureCount']}, 重试{r['retryCount']}次\")
"
echo

echo "=== 3. 查看批次一详情（含失败项） ==="
BATCH1_ID=$(echo "$RECORDS" | python3 -c "
import sys, json
records = json.load(sys.stdin)
for r in records:
    if 'BATCH20260619001' in r['batchNo']:
        print(r['id'])
        break
")

BATCH1_DETAIL=$(curl -s "$BASE_URL/api/import-records/$BATCH1_ID" -H "Authorization: Bearer $TOKEN")
echo "$BATCH1_DETAIL" | python3 -c "
import sys, json
d = json.load(sys.stdin)
print(f\"  批次: {d['record']['batchNo']}\")
print(f\"  失败项: {len([x for x in d['details'] if not x['success']])} 条\")
for detail in d['details']:
    if not detail['success']:
        has_raw = '✅' if detail.get('rawRowData') else '❌'
        print(f\"    {has_raw} 行{detail['rowIndex']} {detail['orderNo']}: {detail['errorMessage']}\")
"
echo

echo "=== 4. 模拟真实覆盖重试测试（用 PS20260619001 待核验单据做覆盖重试） ==="
# 找一个失败项，或者我们直接构造一个新的导入批次来测试
# 先看批次二的详情
BATCH2_ID=$(echo "$RECORDS" | python3 -c "
import sys, json
records = json.load(sys.stdin)
for r in records:
    if 'R1' in r['batchNo']:
        print(r['id'])
        break
")

BATCH2_DETAIL=$(curl -s "$BASE_URL/api/import-records/$BATCH2_ID" -H "Authorization: Bearer $TOKEN")
echo "$BATCH2_DETAIL" | python3 -c "
import sys, json
d = json.load(sys.stdin)
print(f\"  重试批次 R1: {d['record']['batchNo']}\")
print(f\"  总计: {d['record']['totalCount']}, 成功: {d['record']['successCount']}, 失败: {d['record']['failureCount']}\")
"
echo

echo "=== 5. 真实覆盖重试：对批次二中的 PS20260619002 失败项执行重试（带补正） ==="
# 先找出 PS20260619002 失败项的 detailId
DETAIL2_ID=$(echo "$BATCH2_DETAIL" | python3 -c "
import sys, json
d = json.load(sys.stdin)
for detail in d['details']:
    if detail['orderNo'] == 'PS20260619002' and not detail['success']:
        print(detail['id'])
        break
")

if [ -n "$DETAIL2_ID" ]; then
  echo "  失败项 detailId: $DETAIL2_ID"
  echo "  执行重试（带补正）..."
  
  RETRY_RESP=$(curl -s -X POST "$BASE_URL/api/import-records/$BATCH2_ID/retry" \
    -H "Content-Type: application/json" \
    -H "Authorization: Bearer $TOKEN" \
    -d "{\"corrections\":[{
      \"detailId\": \"$DETAIL2_ID\",
      \"storeName\": \"海淀中关村店\",
      \"currentHandler\": \"李娜\",
      \"loadingDetail\": \"冷链车京B·66666装车05:45（再次补正）\",
      \"signDetail\": \"门店签收：王主管10:00（再次补正）\",
      \"differenceNote\": \"二次补正：完善签收信息\",
      \"auditRemark\": \"第二次重试补正：指定李娜为处理人\"
    }]}")
  
  echo "$RETRY_RESP" | python3 -c "
import sys, json
d = json.load(sys.stdin)
print(f\"  新批次: {d['record']['batchNo']}\")
print(f\"  结果: 成功{d['record']['successCount']}, 失败{d['record']['failureCount']}\")

# 找到 PS20260619002 的结果
for detail in d['details']:
    if detail['orderNo'] == 'PS20260619002':
        print(f\"  PS20260619002: {'✅ 成功' if detail['success'] else '❌ 失败'} - {detail['resultType']}\")
        if detail.get('rawRowData'):
            import json as j
            raw = j.loads(detail['rawRowData'])
            print(f\"     补正后处理人: {raw.get('currentHandler', '-')}\")
            print(f\"     补正后配送装车: {raw.get('loadingDetail', '-')[:30]}...\")
"
  echo

  echo "=== 6. 验证覆盖后 PS20260619002 的状态和处理人 ==="
  ORDER_AFTER=$(curl -s "$BASE_URL/api/delivery-orders/$ORDER_ID" -H "Authorization: Bearer $TOKEN")
  echo "$ORDER_AFTER" | python3 -c "
import sys, json
d = json.load(sys.stdin)['order']
checks = [
    ('状态', d['status'], '待核验'),
    ('当前处理人', d['currentHandler'], '李娜'),
    ('版本号', d['version'], 4),
]
all_ok = True
for name, val, expect in checks:
    ok = expect in str(val) if isinstance(val, str) else val == expect
    if not ok: all_ok = False
    print(f\"  {'✅' if ok else '❌'} {name}: {val} (预期: {expect})\")

trails = json.loads('''$ORDER_AFTER''')['auditTrails']
retry_trails = [t for t in trails if '重试导入覆盖' in t['action']]
print(f\"  覆盖审计轨迹数: {len(retry_trails)} 条\")
for t in retry_trails:
    print(f\"    - {t['action']}: {t['oldStatus']} → {t['newStatus']}\")

print()
print('🎉 覆盖重试+状态回流+处理人更新验证全部通过！' if all_ok else '❌ 验证失败')
"
else
  echo "  未找到 PS20260619002 失败项，跳过覆盖重试测试"
fi

echo
echo "=== 全部验证完成 ==="
