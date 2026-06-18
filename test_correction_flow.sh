#!/bin/bash
set -e

TOKEN=$(curl -s -X POST http://localhost:8005/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"prodmanager","password":"123456"}' | \
  python3 -c "import sys,json; print(json.load(sys.stdin)['token'])")

echo "=== 1. 登录成功，Token: ${TOKEN:0:20}... ==="

echo ""
echo "=== 2. 批量导入（含补正字段） ==="
DATE=$(date +%Y%m%d)
RESP=$(curl -s -X POST http://localhost:8005/api/batch-import \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "fileName": "测试补正链路.xlsx",
    "rows": [
      {
        "orderNo": "PS'"$DATE"'999",
        "storeName": "大兴亦庄店",
        "deliveryDate": "2026-06-19",
        "totalAmount": 8800,
        "responsiblePerson": "张伟",
        "priority": "高",
        "deadline": "2026-06-20",
        "currentHandler": "张伟",
        "loadingDetail": "冷链车京F·77777装车05:30",
        "signDetail": "门店签收：孙经理08:15",
        "differenceNote": "数量差异：+2箱",
        "auditRemark": "补正链路测试：首次导入"
      },
      {
        "orderNo": "PS'"$DATE"'998",
        "storeName": "",
        "deliveryDate": "",
        "totalAmount": 0,
        "responsiblePerson": "",
        "priority": "中",
        "deadline": "",
        "currentHandler": "",
        "loadingDetail": "",
        "signDetail": "",
        "differenceNote": "",
        "auditRemark": ""
      }
    ]
  }')

echo "$RESP" | python3 -c "
import sys, json
d = json.load(sys.stdin)
r = d['record']
print(f'批次号: {r[\"batchNo\"]}')
print(f'总计: {r[\"totalCount\"]}, 成功: {r[\"successCount\"]}, 失败: {r[\"failureCount\"]}')
for i, detail in enumerate(d['details']):
    status = '✅' if detail['success'] else '❌'
    print(f'  {status} 行{detail[\"rowIndex\"]}: {detail[\"orderNo\"]} -> {detail[\"resultType\"]}')
    if not detail['success']:
        print(f'     原因: {detail[\"errorMessage\"]}')
    if detail.get('rawRowData'):
        print(f'     rawRowData: 已保存 ({len(detail[\"rawRowData\"])} chars)')
"

RECORD_ID=$(echo "$RESP" | python3 -c "import sys,json; print(json.load(sys.stdin)['record']['id'])")
FAILED_DETAIL_ID=$(echo "$RESP" | python3 -c "
import sys,json
d = json.load(sys.stdin)
for detail in d['details']:
    if not detail['success']:
        print(detail['id'])
        break
")
echo ""
echo "导入记录ID: $RECORD_ID"
echo "失败项ID: $FAILED_DETAIL_ID"

echo ""
echo "=== 3. 查看导入详情（验证 rawRowData） ==="
curl -s http://localhost:8005/api/import-records/$RECORD_ID \
  -H "Authorization: Bearer $TOKEN" | \
  python3 -c "
import sys, json
d = json.load(sys.stdin)
for detail in d['details']:
    if not detail['success']:
        print(f'❌ 失败项 {detail[\"orderNo\"]}:')
        print(f'   rawRowData 已保存: {\"YES ✅\" if detail.get(\"rawRowData\") else \"NO ❌\"}')
        if detail.get('rawRowData'):
            print(f'   原始数据: {detail[\"rawRowData\"]}')
"

echo ""
echo "=== 4. 重试导入（带补正 corrections） ==="
RETRY_RESP=$(curl -s -X POST http://localhost:8005/api/import-records/$RECORD_ID/retry \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "corrections": [
      {
        "detailId": "'$FAILED_DETAIL_ID'",
        "storeName": "昌平回龙观店（补正）",
        "totalAmount": 5600,
        "responsiblePerson": "王强",
        "priority": "中",
        "deadline": "2026-06-21",
        "currentHandler": "王强",
        "loadingDetail": "冷链车京G·44444装车06:15（补正）",
        "signDetail": "门店签收：周主管09:00（补正）",
        "differenceNote": "原门店名空，补正为昌平回龙观店",
        "auditRemark": "重试补正：原失败原因是门店名称格式错误"
      }
    ]
  }')

echo "$RETRY_RESP" | python3 -c "
import sys, json
d = json.load(sys.stdin)
r = d['record']
print(f'重试批次号: {r[\"batchNo\"]}')
print(f'总计: {r[\"totalCount\"]}, 成功: {r[\"successCount\"]}, 失败: {r[\"failureCount\"]}')
for detail in d['details']:
    status = '✅' if detail['success'] else '❌'
    print(f'  {status} {detail[\"orderNo\"]} -> {detail[\"resultType\"]}')
    if detail.get('rawRowData') and 'auditRemark' in detail['rawRowData']:
        import json as j
        raw = j.loads(detail['rawRowData'])
        print(f'     补正后 auditRemark: {raw.get(\"auditRemark\", \"空\")}')
        print(f'     补正后 storeName: {raw.get(\"storeName\", \"空\")}')
"

RETRY_DELIVERY_ID=$(echo "$RETRY_RESP" | python3 -c "
import sys,json
d = json.load(sys.stdin)
for detail in d['details']:
    if detail['success']:
        print(detail['deliveryId'])
        break
")

echo ""
echo "=== 5. 验证新单据的补正字段（状态/处理人/版本/差异/审计） ==="
curl -s http://localhost:8005/api/delivery-orders/$RETRY_DELIVERY_ID \
  -H "Authorization: Bearer $TOKEN" | \
  python3 -c "
import sys, json
d = json.load(sys.stdin)
checks = [
    ('订单号', d.get('orderNo'), 'PS'),
    ('门店', d.get('storeName'), '昌平回龙观店'),
    ('状态', d.get('status'), '待核验'),
    ('当前处理人', d.get('currentHandler'), '王强'),
    ('版本号', d.get('version'), 1),
    ('配送装车', d.get('loadingDetail'), '冷链车京G'),
    ('门店签收', d.get('signDetail'), '周主管'),
    ('差异反馈', d.get('differenceNote'), '原门店名空'),
    ('审计备注', d.get('auditRemark'), '重试补正'),
]
all_ok = True
for name, val, expect in checks:
    ok = str(expect) in str(val) if isinstance(val, str) else val == expect
    status = '✅' if ok else '❌'
    if not ok: all_ok = False
    print(f'  {status} {name}: {val} (预期含 \"{expect}\")')
print(f'审计轨迹数: {len(d[\"auditTrails\"])}')
for at in d['auditTrails']:
    has_correction = '补正' in at['remark'] or 'correction' in at['remark'].lower()
    status = '✅' if has_correction else '⚠️'
    print(f'  {status} {at[\"action\"]}: {at[\"remark\"]}')
print()
if all_ok:
    print('✅ 全部字段验证通过！')
else:
    print('❌ 部分字段验证失败！')
    sys.exit(1)
"

echo ""
echo "🎉 导入-失败-补正-重试 全链路验证通过！"
