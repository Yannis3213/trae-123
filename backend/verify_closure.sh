#!/bin/bash
BASE="http://localhost:8105"
PASS=0
FAIL=0

pass() { echo "  ✅ PASS: $1"; PASS=$((PASS+1)); }
fail() { echo "  ❌ FAIL: $1 - $2"; FAIL=$((FAIL+1)); }
header() { echo; echo "[$1] $2"; }

echo "============================================================"
echo "图书采购单闭环测试（curl）"
echo "============================================================"

# 1. 登录
header "1/7" "登录三个角色"
REG_TOK=$(curl -s -X POST "$BASE/api/auth/login" -H "Content-Type: application/json" \
  -d '{"username":"registrar","password":"registrar123"}' | python3 -c "import sys,json;print(json.load(sys.stdin).get('access_token',''))")
if [ -n "$REG_TOK" ]; then pass "registrar 登录成功"; else fail "registrar 登录" "token为空"; fi

REV_TOK=$(curl -s -X POST "$BASE/api/auth/login" -H "Content-Type: application/json" \
  -d '{"username":"reviewer","password":"reviewer123"}' | python3 -c "import sys,json;print(json.load(sys.stdin).get('access_token',''))")
if [ -n "$REV_TOK" ]; then pass "reviewer 登录成功"; else fail "reviewer 登录" "token为空"; fi

DIR_TOK=$(curl -s -X POST "$BASE/api/auth/login" -H "Content-Type: application/json" \
  -d '{"username":"director","password":"director123"}' | python3 -c "import sys,json;print(json.load(sys.stdin).get('access_token',''))")
if [ -n "$DIR_TOK" ]; then pass "director 登录成功"; else fail "director 登录" "token为空"; fi

# 2. 列表和统计
header "2/7" "列表与统计"
ORDERS=$(curl -s -X GET "$BASE/api/purchase-orders" -H "Authorization: Bearer $REV_TOK")
ORDER_COUNT=$(echo "$ORDERS" | python3 -c "import sys,json;print(len(json.load(sys.stdin)))")
if [ "$ORDER_COUNT" = "4" ]; then pass "列表返回 4 条单据"; else fail "列表数量" "返回 $ORDER_COUNT 条（期望 4）"; fi

