#!/bin/bash
cd "$(dirname "$0")"

BASE_URL="http://localhost:8105/api"
PERSONNEL_HDRS="-H 'X-Role: personnel' -H 'X-User-Id: user_001' -H 'X-User-Name: 张三'"
COMP_HDRS="-H 'X-Role: compensation' -H 'X-User-Id: user_002' -H 'X-User-Name: 李四'"
HRBP_HDRS="-H 'X-Role: hrbp' -H 'X-User-Id: user_003' -H 'X-User-Name: 王五'"

echo "========================================"
echo "  API 自动化测试脚本"
echo "  后端地址: $BASE_URL"
echo "========================================"
echo ""

# Helper function to make requests
make_request() {
    local method=$1
    local endpoint=$2
    local headers=$3
    local body=$4
    local expected_status=$5
    
    echo "--- $method $endpoint ---"
    
    if [ -n "$body" ]; then
        response=$(eval "curl -s -w '\n%{http_code}' -X $method $BASE_URL$endpoint $headers -H 'Content-Type: application/json' -d '$body'")
    else
        response=$(eval "curl -s -w '\n%{http_code}' -X $method $BASE_URL$endpoint $headers")
    fi
    
    status_code=$(echo "$response" | tail -1)
    body=$(echo "$response" | sed '$d')
    
    if [ "$status_code" = "$expected_status" ]; then
        echo "✅ 状态码: $status_code (预期: $expected_status)"
    else
        echo "❌ 状态码: $status_code (预期: $expected_status)"
    fi
    
    if [ "$status_code" = "200" ] || [ "$status_code" = "201" ]; then
        echo "  响应: $(echo "$body" | head -c 200)..."
    else
        echo "  错误: $body"
    fi
    echo ""
}

# Test 1: Health check
echo "=== 1. 基础健康检查 ==="
make_request "GET" "/health" "" "" "200"

# Test 2: Statistics - Personnel
echo "=== 2. 统计面板接口 ==="
make_request "GET" "/statistics" "$PERSONNEL_HDRS" "" "200"

# Test 3: List transfers - Personnel
echo "=== 3. 异动申请列表 ==="
make_request "GET" "/transfers?page=1&pageSize=10" "$PERSONNEL_HDRS" "" "200"

# Test 4: Get transfer detail
echo "=== 4. 异动申请详情 ==="
make_request "GET" "/transfers/TRF-001" "$PERSONNEL_HDRS" "" "200"

# Test 5: 越权测试 - HRBP try to process pending
echo "=== 5. 越权测试 (HRBP 处理待审核) ==="
make_request "POST" "/transfers/TRF-001/process" "$HRBP_HDRS" \
    '{"status":"approved","comment":"越权测试","version":1}' "403"

# Test 6: 状态冲突测试 - Process with wrong status
echo "=== 6. 状态冲突测试 ==="
make_request "POST" "/transfers/TRF-007/process" "$HRBP_HDRS" \
    '{"status":"synced","comment":"已同步的异动不能重复处理","version":1}' "400"

# Test 7: 旧版本提交测试
echo "=== 7. 旧版本提交测试 ==="
make_request "POST" "/transfers/TRF-001/process" "$PERSONNEL_HDRS" \
    '{"status":"approved","comment":"旧版本测试","version":999}' "409"

# Test 8: 缺证据测试 - Compensation without attachments
echo "=== 8. 缺证据测试 ==="
make_request "POST" "/transfers/TRF-005/process" "$COMP_HDRS" \
    '{"status":"approved","comment":"缺附件测试","version":1}' "400"

# Test 9: 重复提交测试
echo "=== 9. 重复提交测试 ==="
make_request "POST" "/transfers/TRF-001/process" "$PERSONNEL_HDRS" \
    '{"status":"approved","comment":"重复提交1","version":1}' "200"
make_request "POST" "/transfers/TRF-001/process" "$PERSONNEL_HDRS" \
    '{"status":"approved","comment":"重复提交2","version":1}' "409"

# Test 10: 返回测试
echo "=== 10. 退回测试 ==="
make_request "POST" "/transfers/TRF-001/return" "$COMP_HDRS" \
    '{"returnReason":"材料不全","correctionRequirement":"补充工资单","correctionReason":"已补充","version":2}' "200"

# Test 11: 台账校验
echo "=== 11. 离线台账校验 ==="
make_request "POST" "/ledger/check" "$PERSONNEL_HDRS" \
    '{"ledgerBatchNo":"LEDGER-001","source":"线下纸质","employeeIds":["EMP001","EMP002"]}' "200"

# Test 12: 重复批次号测试
echo "=== 12. 重复批次号测试 ==="
make_request "POST" "/ledger/check" "$PERSONNEL_HDRS" \
    '{"ledgerBatchNo":"LEDGER-001","source":"线下纸质","employeeIds":["EMP001"]}' "200"

echo "========================================"
echo "  测试完成!"
echo "========================================"
