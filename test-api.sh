#!/bin/bash
set -e

BASE_URL="http://localhost:8002/api"
echo "=== 安全整改单系统 API 链路测试 ==="
echo ""

echo "=== 1. 登录获取 token (manager1) ==="
LOGIN_RESP=$(curl -s -X POST "$BASE_URL/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"username":"manager1","password":"manager123"}')
echo "$LOGIN_RESP" | python3 -m json.tool
TOKEN=$(echo "$LOGIN_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin)['data']['token'])")
echo "Token: $TOKEN"
echo ""

echo "=== 2. 获取 o8 单据详情（状态应为 completed） ==="
curl -s -H "Authorization: Bearer $TOKEN" "$BASE_URL/orders/o8" | python3 -m json.tool
echo ""

echo "=== 3. 测试复核归档接口（archived=true） ==="
curl -s -X PUT "$BASE_URL/orders/o8/review" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "archived": true,
    "remark": "符合归档要求，同意归档",
    "evidence": ["cable1.jpg", "cable2.jpg", "review_doc.pdf"],
    "exceptionReason": "",
    "version": 2
  }' | python3 -m json.tool
echo ""

echo "=== 4. 再次获取 o8 单据，验证状态变为 archived，version 递增 ==="
curl -s -H "Authorization: Bearer $TOKEN" "$BASE_URL/orders/o8" | python3 -m json.tool
echo ""

echo "=== 5. 测试退回操作 - 先获取 o3 单据（状态应为 completed） ==="
curl -s -H "Authorization: Bearer $TOKEN" "$BASE_URL/orders/o3" | python3 -m json.tool
echo ""

echo "=== 6. 测试复核退回（archived=false），需填写异常原因 ==="
curl -s -X PUT "$BASE_URL/orders/o3/review" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "archived": false,
    "remark": "证据不完整，需补充现场照片",
    "evidence": ["photo2.jpg", "photo3.jpg"],
    "exceptionReason": "缺少整改前对比照片，无法验证整改效果",
    "version": 3
  }' | python3 -m json.tool
echo ""

echo "=== 7. 验证 o3 状态变为 inspecting ==="
curl -s -H "Authorization: Bearer $TOKEN" "$BASE_URL/orders/o3" | python3 -m json.tool
echo ""

echo "=== 8. 测试业主签认接口 - 先登录 supervisor，推进 o2 到 completed ==="
SUPERVISOR_RESP=$(curl -s -X POST "$BASE_URL/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"username":"supervisor1","password":"super123"}')
SUPERVISOR_TOKEN=$(echo "$SUPERVISOR_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin)['data']['token'])")
echo "Supervisor Token: $SUPERVISOR_TOKEN"
echo ""

echo "=== 9. supervisor 将 o2 从 inspecting 推进到 completed ==="
curl -s -X PUT "$BASE_URL/orders/o2/inspect" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $SUPERVISOR_TOKEN" \
  -d '{
    "passed": true,
    "exceptionReason": "",
    "version": 2
  }' | python3 -m json.tool
echo ""

echo "=== 10. 验证 o2 状态变为 completed ==="
curl -s -H "Authorization: Bearer $SUPERVISOR_TOKEN" "$BASE_URL/orders/o2" | python3 -m json.tool
echo ""

echo "=== 11. manager 登录进行业主签认 ==="
echo "Manager Token: $TOKEN"
echo ""

echo "=== 12. 测试业主签认通过（confirmed=true） ==="
curl -s -X PUT "$BASE_URL/orders/o2/confirm" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "confirmed": true,
    "remark": "业主方确认整改合格，同意归档",
    "evidence": ["photo1.jpg", "owner_approval.pdf"],
    "exceptionReason": "",
    "version": 3
  }' | python3 -m json.tool
echo ""

echo "=== 13. 验证 o2 状态变为 archived ==="
curl -s -H "Authorization: Bearer $TOKEN" "$BASE_URL/orders/o2" | python3 -m json.tool
echo ""

echo "=== 14. 查看 o2 的操作日志和审计追踪 ==="
curl -s -H "Authorization: Bearer $TOKEN" "$BASE_URL/orders/o2/logs" | python3 -m json.tool
echo ""

echo "=== 15. 测试批量操作 - 复核归档 o6 ==="
echo "先检查 o6 状态..."
curl -s -H "Authorization: Bearer $SUPERVISOR_TOKEN" "$BASE_URL/orders/o6" | python3 -m json.tool
echo ""

echo "=== 16. supervisor 将 o6 推进到 completed ==="
curl -s -X PUT "$BASE_URL/orders/o6/inspect" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $SUPERVISOR_TOKEN" \
  -d '{
    "passed": true,
    "exceptionReason": "",
    "version": 2
  }' | python3 -m json.tool
echo ""

echo "=== 17. 批量复核归档 o6 和 o2（但 o2 已 archived，应该失败） ==="
curl -s -X POST "$BASE_URL/orders/batch" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "orderIds": ["o6", "o2"],
    "action": "review",
    "payload": {
      "archived": true,
      "remark": "批量复核归档",
      "exceptionReason": ""
    },
    "versions": {"o6": 3, "o2": 4}
  }' | python3 -m json.tool
echo ""

echo "=== 测试完成 ==="
