#!/bin/bash
BASE="http://localhost:8105"
PASS=0
FAIL=0
pass() { echo "  ✅ PASS: $1"; PASS=$((PASS+1)); }
fail() { echo "  ❌ FAIL: $1 - $2"; FAIL=$((FAIL+1)); }
header() { echo; echo "[$1] $2"; }

echo "============================================================"
echo "验收通过→上架→归档 链路贯通测试"
echo "============================================================"

# 登录
header "0/5" "获取Token和单据ID"
REV_TOK=$(curl -s -X POST "$BASE/api/auth/login" -H "Content-Type: application/json" \
  -d '{"username":"reviewer","password":"reviewer123"}' | python3 -c "import sys,json;print(json.load(sys.stdin).get('access_token',''))")
DIR_TOK=$(curl -s -X POST "$BASE/api/auth/login" -H "Content-Type: application/json" \
  -d '{"username":"director","password":"director123"}' | python3 -c "import sys,json;print(json.load(sys.stdin).get('access_token',''))")
REG_TOK=$(curl -s -X POST "$BASE/api/auth/login" -H "Content-Type: application/json" \
  -d '{"username":"registrar","password":"registrar123"}' | python3 -c "import sys,json;print(json.load(sys.stdin).get('access_token',''))")

if [ -n "$REV_TOK" ] && [ -n "$DIR_TOK" ] && [ -n "$REG_TOK" ]; then pass "三个角色Token获取成功"; else fail "Token获取" "失败"; fi

