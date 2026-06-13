#!/bin/bash
BASE="http://localhost:8105"
PASS=0; FAIL=0
pass() { echo "  ✅ PASS: $1"; PASS=$((PASS+1)); }
fail() { echo "  ❌ FAIL: $1 - $2"; FAIL=$((FAIL+1)); }
header() { echo; echo "[$1] $2"; }

echo "============================================================"
echo "角色可见性和批量办理闭环验证"
echo "============================================================"

header "0" "获取Token"
REV_TOK=$(curl -s -X POST "$BASE/api/auth/login" -H "Content-Type: application/json" -d '{"username":"reviewer","password":"reviewer123"}' | python3 -c "import sys,json;print(json.load(sys.stdin).get('access_token',''))")
DIR_TOK=$(curl -s -X POST "$BASE/api/auth/login" -H "Content-Type: application/json" -d '{"username":"director","password":"director123"}' | python3 -c "import sys,json;print(json.load(sys.stdin).get('access_token',''))")
REG_TOK=$(curl -s -X POST "$BASE/api/auth/login" -H "Content-Type: application/json" -d '{"username":"registrar","password":"registrar123"}' | python3 -c "import sys,json;print(json.load(sys.stdin).get('access_token',''))")
[ -n "$REV_TOK" ] && [ -n "$DIR_TOK" ] && [ -n "$REG_TOK" ] && pass "三角色Token获取" || fail "Token" "获取失败"

header "1" "reviewer 可见性和 available_actions"
REV_ORDERS=$(curl -s -X GET "$BASE/api/purchase-orders" -H "Authorization: Bearer $REV_TOK")
REV_TOTAL=$(echo "$REV_ORDERS" | python3 -c "import sys,json;print(len(json.load(sys.stdin)))")
[ "$REV_TOTAL" = "7" ] && pass "reviewer 看到全部7条" || fail "reviewer列表" "返回 $REV_TOTAL 条"

echo "$REV_ORDERS" | python3 << 'PYEOF'
import sys, json
orders = json.load(sys.stdin)
for o in orders:
    no = o["order_no"]
    actions = o.get("available_actions", [])
    reason = o.get("not_actionable_reason", "")
    print(f"  {no}: actions={actions[:3]}{'...' if len(actions)>3 else ''} reason={'✓可办' if actions else reason[:30]+'...'}")
PYEOF

# 检查具体单据的 available_actions
PO1_ACT=$(echo "$REV_ORDERS" | python3 -c "import sys,json;[print(','.join(o.get('available_actions',[]))) for o in json.load(sys.stdin) if o['order_no']=='PO-20260614-001']" 2>/dev/null)
echo "  单据1(reviewer) actions: $PO1_ACT"
[[ "$PO1_ACT" == *"pass_inspection"* ]] && pass "reviewer可办单据1(验收通过)" || fail "reviewer单据1" "actions=$PO1_ACT"

PO5_ACT=$(echo "$REV_ORDERS" | python3 -c "import sys,json;[print(','.join(o.get('available_actions',[]))) for o in json.load(sys.stdin) if o['order_no']=='PO-20260614-005']" 2>/dev/null)
echo "  单据5(reviewer) actions: $PO5_ACT"
[[ "$PO5_ACT" == *"start_purchasing"* ]] && pass "reviewer可办单据5(开始采购)" || fail "reviewer单据5" "actions=$PO5_ACT"

PO4_ACT=$(echo "$REV_ORDERS" | python3 -c "import sys,json;[print(','.join(o.get('available_actions',[]))) for o in json.load(sys.stdin) if o['order_no']=='PO-20260614-004']" 2>/dev/null)
echo "  单据4(reviewer) actions: $PO4_ACT"
[ -z "$PO4_ACT" ] && pass "reviewer不可办单据4(处理人是馆长)" || fail "reviewer单据4" "不应该有actions: $PO4_ACT"

