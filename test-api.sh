#!/bin/bash

set -e

echo "========================================"
echo "  设备点检单系统 - API 穿透测试脚本"
echo "========================================"
echo ""

BASE_URL="http://localhost:8007"

declare -A TOKENS

echo "[测试 0] 用户登录获取 Token"
echo "----------------------------------------"

# 登录函数
login() {
    local username=$1
    local password=$2
    
    local response=$(curl -s -X POST "$BASE_URL/api/auth/login" \
        -H "Content-Type: application/json" \
        -d "{\"username\":\"$username\",\"password\":\"$password\"}")
    
    local token=$(echo "$response" | grep -o '"token":"[^"]*"' | cut -d'"' -f4)
    
    if [ -n "$token" ]; then
        TOKENS[$username]=$token
        echo "✅ $username 登录成功"
    else
        echo "❌ $username 登录失败: $response"
        exit 1
    fi
}

# 登录三个账号
login "planner" "password123"
login "foreman" "password123"
login "manager" "password123"

echo ""
echo "[测试 1] 获取设备点检单列表"
echo "----------------------------------------"

curl -s -X GET "$BASE_URL/api/orders?page=1&page_size=10" \
    -H "Authorization: Bearer ${TOKENS[planner]}" | python3 -m json.tool 2>/dev/null | head -60

echo ""
echo "[测试 2] 获取统计数据"
echo "----------------------------------------"

curl -s -X GET "$BASE_URL/api/statistics/summary" \
    -H "Authorization: Bearer ${TOKENS[planner]}" | python3 -m json.tool 2>/dev/null

echo ""
echo "[测试 3] 获取详情 (单号 1)"
echo "----------------------------------------"

curl -s -X GET "$BASE_URL/api/orders/1" \
    -H "Authorization: Bearer ${TOKENS[planner]}" | python3 -m json.tool 2>/dev/null

echo ""
echo "[测试 4] 越权测试 - 车间主任尝试派发 (应该失败)"
echo "----------------------------------------"

curl -s -X POST "$BASE_URL/api/orders/process" \
    -H "Authorization: Bearer ${TOKENS[foreman]}" \
    -H "Content-Type: application/json" \
    -d '{
        "order_id": 1,
        "current_version": 1,
        "action": "dispatch",
        "correction_reason": "越权测试"
    }' | python3 -m json.tool 2>/dev/null

echo ""
echo "[测试 5] 正常流程 - 生产计划员派发"
echo "----------------------------------------"

curl -s -X POST "$BASE_URL/api/orders/process" \
    -H "Authorization: Bearer ${TOKENS[planner]}" \
    -H "Content-Type: application/json" \
    -d '{
        "order_id": 1,
        "current_version": 1,
        "action": "dispatch",
        "correction_reason": "请尽快处理该设备点检",
        "has_evidence": false
    }' | python3 -m json.tool 2>/dev/null

echo ""
echo "[测试 6] 重复提交/版本冲突 - 使用旧版本号提交 (应该失败)"
echo "----------------------------------------"

curl -s -X POST "$BASE_URL/api/orders/process" \
    -H "Authorization: Bearer ${TOKENS[planner]}" \
    -H "Content-Type: application/json" \
    -d '{
        "order_id": 1,
        "current_version": 1,
        "action": "dispatch",
        "correction_reason": "重复提交测试"
    }' | python3 -m json.tool 2>/dev/null

echo ""
echo "[测试 7] 状态冲突 - 已派发单据再次派发 (应该失败)"
echo "----------------------------------------"

curl -s -X POST "$BASE_URL/api/orders/process" \
    -H "Authorization: Bearer ${TOKENS[planner]}" \
    -H "Content-Type: application/json" \
    -d '{
        "order_id": 1,
        "current_version": 2,
        "action": "dispatch",
        "correction_reason": "状态冲突测试"
    }' | python3 -m json.tool 2>/dev/null

echo ""
echo "[测试 8] 车间主任处理完成 - 缺证据 (应该失败)"
echo "----------------------------------------"

curl -s -X POST "$BASE_URL/api/orders/process" \
    -H "Authorization: Bearer ${TOKENS[foreman]}" \
    -H "Content-Type: application/json" \
    -d '{
        "order_id": 2,
        "current_version": 2,
        "action": "process",
        "result": "设备点检完成，故障已修复",
        "has_evidence": false
    }' | python3 -m json.tool 2>/dev/null

echo ""
echo "[测试 9] 车间主任处理完成 - 带证据 (应该成功)"
echo "----------------------------------------"

curl -s -X POST "$BASE_URL/api/orders/process" \
    -H "Authorization: Bearer ${TOKENS[foreman]}" \
    -H "Content-Type: application/json" \
    -d '{
        "order_id": 2,
        "current_version": 2,
        "action": "process",
        "result": "设备点检完成，故障已修复，更换轴承一个",
        "has_evidence": true
    }' | python3 -m json.tool 2>/dev/null

echo ""
echo "[测试 10] 厂务经理复核通过"
echo "----------------------------------------"

