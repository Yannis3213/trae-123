#!/bin/bash
BASE="http://localhost:8105"
PASS=0; FAIL=0
pass() { echo "  ✅ PASS: $1"; PASS=$((PASS+1)); }
fail() { echo "  ❌ FAIL: $1 - $2"; FAIL=$((FAIL+1)); }
header() { echo; echo "[$1] $2"; }

echo "============================================================"
echo "真实数据边界 - 角色可见性闭环验证"
echo "============================================================"

header "0" "获取Token"
REV_TOK=$(curl -s -X POST "$BASE/api/auth/login" -H "Content-Type: application/json" -d '{"username":"reviewer","password":"reviewer123"}' | python3 -c "import sys,json;print(json.load(sys.stdin).get('access_token',''))")
DIR_TOK=$(curl -s -X POST "$BASE/api/auth/login" -H "Content-Type: application/json" -d '{"username":"director","password":"director123"}' | python3 -c "import sys,json;print(json.load(sys.stdin).get('access_token',''))")
REG_TOK=$(curl -s -X POST "$BASE/api/auth/login" -H "Content-Type: application/json" -d '{"username":"registrar","password":"registrar123"}' | python3 -c "import sys,json;print(json.load(sys.stdin).get('access_token',''))")
[ -n "$REV_TOK" ] && [ -n "$DIR_TOK" ] && [ -n "$REG_TOK" ] && pass "三角色Token" || fail "Token" "获取失败"

header "1" "registrar (张流通) 可见 = 责任单(1,3,5,7) + 退回补正单(2) → 共5条"
REG=$(curl -s -X GET "$BASE/api/purchase-orders" -H "Authorization: Bearer $REG_TOK")
REG_NOS=$(echo "$REG" | python3 -c "import sys,json;print(','.join(sorted([o['order_no'] for o in json.load(sys.stdin)])))" 2>/dev/null)
REG_COUNT=$(echo "$REG" | python3 -c "import sys,json;print(len(json.load(sys.stdin)))" 2>/dev/null)
echo "  registrar 可见单据: $REG_NOS (共$REG_COUNT条)"
[ "$REG_COUNT" = "5" ] && pass "registrar可见5条" || fail "registrar可见数" "$REG_COUNT(期望5)"
[[ "$REG_NOS" == *"PO-20260614-001"* ]] && pass "registrar可见单据1(责任人=张流通)" || fail "registrar单据1" "不可见"
[[ "$REG_NOS" == *"PO-20260614-002"* ]] && pass "registrar可见单据2(退回补正)" || fail "registrar单据2" "不可见"
[[ "$REG_NOS" == *"PO-20260614-003"* ]] && pass "registrar可见单据3(责任人=张流通)" || fail "registrar单据3" "不可见"
[[ "$REG_NOS" == *"PO-20260614-005"* ]] && pass "registrar可见单据5(责任人=张流通)" || fail "registrar单据5" "不可见"
[[ "$REG_NOS" == *"PO-20260614-007"* ]] && pass "registrar可见单据7(责任人=张流通)" || fail "registrar单据7" "不可见"
[[ "$REG_NOS" != *"PO-20260614-004"* ]] && pass "registrar不可见单据4(责任人=李流通)" || fail "registrar单据4边界" "应该不可见"
[[ "$REG_NOS" != *"PO-20260614-006"* ]] && pass "registrar不可见单据6(责任人=李流通)" || fail "registrar单据6边界" "应该不可见"

header "2" "reviewer (王采编) 可见 = 待接单 + 当前处理人 + 流程中本人单"
REV=$(curl -s -X GET "$BASE/api/purchase-orders" -H "Authorization: Bearer $REV_TOK")
REV_NOS=$(echo "$REV" | python3 -c "import sys,json;print(','.join(sorted([o['order_no'] for o in json.load(sys.stdin)])))" 2>/dev/null)
REV_COUNT=$(echo "$REV" | python3 -c "import sys,json;print(len(json.load(sys.stdin)))" 2>/dev/null)
echo "  reviewer 可见单据: $REV_NOS (共$REV_COUNT条)"
[ "$REV_COUNT" = "3" ] && pass "reviewer可见3条" || fail "reviewer可见数" "$REV_COUNT(期望3)"
[[ "$REV_NOS" == *"PO-20260614-001"* ]] && pass "reviewer可见单据1(当前处理人=王采编)" || fail "reviewer单据1" "不可见"
[[ "$REV_NOS" == *"PO-20260614-003"* ]] && pass "reviewer可见单据3(待接单)" || fail "reviewer单据3" "不可见"
[[ "$REV_NOS" == *"PO-20260614-005"* ]] && pass "reviewer可见单据5(当前处理人=王采编)" || fail "reviewer单据5" "不可见"
[[ "$REV_NOS" != *"PO-20260614-002"* ]] && pass "reviewer不可见单据2(退回补正非采编范围)" || fail "reviewer单据2边界" "应该不可见"
[[ "$REV_NOS" != *"PO-20260614-004"* ]] && pass "reviewer不可见单据4(处理人=馆长)" || fail "reviewer单据4边界" "应该不可见"
[[ "$REV_NOS" != *"PO-20260614-006"* ]] && pass "reviewer不可见单据6(处理人=馆长)" || fail "reviewer单据6边界" "应该不可见"
[[ "$REV_NOS" != *"PO-20260614-007"* ]] && pass "reviewer不可见单据7(已归档非采编范围)" || fail "reviewer单据7边界" "应该不可见"