PO1=$(echo "$ORDERS" | python3 -c "
import sys,json
for o in json.load(sys.stdin):
    if o['order_no']=='PO-20260614-001':
        print(o['id'],o['version'],o['status'])")
PO1_ID=$(echo $PO1 | cut -d' ' -f1); PO1_VER=$(echo $PO1 | cut -d' ' -f2); PO1_ST=$(echo $PO1 | cut -d' ' -f3)

PO2=$(echo "$ORDERS" | python3 -c "
import sys,json
for o in json.load(sys.stdin):
    if o['order_no']=='PO-20260614-002':
        print(o['id'],o['version'],o.get('exception_tag','NONE'))")
PO2_ID=$(echo $PO2 | cut -d' ' -f1); PO2_VER=$(echo $PO2 | cut -d' ' -f2)

PO3=$(echo "$ORDERS" | python3 -c "
import sys,json
for o in json.load(sys.stdin):
    if o['order_no']=='PO-20260614-003':
        print(o['id'],o['version'],o.get('overdue_status','NONE'))")
PO3_ID=$(echo $PO3 | cut -d' ' -f1); PO3_VER=$(echo $PO3 | cut -d' ' -f2); PO3_OD=$(echo $PO3 | cut -d' ' -f3)
if [ "$PO3_OD" = "overdue" ]; then pass "单据3 逾期状态正确（overdue）"; else fail "单据3逾期" "返回 $PO3_OD"; fi

PO4=$(echo "$ORDERS" | python3 -c "
import sys,json
for o in json.load(sys.stdin):
    if o['order_no']=='PO-20260614-004':
        print(o['id'],o['version'],o['status'])")
PO4_ID=$(echo $PO4 | cut -d' ' -f1); PO4_VER=$(echo $PO4 | cut -d' ' -f2)

STATS=$(curl -s -X GET "$BASE/api/statistics" -H "Authorization: Bearer $DIR_TOK")
STATS_OVERDUE=$(echo "$STATS" | python3 -c "import sys,json;print(json.load(sys.stdin).get('overdue',-1))")
if [ "$STATS_OVERDUE" -ge "1" ]; then pass "统计接口: 逾期=$STATS_OVERDUE"; else fail "统计逾期" "返回 $STATS_OVERDUE"; fi

# 3. 证据校验
header "3/7" "证据校验（从附件表读取，忽略前端 has_evidence）"
RES=$(curl -s -w "\nHTTP:%{http_code}" -X POST "$BASE/api/purchase-orders/$PO1_ID/action" \
  -H "Authorization: Bearer $REV_TOK" -H "Content-Type: application/json" \
  -d "{\"action\":\"pass_inspection\",\"version\":$PO1_VER,\"notes\":\"test\",\"has_evidence\":true}")
HTTP_CODE=$(echo "$RES" | tail -1 | sed 's/HTTP://')
BODY=$(echo "$RES" | sed '$d')
if [ "$HTTP_CODE" = "400" ]; then pass "无验收凭证返回 400"; else fail "证据拦截状态码" "返回 $HTTP_CODE（期望 400）"; fi
CODE=$(echo "$BODY" | python3 -c "import sys,json;d=json.load(sys.stdin).get('detail',{});print(d.get('code',''))" 2>/dev/null)
if [ "$CODE" = "MISSING_EVIDENCE" ]; then pass "错误码=MISSING_EVIDENCE"; else fail "错误码" "返回 $CODE"; fi
REMEDY=$(echo "$BODY" | python3 -c "import sys,json;d=json.load(sys.stdin).get('detail',{});print(d.get('remedy',''))" 2>/dev/null)
if [ -n "$REMEDY" ]; then pass "含 remedy 补救措施说明"; else fail "remedy 字段" "为空"; fi

# 4. 越权/角色/状态校验收口
header "4/7" "校验收口：角色→当前处理人→状态"
RES=$(curl -s -w "\nHTTP:%{http_code}" -X POST "$BASE/api/purchase-orders/$PO4_ID/action" \
  -H "Authorization: Bearer $REV_TOK" -H "Content-Type: application/json" \
  -d "{\"action\":\"archive\",\"version\":$PO4_VER}")
HTTP_CODE=$(echo "$RES" | tail -1 | sed 's/HTTP://')
if [ "$HTTP_CODE" = "403" ]; then pass "采编馆员归档被拦截（403）"; else fail "采编越权归档" "返回 $HTTP_CODE"; fi

RES=$(curl -s -w "\nHTTP:%{http_code}" -X POST "$BASE/api/purchase-orders/$PO1_ID/action" \
  -H "Authorization: Bearer $REG_TOK" -H "Content-Type: application/json" \
  -d "{\"action\":\"accept\",\"version\":$PO1_VER}")
HTTP_CODE=$(echo "$RES" | tail -1 | sed 's/HTTP://')
if [ "$HTTP_CODE" = "403" ]; then pass "流通馆员接采编单被拦截（403）"; else fail "流通越权接单" "返回 $HTTP_CODE"; fi

RES=$(curl -s -w "\nHTTP:%{http_code}" -X POST "$BASE/api/purchase-orders/$PO1_ID/action" \
  -H "Authorization: Bearer $REV_TOK" -H "Content-Type: application/json" \
  -d "{\"action\":\"archive\",\"version\":$PO1_VER}")
HTTP_CODE=$(echo "$RES" | tail -1 | sed 's/HTTP://')
if [ "$HTTP_CODE" = "403" ]; then pass "状态不对（已到馆→归档）被拦截（403）"; else fail "状态顺序拦截" "返回 $HTTP_CODE"; fi

# 5. 版本冲突
header "5/7" "版本冲突（乐观锁）"
RES=$(curl -s -w "\nHTTP:%{http_code}" -X POST "$BASE/api/purchase-orders/$PO2_ID/action" \
  -H "Authorization: Bearer $REG_TOK" -H "Content-Type: application/json" \
  -d "{\"action\":\"resubmit\",\"version\":0}")
HTTP_CODE=$(echo "$RES" | tail -1 | sed 's/HTTP://')
BODY=$(echo "$RES" | sed '$d')
if [ "$HTTP_CODE" = "409" ]; then pass "旧版本提交返回 409"; else fail "版本冲突状态码" "返回 $HTTP_CODE"; fi
CUR_VER=$(echo "$BODY" | python3 -c "import sys,json;d=json.load(sys.stdin).get('detail',{});print(d.get('current_version',-1))" 2>/dev/null)
if [ "$CUR_VER" = "$PO2_VER" ]; then pass "返回当前版本号 current_version"; else fail "current_version" "返回 $CUR_VER（期望 $PO2_VER）"; fi

# 6. 批量逾期拦截
header "6/7" "批量逾期拦截+逐条返回 code/message/remedy"
RES=$(curl -s -X POST "$BASE/api/purchase-orders/batch-action" \
  -H "Authorization: Bearer $REV_TOK" -H "Content-Type: application/json" \
  -d "{\"action\":\"accept\",\"order_ids\":[$PO3_ID],\"version_map\":{\"$PO3_ID\":$PO3_VER}}")
FIRST_CODE=$(echo "$RES" | python3 -c "import sys,json;d=json.load(sys.stdin);print(d['results'][0].get('code',''))" 2>/dev/null)
FIRST_MSG=$(echo "$RES" | python3 -c "import sys,json;d=json.load(sys.stdin);print(d['results'][0].get('message',''))" 2>/dev/null)
FIRST_REM=$(echo "$RES" | python3 -c "import sys,json;d=json.load(sys.stdin);print(d['results'][0].get('remedy',''))" 2>/dev/null)
HAS_STATUS=$(echo "$RES" | python3 -c "
import sys,json
d=json.load(sys.stdin)
r=d['results'][0]
ok=all(k in r for k in ['status_name','status','version'])
print('yes' if ok else 'no')" 2>/dev/null)
if [ "$FIRST_CODE" = "OVERDUE_BLOCKED" ]; then pass "批量逾期拦截 code=OVERDUE_BLOCKED"; else fail "批量 code" "返回 $FIRST_CODE"; fi
if [ -n "$FIRST_MSG" ]; then pass "批量 message 说明"; else fail "批量 message" "为空"; fi
if [ -n "$FIRST_REM" ]; then pass "批量 remedy 补救措施"; else fail "批量 remedy" "为空"; fi
if [ "$HAS_STATUS" = "yes" ]; then pass "批量回显 status_name/status/version"; else fail "批量 status 回显" "缺失"; fi

# 7. 详情回显
header "7/7" "详情回显处理记录/异常/审计/附件"
DET=$(curl -s -X GET "$BASE/api/purchase-orders/$PO2_ID" -H "Authorization: Bearer $REG_TOK")
HAS_HR=$(echo "$DET" | python3 -c "import sys,json;d=json.load(sys.stdin);print(len(d.get('handling_records',[]))>0)" 2>/dev/null)
HAS_AN=$(echo "$DET" | python3 -c "import sys,json;d=json.load(sys.stdin);print('audit_notes' in d)" 2>/dev/null)
HAS_ER=$(echo "$DET" | python3 -c "import sys,json;d=json.load(sys.stdin);print('exception_records' in d)" 2>/dev/null)
HAS_AT=$(echo "$DET" | python3 -c "import sys,json;d=json.load(sys.stdin);print('attachments' in d)" 2>/dev/null)
HAS_RR=$(echo "$DET" | python3 -c "import sys,json;d=json.load(sys.stdin);print(bool(d.get('return_reason',False)))" 2>/dev/null)
HAS_ET=$(echo "$DET" | python3 -c "import sys,json;d=json.load(sys.stdin);print(bool(d.get('exception_tag',False)))" 2>/dev/null)
HR_RESULT=$(echo "$DET" | python3 -c "
import sys,json
d=json.load(sys.stdin)
hr=d.get('handling_records',[])
ok=('result' in hr[-1]) if len(hr)>0 else False
print('yes' if ok else 'no')" 2>/dev/null)
if [ "$HAS_HR" = "True" ]; then pass "handling_records 处理记录"; else fail "handling_records"; fi
if [ "$HAS_AN" = "True" ]; then pass "audit_notes 审计备注字段"; else fail "audit_notes"; fi
if [ "$HAS_ER" = "True" ]; then pass "exception_records 异常记录字段"; else fail "exception_records"; fi
if [ "$HAS_AT" = "True" ]; then pass "attachments 附件字段"; else fail "attachments"; fi
if [ "$HAS_RR" = "True" ]; then pass "退回原因 return_reason 回显"; else fail "return_reason"; fi
if [ "$HAS_ET" = "True" ]; then pass "异常标签 exception_tag 回显"; else fail "exception_tag"; fi
if [ "$HR_RESULT" = "yes" ]; then pass "处理记录含 result 字段"; else fail "handling_records.result"; fi

# 总结
echo
echo "============================================================"
TOTAL=$((PASS+FAIL))
echo "测试完成：共 $TOTAL 项，✅通过 $PASS 项，❌失败 $FAIL 项"
echo "============================================================"

if [ "$FAIL" -eq "0" ]; then
  echo "🎉 全部通过！闭环功能验证完成。"
  exit 0
else
  exit 1
fi