curl -s -X POST "$BASE_URL/api/orders/process" \
    -H "Authorization: Bearer ${TOKENS[manager]}" \
    -H "Content-Type: application/json" \
    -d '{
        "order_id": 2,
        "current_version": 3,
        "action": "review",
        "result": "复核通过，维修质量合格",
        "audit_remark": "维修记录完整，验收通过",
        "has_evidence": false
    }' | python3 -m json.tool 2>/dev/null

echo ""
echo "[测试 11] 状态冲突 - 已关闭单据尝试处理 (应该失败)"
echo "----------------------------------------"

curl -s -X POST "$BASE_URL/api/orders/process" \
    -H "Authorization: Bearer ${TOKENS[manager]}" \
    -H "Content-Type: application/json" \
    -d '{
        "order_id": 3,
        "current_version": 4,
        "action": "process",
        "result": "测试"
    }' | python3 -m json.tool 2>/dev/null

echo ""
echo "[测试 12] 逾期单据批量处理 - 应该被拦截"
echo "----------------------------------------"

curl -s -X POST "$BASE_URL/api/orders/batch-process" \
    -H "Authorization: Bearer ${TOKENS[planner]}" \
    -H "Content-Type: application/json" \
    -d '{
        "actions": [
            {
                "order_id": 4,
                "current_version": 1,
                "action": "dispatch",
                "correction_reason": "批量派发逾期单据",
                "has_evidence": true
            }
        ]
    }' | python3 -m json.tool 2>/dev/null

echo ""
echo "[测试 12-2] 批量处理完整字段示例 - manager 批量复核"
echo "----------------------------------------"

echo "注意：以下为请求体示例，包含所有可选字段"
cat <<'EOF'
POST /api/orders/batch-process
{
  "actions": [
    {
      "order_id": 1,
      "current_version": 1,
      "action": "dispatch",
      "correction_reason": "批量派发补正原因",
      "has_evidence": true
    },
    {
      "order_id": 2,
      "current_version": 3,
      "action": "review",
      "result": "复核通过",
      "audit_remark": "批量复核审计备注",
      "has_evidence": true
    },
    {
      "order_id": 3,
      "current_version": 2,
      "action": "process",
      "result": "批量处理完成",
      "evidence_note": "异常原因说明",
      "has_evidence": true
    }
  ]
}

返回格式：
{
  "total": 3,
  "success_count": 2,
  "failure_count": 1,
  "results": [
    {
      "order_id": 1,
      "order_no": "INSP-2026-0601",
      "success": true,
      "message": "处理成功",
      "error_code": null
    },
    {
      "order_id": 2,
      "order_no": "INSP-2026-0602",
      "success": false,
      "message": "版本冲突：当前版本4，提交版本3",
      "error_code": "VERSION_CONFLICT"
    },
    {
      "order_id": 3,
      "order_no": "INSP-2026-0603",
      "success": true,
      "message": "处理成功",
      "error_code": null
    }
  ]
}
EOF

echo ""
echo "[测试 13] 车间主任退回补正 - 不能退回自己处理的单据 (应该失败)"
echo "----------------------------------------"

# 先确认当前处理人
echo "先确认单据1当前状态..."
curl -s -X GET "$BASE_URL/api/orders/1" \
    -H "Authorization: Bearer ${TOKENS[foreman]}" | python3 -m json.tool 2>/dev/null | grep -E '"status"|"current_handler"'

# 尝试退回（应该失败，因为 foreman 是当前处理人但还没处理）
curl -s -X POST "$BASE_URL/api/orders/process" \
    -H "Authorization: Bearer ${TOKENS[foreman]}" \
    -H "Content-Type: application/json" \
    -d '{
        "order_id": 1,
        "current_version": 2,
        "action": "return",
        "return_reason": "测试退回"
    }' | python3 -m json.tool 2>/dev/null

echo ""
echo "[测试 14] 生产计划员创建新单据"
echo "----------------------------------------"

curl -s -X POST "$BASE_URL/api/orders" \
    -H "Authorization: Bearer ${TOKENS[planner]}" \
    -H "Content-Type: application/json" \
    -d '{
        "title": "测试新建设备点检单",
        "description": "测试创建新单据",
        "equipment_code": "EQ-TEST-001",
        "equipment_name": "测试设备",
        "priority": "high",
        "deadline": "'"$(date -v+7d +%Y-%m-%dT%H:%M:%S)"'Z",
        "work_type": "inspection",
        "responsible_person": "测试员",
        "abnormal_tags": ["紧急"]
    }' | python3 -m json.tool 2>/dev/null

echo ""
echo "[测试 15] 验证列表数据持久化"
echo "----------------------------------------"

curl -s -X GET "$BASE_URL/api/orders?status=pending_dispatch&page=1&page_size=5" \
    -H "Authorization: Bearer ${TOKENS[planner]}" | python3 -m json.tool 2>/dev/null

echo ""
echo "========================================"
echo "  API 测试完成"
echo "========================================"
echo ""
echo "前端地址: http://localhost:3007"
echo "后端API:  http://localhost:8007"
echo "Swagger:  http://localhost:8007/swagger"
echo ""