PO7_REASON=$(echo "$REV_ORDERS" | python3 -c "import sys,json;[print(o.get('not_actionable_reason','')) for o in json.load(sys.stdin) if o['order_no']=='PO-20260614-007']" 2>/dev/null)
echo "  单据7(reviewer) reason: $PO7_REASON"
[[ "$PO7_REASON" == *"流程结束"* ]] && pass "单据7(已归档)不可办=流程结束" || fail "单据7不可办原因" "$PO7_REASON"

header "2" "director 可见性和 available_actions"
DIR_ORDERS=$(curl -s -X GET "$BASE/api/purchase-orders" -H "Authorization: Bearer $DIR_TOK")
PO4_DIR=$(echo "$DIR_ORDERS" | python3 -c "import sys,json;[print(','.join(o.get('available_actions',[]))) for o in json.load(sys.stdin) if o['order_no']=='PO-20260614-004']" 2>/dev/null)
echo "  单据4(director) actions: $PO4_DIR"
[[ "$PO4_DIR" == *"confirm_shelved"* ]] && pass "director可办单据4(上架确认)" || fail "director单据4" "actions=$PO4_DIR"

PO6_DIR=$(echo "$DIR_ORDERS" | python3 -c "import sys,json;[print(','.join(o.get('available_actions',[]))) for o in json.load(sys.stdin) if o['order_no']=='PO-20260614-006']" 2>/dev/null)
echo "  单据6(director) actions: $PO6_DIR"
[[ "$PO6_DIR" == *"archive"* ]] && pass "director可办单据6(归档)" || fail "director单据6" "actions=$PO6_DIR"

PO1_DIR=$(echo "$DIR_ORDERS" | python3 -c "import sys,json;[print(','.join(o.get('available_actions',[]))) for o in json.load(sys.stdin) if o['order_no']=='PO-20260614-001']" 2>/dev/null)
echo "  单据1(director) actions: $PO1_DIR"
[ -z "$PO1_DIR" ] && pass "director不可办单据1(处理人≠馆长)" || fail "director单据1" "不应该有actions: $PO1_DIR"

header "3" "registrar 可见性和 available_actions"
REG_ORDERS=$(curl -s -X GET "$BASE/api/purchase-orders" -H "Authorization: Bearer $REG_TOK")
PO2_REG=$(echo "$REG_ORDERS" | python3 -c "import sys,json;[print(','.join(o.get('available_actions',[]))) for o in json.load(sys.stdin) if o['order_no']=='PO-20260614-002']" 2>/dev/null)
echo "  单据2(registrar) actions: $PO2_REG"
[[ "$PO2_REG" == *"resubmit"* ]] && pass "registrar可办单据2(重新提交)" || fail "registrar单据2" "actions=$PO2_REG"

PO1_REG=$(echo "$REG_ORDERS" | python3 -c "import sys,json;[print(o.get('not_actionable_reason','')[:40]) for o in json.load(sys.stdin) if o['order_no']=='PO-20260614-001']" 2>/dev/null)
echo "  单据1(registrar) reason: $PO1_REG"
[[ "$PO1_REG" == *"当前处理人"* ]] && pass "registrar不可办单据1=当前处理人不匹配" || fail "registrar单据1" "reason=$PO1_REG"

header "4" "详情接口返回 available_actions 和 not_actionable_reason"
PO7_DET=$(curl -s -X GET "$BASE/api/purchase-orders/7" -H "Authorization: Bearer $REV_TOK")
PO7_DET_ACT=$(echo "$PO7_DET" | python3 -c "import sys,json;print(json.load(sys.stdin).get('available_actions',[]))" 2>/dev/null)
PO7_DET_REASON=$(echo "$PO7_DET" | python3 -c "import sys,json;print(json.load(sys.stdin).get('not_actionable_reason',''))" 2>/dev/null)
echo "  单据7详情 actions=$PO7_DET_ACT reason=$PO7_DET_REASON"
[ "$PO7_DET_ACT" = "[]" ] && pass "详情接口 单据7 actions为空" || fail "详情actions" "$PO7_DET_ACT"
[[ "$PO7_DET_REASON" == *"流程结束"* ]] && pass "详情接口 单据7不可办原因=流程结束" || fail "详情reason" "$PO7_DET_REASON"

