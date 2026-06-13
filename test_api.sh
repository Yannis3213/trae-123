#!/bin/bash
set -e

echo "========================================="
echo "Testing Water Workorder System API"
echo "========================================="

BASE_URL="http://localhost:8104/api"

echo ""
echo "1. Login as meter_supervisor"
echo "-----------------------------------------"
LOGIN_RESPONSE=$(curl -s -X POST "$BASE_URL/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"username":"meter_supervisor","password":"123456"}')
echo "Response: $LOGIN_RESPONSE"
TOKEN=$(echo "$LOGIN_RESPONSE" | python3 -c "import sys,json; print(json.load(sys.stdin)['token'])")
echo "Token extracted."

echo ""
echo "2. Get Stats for meter_supervisor"
echo "-----------------------------------------"
curl -s -H "Authorization: Bearer $TOKEN" "$BASE_URL/workorders/stats" | python3 -m json.tool

echo ""
echo "3. Get Work Order List"
echo "-----------------------------------------"
curl -s -H "Authorization: Bearer $TOKEN" "$BASE_URL/workorders?pageSize=10" | python3 -c "
import sys, json
d = json.load(sys.stdin)
print(f'Total: {d[\"total\"]}')
for wo in d['list']:
    missing = wo.get('missingMaterials', [])
    print(f'  {wo[\"orderNo\"]:15} | {wo[\"statusName\"]:6} | 齐全:{str(wo[\"hasAllMaterials\"]):5} | 缺失:{missing}')
"

echo ""
echo "4. Get Detail for WO20240601001 (normal flow)"
echo "-----------------------------------------"
curl -s -H "Authorization: Bearer $TOKEN" "$BASE_URL/workorders/wo-001" | python3 -c "
import sys, json
d = json.load(sys.stdin)
print(f'工单号: {d[\"orderNo\"]}')
print(f'状态: {d[\"statusName\"]} (v{d[\"version\"]})')
print(f'客户: {d[\"customerName\"]}')
print(f'当前处理人: {d[\"currentHandlerName\"]}')
print(f'材料齐全: {d[\"hasAllMaterials\"]}')
print(f'缺失材料: {d[\"missingMaterials\"]}')
print(f'可审核: {d[\"canApprove\"]}')
print(f'异常数: {len(d[\"exceptions\"])}')
print(f'处理记录数: {len(d[\"records\"])}')
"

echo ""
echo "5. Try to approve WO20240601002 (missing materials - should FAIL)"
echo "-----------------------------------------"
APPROVE_RESP=$(curl -s -X POST "$BASE_URL/workorders/status" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"workOrderId":"wo-002","targetStatus":"review_passed","version":1,"reason":"测试审核通过"}')
echo "Response: $APPROVE_RESP"

echo ""
echo "6. Test Version Conflict"
echo "-----------------------------------------"
VERSION_RESP=$(curl -s -X POST "$BASE_URL/workorders/status" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"workOrderId":"wo-001","targetStatus":"review_passed","version":999,"reason":"测试版本冲突"}')
echo "Response: $VERSION_RESP"

echo ""
echo "7. Login as window_staff (to test permission check)"
echo "-----------------------------------------"
STAFF_LOGIN=$(curl -s -X POST "$BASE_URL/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"username":"window_staff","password":"123456"}')
STAFF_TOKEN=$(echo "$STAFF_LOGIN" | python3 -c "import sys,json; print(json.load(sys.stdin)['token'])")
echo "Logged in as window_staff."

echo ""
echo "8. Try to approve as window_staff (should FAIL - permission denied)"
echo "-----------------------------------------"
PERM_RESP=$(curl -s -X POST "$BASE_URL/workorders/status" \
  -H "Authorization: Bearer $STAFF_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"workOrderId":"wo-001","targetStatus":"review_passed","version":1,"reason":"越权测试"}')
echo "Response: $PERM_RESP"

echo ""
echo "9. Login as business_manager"
echo "-----------------------------------------"
MGR_LOGIN=$(curl -s -X POST "$BASE_URL/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"username":"business_manager","password":"123456"}')
MGR_TOKEN=$(echo "$MGR_LOGIN" | python3 -c "import sys,json; print(json.load(sys.stdin)['token'])")
echo "Logged in as business_manager."

echo ""
echo "10. Get stats for business_manager"
echo "-----------------------------------------"
curl -s -H "Authorization: Bearer $MGR_TOKEN" "$BASE_URL/workorders/stats" | python3 -m json.tool

echo ""
echo "========================================="
echo "API Testing Complete!"
echo "========================================="