ORDERS=$(curl -s -X GET "$BASE/api/purchase-orders" -H "Authorization: Bearer $DIR_TOK")
PO4=$(echo "$ORDERS" | python3 -c "
import sys,json
for o in json.load(sys.stdin):
    if o['order_no']=='PO-20260614-004':
        print(o['id'],o['version'],o['status'],o.get('current_handler_id','-'))")
PO4_ID=$(echo $PO4 | cut -d' ' -f1)
PO4_VER=$(echo $PO4 | cut -d' ' -f2)
PO4_ST=$(echo $PO4 | cut -d' ' -f3)
PO4_HANDLER=$(echo $PO4 | cut -d' ' -f4)
echo "  单据4: id=$PO4_ID ver=$PO4_VER status=$PO4_ST handler_id=$PO4_HANDLER"
if [ "$PO4_ST" = "inspection_passed" ]; then pass "单据4状态=inspection_passed"; else fail "单据4初始状态" "返回 $PO4_ST"; fi

header "1/5" "角色拦截：reviewer 尝试上架单据4（但当前处理人是馆长）"
RES=$(curl -s -w "\nHTTP:%{http_code}" -X POST "$BASE/api/purchase-orders/$PO4_ID/action" \
  -H "Authorization: Bearer $REV_TOK" -H "Content-Type: application/json" \
  -d "{\"action\":\"confirm_shelved\",\"version\":$PO4_VER}")
HTTP_CODE=$(echo "$RES" | tail -1 | sed 's/HTTP://')
BODY=$(echo "$RES" | sed '$d')
if [ "$HTTP_CODE" = "403" ]; then pass "reviewer 上架被拦截（403）- 当前处理人不匹配"; else fail "reviewer 越权上架" "返回 $HTTP_CODE"; fi
CODE=$(echo "$BODY" | python3 -c "import sys,json;d=json.load(sys.stdin).get('detail',{});print(d.get('code',''))" 2>/dev/null)
if [ "$CODE" = "PERMISSION_DENIED" ]; then pass "错误码=PERMISSION_DENIED"; else fail "错误码" "返回 $CODE"; fi

header "2/5" "角色拦截：registrar 尝试归档单据4"
RES=$(curl -s -w "\nHTTP:%{http_code}" -X POST "$BASE/api/purchase-orders/$PO4_ID/action" \
  -H "Authorization: Bearer $REG_TOK" -H "Content-Type: application/json" \
  -d "{\"action\":\"archive\",\"version\":$PO4_VER}")
HTTP_CODE=$(echo "$RES" | tail -1 | sed 's/HTTP://')
BODY=$(echo "$RES" | sed '$d')
if [ "$HTTP_CODE" = "403" ]; then pass "registrar 归档被拦截（403）- 角色不匹配"; else fail "registrar 越权归档" "返回 $HTTP_CODE"; fi

header "3/5" "馆长上架确认（confirm_shelved）- 从INSPECTION_PASSED→SHELVED"
PO4_DET=$(curl -s -X GET "$BASE/api/purchase-orders/$PO4_ID" -H "Authorization: Bearer $DIR_TOK")
ATT_COUNT_SHELF=$(echo "$PO4_DET" | python3 -c "
import sys,json
d=json.load(sys.stdin)
shelf=len([a for a in d.get('attachments',[]) if a.get('evidence_type')=='shelf'])
print(shelf)")
if [ "$ATT_COUNT_SHELF" -ge "1" ]; then pass "单据4存在 shelf 类型附件"; else fail "附件证据" "缺少 shelf 类型附件，共$shelf 个"; fi

RES=$(curl -s -w "\nHTTP:%{http_code}" -X POST "$BASE/api/purchase-orders/$PO4_ID/action" \
  -H "Authorization: Bearer $DIR_TOK" -H "Content-Type: application/json" \
  -d "{\"action\":\"confirm_shelved\",\"version\":$PO4_VER,\"notes\":\"馆长确认上架，图书已转入流通书库\",\"audit_note\":\"馆藏编号已分配：G2026-0614-001~020\"}")
HTTP_CODE=$(echo "$RES" | tail -1 | sed 's/HTTP://')
BODY=$(echo "$RES" | sed '$d')
echo "  响应HTTP: $HTTP_CODE"
if [ "$HTTP_CODE" = "200" ]; then pass "馆长上架确认成功 (200)"; else fail "馆长上架" "返回 $HTTP_CODE, BODY=$BODY"; fi

NEW_STATUS=$(echo "$BODY" | python3 -c "import sys,json;print(json.load(sys.stdin).get('status',''))" 2>/dev/null)
NEW_VER=$(echo "$BODY" | python3 -c "import sys,json;print(json.load(sys.stdin).get('version',-1))" 2>/dev/null)
NEW_HANDLER=$(echo "$BODY" | python3 -c "import sys,json;print(json.load(sys.stdin).get('current_handler_id','-'))" 2>/dev/null)
VER_BEFORE=$(echo "$BODY" | python3 -c "import sys,json;print(json.load(sys.stdin).get('version_before',-1))" 2>/dev/null)
VER_AFTER=$(echo "$BODY" | python3 -c "import sys,json;print(json.load(sys.stdin).get('version_after',-1))" 2>/dev/null)
echo "  上架后: status=$NEW_STATUS ver=$NEW_VER handler=$NEW_HANDLER ($VER_BEFORE→$VER_AFTER)"
if [ "$NEW_STATUS" = "shelved" ]; then pass "上架后状态=shelved"; else fail "上架状态" "返回 $NEW_STATUS"; fi
if [ "$NEW_VER" = "$((PO4_VER+1))" ]; then pass "版本递增 v$PO4_VER→v$NEW_VER"; else fail "版本号" "返回 $NEW_VER"; fi

header "4/5" "馆长复核归档（archive）- 从SHELVED→ARCHIVED"
ATT_COUNT_ARCH=$(curl -s -X GET "$BASE/api/purchase-orders/$PO4_ID" -H "Authorization: Bearer $DIR_TOK" | python3 -c "
import sys,json
d=json.load(sys.stdin)
a=len([x for x in d.get('attachments',[]) if x.get('evidence_type')=='archive'])
print(a)")
if [ "$ATT_COUNT_ARCH" -ge "1" ]; then pass "单据4存在 archive 类型附件"; else fail "归档附件" "缺少 archive 类型附件，共$ATT_COUNT_ARCH 个"; fi

RES=$(curl -s -w "\nHTTP:%{http_code}" -X POST "$BASE/api/purchase-orders/$PO4_ID/action" \
  -H "Authorization: Bearer $DIR_TOK" -H "Content-Type: application/json" \
  -d "{\"action\":\"archive\",\"version\":$NEW_VER,\"notes\":\"流程完整，同意归档，所有材料齐全\",\"audit_note\":\"月底集中归档，纳入2026年6月馆藏统计\"}")
HTTP_CODE=$(echo "$RES" | tail -1 | sed 's/HTTP://')
BODY=$(echo "$RES" | sed '$d')
echo "  响应HTTP: $HTTP_CODE"
if [ "$HTTP_CODE" = "200" ]; then pass "馆长归档成功 (200)"; else fail "馆长归档" "返回 $HTTP_CODE, BODY=$BODY"; fi

FINAL_STATUS=$(echo "$BODY" | python3 -c "import sys,json;print(json.load(sys.stdin).get('status',''))" 2>/dev/null)
FINAL_VER=$(echo "$BODY" | python3 -c "import sys,json;print(json.load(sys.stdin).get('version',-1))" 2>/dev/null)
FINAL_HANDLER=$(echo "$BODY" | python3 -c "import sys,json;print(json.load(sys.stdin).get('current_handler_name','-'))" 2>/dev/null)
echo "  归档后: status=$FINAL_STATUS ver=$FINAL_VER handler=$FINAL_HANDLER"
if [ "$FINAL_STATUS" = "archived" ]; then pass "归档后状态=archived"; else fail "归档状态" "返回 $FINAL_STATUS"; fi
if [ "$FINAL_VER" = "$((NEW_VER+1))" ]; then pass "版本递增 v$NEW_VER→v$FINAL_VER"; else fail "版本号" "返回 $FINAL_VER"; fi
if [ "$FINAL_HANDLER" = "None" ] || [ -z "$FINAL_HANDLER" ]; then pass "归档后当前处理人=null（终态）"; else fail "处理人终态" "返回 $FINAL_HANDLER"; fi

header "5/5" "详情回显检查：处理记录+审计备注+附件链路"
DET=$(curl -s -X GET "$BASE/api/purchase-orders/$PO4_ID" -H "Authorization: Bearer $DIR_TOK")
HR_COUNT=$(echo "$DET" | python3 -c "import sys,json;print(len(json.load(sys.stdin).get('handling_records',[])))" 2>/dev/null)
AN_COUNT=$(echo "$DET" | python3 -c "import sys,json;print(len(json.load(sys.stdin).get('audit_notes',[])))" 2>/dev/null)
ATT_ALL=$(echo "$DET" | python3 -c "
import sys,json
d=json.load(sys.stdin)
ats=d.get('attachments',[])
ins=len([a for a in ats if a.get('evidence_type')=='inspection'])
shf=len([a for a in ats if a.get('evidence_type')=='shelf'])
arc=len([a for a in ats if a.get('evidence_type')=='archive'])
print(f'total={len(ats)} ins={ins} shf={shf} arc={arc}')")
echo "  处理记录=$HR_COUNT 审计备注=$AN_COUNT 附件($ATT_ALL)"
if [ "$HR_COUNT" -ge "10" ]; then pass "处理记录≥10条（含刚才上架+归档）"; else fail "处理记录数" "仅$HR_COUNT条"; fi
if [ "$AN_COUNT" -ge "4" ]; then pass "审计备注≥4条（含刚写2条+种子2条）"; else fail "审计备注数" "仅$AN_COUNT条"; fi

LATEST_HR=$(echo "$DET" | python3 -c "
import sys,json
d=json.load(sys.stdin)
hr=d.get('handling_records',[])
if len(hr)>=2:
    r=hr[-1]
    print(r.get('result','-'), '|', r.get('action','-'), '|v'+str(r.get('version_before','?'))+'→v'+str(r.get('version_after','?')))")
echo "  最新处理记录: $LATEST_HR"

SECOND_LATEST=$(echo "$DET" | python3 -c "
import sys,json
d=json.load(sys.stdin)
hr=d.get('handling_records',[])
if len(hr)>=2:
    r=hr[-2]
    print(r.get('result','-'), '|', r.get('action','-'), '|v'+str(r.get('version_before','?'))+'→v'+str(r.get('version_after','?')))")
echo "  上一条记录: $SECOND_LATEST"

echo
echo "============================================================"
TOTAL=$((PASS+FAIL))
echo "测试完成：共 $TOTAL 项，✅通过 $PASS 项，❌失败 $FAIL 项"
echo "============================================================"
if [ "$FAIL" -eq "0" ]; then
  echo "🎉 全链路贯通！馆长 验收通过→上架确认→归档 正常完成"
  exit 0
else
  exit 1
fi