header "5" "批量接口逐条校验 available_actions 逻辑"
# reviewer 批量选择单据4+6，但 reviewer 不能处理这两个，应该逐条失败
RES=$(curl -s -X POST "$BASE/api/purchase-orders/batch-action" \
  -H "Authorization: Bearer $REV_TOK" -H "Content-Type: application/json" \
  -d '{"action":"confirm_shelved","order_ids":[4,6],"version_map":{"4":8,"6":8}}')
R4_CODE=$(echo "$RES" | python3 -c "import sys,json;print(json.load(sys.stdin)['results'][0].get('code',''))" 2>/dev/null)
R6_CODE=$(echo "$RES" | python3 -c "import sys,json;print(json.load(sys.stdin)['results'][1].get('code',''))" 2>/dev/null)
echo "  批量上架 reviewer→单据4: $R4_CODE, 单据6: $R6_CODE"
[ "$R4_CODE" = "PERMISSION_DENIED" ] && pass "单据4: reviewer无权上架(PERMISSION_DENIED)" || fail "单据4批量" "code=$R4_CODE"
[ "$R6_CODE" = "PERMISSION_DENIED" ] && pass "单据6: reviewer无权上架(PERMISSION_DENIED)" || fail "单据6批量" "code=$R6_CODE"

# director 批量归档单据4+6（单据4状态不对，单据6可以）
RES=$(curl -s -X POST "$BASE/api/purchase-orders/batch-action" \
  -H "Authorization: Bearer $DIR_TOK" -H "Content-Type: application/json" \
  -d '{"action":"archive","order_ids":[4,6],"version_map":{"4":8,"6":8}}')
R4_CODE=$(echo "$RES" | python3 -c "import sys,json;print(json.load(sys.stdin)['results'][0].get('code',''))" 2>/dev/null)
R4_MSG=$(echo "$RES" | python3 -c "import sys,json;print(json.load(sys.stdin)['results'][0].get('message','')[:50])" 2>/dev/null)
R6_SUCC=$(echo "$RES" | python3 -c "import sys,json;print(json.load(sys.stdin)['results'][1].get('success',''))" 2>/dev/null)
echo "  批量归档 director→单据4: $R4_CODE ($R4_MSG), 单据6: success=$R6_SUCC"
[ "$R4_CODE" = "PERMISSION_DENIED" ] && pass "单据4: inspection_passed不能直接归档" || fail "单据4批量归档" "code=$R4_CODE"
[ "$R6_SUCC" = "True" ] && pass "单据6: director归档成功" || fail "单据6归档" "success=$R6_SUCC"

header "6" "not_actionable_reason 覆盖三种场景"
REV_ORDERS2=$(curl -s -X GET "$BASE/api/purchase-orders" -H "Authorization: Bearer $REV_TOK")
REASONS=$(echo "$REV_ORDERS2" | python3 << 'PYEOF'
import sys, json
orders = json.load(sys.stdin)
for o in orders:
    if not o.get("available_actions"):
        print(f"  {o['order_no']}: {o.get('not_actionable_reason','N/A')[:60]}")
PYEOF)
echo "$REASONS"
echo "$REASONS" | grep -q "流程结束" && pass "终态不可办原因已覆盖" || fail "终态原因" "未找到'流程结束'"
echo "$REASONS" | grep -q "当前处理人" && pass "处理人不匹配原因已覆盖" || fail "处理人原因" "未找到'当前处理人'"

echo
echo "============================================================"
TOTAL=$((PASS+FAIL))
echo "测试完成：共 $TOTAL 项，✅通过 $PASS 项，❌失败 $FAIL 项"
echo "============================================================"
[ "$FAIL" -eq "0" ] && echo "🎉 角色可见性和批量办理闭环验证全部通过！" || true
exit $FAIL