header "3" "director (刘馆长) 可见 = 验收通过 + 已上架 + 已归档 + 已拒绝"
DIR=$(curl -s -X GET "$BASE/api/purchase-orders" -H "Authorization: Bearer $DIR_TOK")
DIR_NOS=$(echo "$DIR" | python3 -c "import sys,json;print(','.join(sorted([o['order_no'] for o in json.load(sys.stdin)])))" 2>/dev/null)
DIR_COUNT=$(echo "$DIR" | python3 -c "import sys,json;print(len(json.load(sys.stdin)))" 2>/dev/null)
echo "  director 可见单据: $DIR_NOS (共$DIR_COUNT条)"
[ "$DIR_COUNT" = "3" ] && pass "director可见3条" || fail "director可见数" "$DIR_COUNT(期望3)"
[[ "$DIR_NOS" == *"PO-20260614-004"* ]] && pass "director可见单据4(验收通过)" || fail "director单据4" "不可见"
[[ "$DIR_NOS" == *"PO-20260614-006"* ]] && pass "director可见单据6(已上架)" || fail "director单据6" "不可见"
[[ "$DIR_NOS" == *"PO-20260614-007"* ]] && pass "director可见单据7(已归档)" || fail "director单据7" "不可见"
[[ "$DIR_NOS" != *"PO-20260614-001"* ]] && pass "director不可见单据1(流程前期非复核范围)" || fail "director单据1边界" "应该不可见"
[[ "$DIR_NOS" != *"PO-20260614-002"* ]] && pass "director不可见单据2(流程前期非复核范围)" || fail "director单据2边界" "应该不可见"
[[ "$DIR_NOS" != *"PO-20260614-003"* ]] && pass "director不可见单据3(流程前期非复核范围)" || fail "director单据3边界" "应该不可见"
[[ "$DIR_NOS" != *"PO-20260614-005"* ]] && pass "director不可见单据5(流程前期非复核范围)" || fail "director单据5边界" "应该不可见"

header "4" "详情越界：NOT_VISIBLE 403 + 不可见原因 + remedy"
# registrar 访问单据4(责任人=李流通) - 应该403 NOT_VISIBLE
RES=$(curl -s -w "\nHTTP:%{http_code}" -X GET "$BASE/api/purchase-orders/4" -H "Authorization: Bearer $REG_TOK")
HTTP_CODE=$(echo "$RES" | tail -1 | sed 's/HTTP://')
BODY=$(echo "$RES" | sed '$d')
echo "  registrar访问单据4: HTTP $HTTP_CODE"
[ "$HTTP_CODE" = "403" ] && pass "越界详情返回403" || fail "越界详情状态码" "$HTTP_CODE(期望403)"
CODE=$(echo "$BODY" | python3 -c "import sys,json;d=json.load(sys.stdin).get('detail',{});print(d.get('code',''))" 2>/dev/null)
[ "$CODE" = "NOT_VISIBLE" ] && pass "错误码=NOT_VISIBLE" || fail "错误码" "$CODE"
REMEDY=$(echo "$BODY" | python3 -c "import sys,json;d=json.load(sys.stdin).get('detail',{});print(d.get('remedy',''))" 2>/dev/null)
[ -n "$REMEDY" ] && pass "含remedy补救措施" || fail "remedy" "缺失"
DETAIL=$(echo "$BODY" | python3 -c "import sys,json;d=json.load(sys.stdin).get('detail',{});print(d.get('detail','')[:40])" 2>/dev/null)
[[ "$DETAIL" == *"责任人"* ]] && pass "不可见原因含责任人说明" || fail "不可见原因" "$DETAIL"

header "5" "列表中 available_actions 和 not_actionable_reason 已正确渲染"
echo "$REG" | python3 << 'PYEOF'
import sys, json
orders = json.load(sys.stdin)
print(f"  registrar 列表详情:")
for o in orders:
    acts = o.get("available_actions", [])
    reason = o.get("not_actionable_reason", "✓可办")
    print(f"    {o['order_no']}: status={o['status']} actions={acts[:2]} reason={reason[:30]}")
PYEOF

# 单据2 registrar应该可以 resubmit
PO2_REG_ACT=$(echo "$REG" | python3 -c "import sys,json;[print(','.join(o.get('available_actions',[]))) for o in json.load(sys.stdin) if o['order_no']=='PO-20260614-002']" 2>/dev/null)
echo "  registrar单据2 actions: $PO2_REG_ACT"
[[ "$PO2_REG_ACT" == *"resubmit"* ]] && pass "registrar单据2可resubmit" || fail "registrar单据2" "actions=$PO2_REG_ACT"

# 单据3 registrar应该没有操作（status=pending_accept，不是自己可办的）
PO3_REG_REASON=$(echo "$REG" | python3 -c "import sys,json;[print(o.get('not_actionable_reason','')[:30]) for o in json.load(sys.stdin) if o['order_no']=='PO-20260614-003']" 2>/dev/null)
echo "  registrar单据3不可办原因: $PO3_REG_REASON"
[ -n "$PO3_REG_REASON" ] && pass "registrar单据3有不可办原因" || fail "registrar单据3" "应该不可办"

echo
echo "============================================================"
TOTAL=$((PASS+FAIL))
echo "测试完成：共 $TOTAL 项，✅通过 $PASS 项，❌失败 $FAIL 项"
echo "============================================================"
[ "$FAIL" -eq "0" ] && echo "🎉 真实数据边界-角色可见性闭环验证全部通过！" || true
exit $FAIL
