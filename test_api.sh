#!/bin/bash
cd /Users/kuzhiluoya/Desktop/zqzl/yannis3213/trae-123-10

echo "=== 1. 登录获取 token ==="
TOKEN_REG=$(curl -s -X POST http://localhost:8010/api/auth/login -H "Content-Type: application/json" -d '{"username":"registrar","password":"123456"}' | python3 -c "import sys,json; d=json.load(sys.stdin); print(d['token'])"
echo "Registrar token: $TOKEN_REG"

echo ""
echo "=== 2. 测试补正必填说明（订单5，应该失败，因为没填 correction_note）==="
RESULT=$(curl -s -X POST http://localhost:8010/api/orders/5/correct -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN_REG" -d '{"title": "测试修改标题"}')
echo "返回: $RESULT"

echo ""
echo "=== 3. 登录 supervisor ==="
TOKEN_SUP=$(curl -s -X POST http://localhost:8010/api/auth/login -H "Content-Type: application/json" -d '{"username":"supervisor","password":"123456"}' | python3 -c "import sys,json; d=json.load(sys.stdin); print(d['token'])"
echo "Supervisor token: $TOKEN_SUP"

echo ""
echo "=== 4. 测试异常上报必填原因（订单7，应该失败，没填 exception_reason）==="
RESULT=$(curl -s -X POST http://localhost:8010/api/orders/7/report-exception -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN_SUP" -d '{"exception_type": "timeout"}')
echo "返回: $RESULT"

echo ""
echo "=== 5. 测试月底批量关闭返回字段 ==="
TOKEN_REVIEW=$(curl -s -X POST http://localhost:8010/api/auth/login -H "Content-Type: application/json" -d '{"username":"reviewer","password":"123456"}' | python3 -c "import sys,json; d=json.load(sys.stdin); print(d['token'])"
echo "Reviewer token: $TOKEN_REVIEW"

echo ""
echo "=== 6. 测试月底批量（选择订单7，应该成功，因为它是 processing 状态且非逾期）==="
RESULT=$(curl -s -X POST http://localhost:8010/api/orders/month-end-batch -H "Content-Type: application/json" -H "Authorization: Bearer $TOKEN_REVIEW" -d '{"orderIds": [7], "action": "batch_close", "reason": "测试月底关闭"}')
echo "返回: $RESULT"
