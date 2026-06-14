#!/bin/bash

BASE="http://127.0.0.1:8105/api"

echo "=== 先重置种子数据 ==="
curl -s -X POST "$BASE/seed?force=true" > /dev/null
echo "完成"

echo ""
echo "=== 测试 1: 删除附件（正常操作）==="
echo "删除前，订单1附件数："
curl -s "$BASE/verification/orders/1" \
  -H 'X-Role: auditor' \
  -H 'X-User-Id: 3' \
  -H 'X-User-Name: 王审核' \
  | python3 -c "import sys,json; d=json.load(sys.stdin)['data']; print(f'  版本={d[\"version\"]}, 附件数={len(d[\"attachments\"])}')"

curl -s -X DELETE "$BASE/orders/1/attachments/1" \
  -H 'X-Role: auditor' \
  -H 'X-User-Id: 3' \
  -H 'X-User-Name: 王审核' \
  -H 'Content-Type: application/json' \
  -d '{"version": 1}' \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print(f'  结果: 成功={d[\"success\"]}, 类型={d.get(\"type\")}, 消息={d[\"message\"]}, 新版本={d.get(\"data\",{}).get(\"version\")}')"

echo "删除后，订单1附件数："
curl -s "$BASE/verification/orders/1" \
  -H 'X-Role: auditor' \
  -H 'X-User-Id: 3' \
  -H 'X-User-Name: 王审核' \
  | python3 -c "import sys,json; d=json.load(sys.stdin)['data']; print(f'  版本={d[\"version\"]}, 附件数={len(d[\"attachments\"])}')"

echo ""
echo "=== 测试 2: 解决异常（正常操作）==="
echo "解决前，订单4异常数："
curl -s "$BASE/registration/orders/4" \
  -H 'X-Role: registrar' \
  -H 'X-User-Id: 2' \
  -H 'X-User-Name: 李登记' \
  | python3 -c "
import sys,json
d = json.load(sys.stdin)['data']
print(f'  版本={d[\"version\"]}')
for e in d['exceptionReasons']:
    print(f'  异常: {e[\"reason\"]} | 已解决={e[\"isResolved\"]}')
"

curl -s -X POST "$BASE/orders/4/exceptions/1/resolve" \
  -H 'X-Role: registrar' \
  -H 'X-User-Id: 2' \
  -H 'X-User-Name: 李登记' \
  -H 'Content-Type: application/json' \
  -d '{"resolveRemark": "已补充佣金确认单", "version": 2}' \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print(f'  结果: 成功={d[\"success\"]}, 类型={d.get(\"type\")}, 消息={d[\"message\"]}, 新版本={d.get(\"data\",{}).get(\"version\")}')"

echo "解决后，订单4异常数："
curl -s "$BASE/registration/orders/4" \
  -H 'X-Role: registrar' \
  -H 'X-User-Id: 2' \
  -H 'X-User-Name: 李登记' \
  | python3 -c "
import sys,json
d = json.load(sys.stdin)['data']
print(f'  版本={d[\"version\"]}')
for e in d['exceptionReasons']:
    print(f'  异常: {e[\"reason\"]} | 已解决={e[\"isResolved\"]} | 解决备注={e.get(\"resolveRemark\",\"\")}')
"

echo ""
echo "=== 测试 3: 复核节点附件上传（场景3）==="
echo "操作前，订单3（review节点）数据："
curl -s "$BASE/review/orders/3" \
  -H 'X-Role: reviewer' \
  -H 'X-User-Id: 5' \
  -H 'X-User-Name: 钱复核' \
  | python3 -c "
import sys,json
d = json.load(sys.stdin)['data']
print(f'  版本={d[\"version\"]}, 节点={d[\"currentNode\"]}, 处理人={d[\"handlerName\"]}')
print(f'  附件数={len(d[\"attachments\"])}, 备注数={len(d[\"auditNotes\"])}')
"

echo ""
echo "钱复核上传附件（正常操作）："
curl -s -X POST "$BASE/orders/3/attachments" \
  -H 'X-Role: reviewer' \
  -H 'X-User-Id: 5' \
  -H 'X-User-Name: 钱复核' \
  -H 'Content-Type: application/json' \
  -d '{"fileName": "复核归档附件.pdf", "fileUrl": "#", "category": "review_voucher", "version": 2}' \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print(f'  结果: 成功={d[\"success\"]}, 类型={d.get(\"type\")}, 消息={d[\"message\"]}, 新版本={d.get(\"data\",{}).get(\"version\")}')"

echo ""
echo "孙复核越权上传附件："
curl -s -X POST "$BASE/orders/3/attachments" \
  -H 'X-Role: reviewer' \
  -H 'X-User-Id: 6' \
  -H 'X-User-Name: 孙复核' \
  -H 'Content-Type: application/json' \
  -d '{"fileName": "越权附件.pdf", "fileUrl": "#", "category": "other", "version": 3}' \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print(f'  结果: 成功={d[\"success\"]}, 类型={d.get(\"type\")}, 消息={d[\"message\"]}')"

echo ""
echo "=== 测试 4: 已归档订单禁止操作（订单5）==="
curl -s -X POST "$BASE/orders/5/notes" \
  -H 'X-Role: reviewer' \
  -H 'X-User-Id: 5' \
  -H 'X-User-Name: 钱复核' \
  -H 'Content-Type: application/json' \
  -d '{"content": "归档后测试", "noteType": "general", "version": 3}' \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print(f'  结果: 成功={d[\"success\"]}, 类型={d.get(\"type\")}, 消息={d[\"message\"]}')"
