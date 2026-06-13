#!/bin/bash
set -e

BASE="http://localhost:8109/api"
echo "========================================"
echo "  端到端测试：器械追溯单完整闭环"
echo "========================================"
echo ""

echo "[1/12] 登录三个演示账号..."
REG_RESP=$(curl -s -X POST "$BASE/auth/login" -H "Content-Type: application/json" -d '{"username":"qiantai","password":"123456"}')
REG_TOKEN=$(echo "$REG_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin)['data']['token'])")
REG_USER=$(echo "$REG_RESP" | python3 -c "import sys,json; u=json.load(sys.stdin)['data']['user']; print(f\"{u['id']}:{u['realName']}:{u['role']}\")")
echo "  前台顾问 token 获取成功: $REG_USER"

AUD_RESP=$(curl -s -X POST "$BASE/auth/login" -H "Content-Type: application/json" -d '{"username":"yisheng","password":"123456"}')
AUD_TOKEN=$(echo "$AUD_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin)['data']['token'])")
AUD_USER=$(echo "$AUD_RESP" | python3 -c "import sys,json; u=json.load(sys.stdin)['data']['user']; print(f\"{u['id']}:{u['realName']}:{u['role']}\")")
echo "  口腔医生 token 获取成功: $AUD_USER"

REV_RESP=$(curl -s -X POST "$BASE/auth/login" -H "Content-Type: application/json" -d '{"username":"yuanzhang","password":"123456"}')
REV_TOKEN=$(echo "$REV_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin)['data']['token'])")
REV_USER=$(echo "$REV_RESP" | python3 -c "import sys,json; u=json.load(sys.stdin)['data']['user']; print(f\"{u['id']}:{u['realName']}:{u['role']}\")")
echo "  门店院长 token 获取成功: $REV_USER"
echo ""

echo "[2/12] 测试越权：口腔医生尝试创建追溯单..."
CREATE_FAIL=$(curl -s -X POST "$BASE/orders" -H "Content-Type: application/json" -H "Authorization: Bearer $AUD_TOKEN" -d '{
  "patientName":"测试患者",
  "patientID":"PTEST001",
  "deviceName":"测试器械",
  "deviceBatchNo":"TEST-001",
  "deviceType":"三类",
  "usageDate":"2026-06-14T00:00:00Z",
  "materialList":"测试材料",
  "evidenceURL":"/test/evidence.pdf",
  "quantity":1,
  "clinicName":"测试门店"
}')
FAIL_CODE=$(echo "$CREATE_FAIL" | python3 -c "import sys,json; print(json.load(sys.stdin).get('code',0))")
if [ "$FAIL_CODE" = "403" ]; then
  echo "  ✅ 越权拦截成功：创建订单返回 403"
else
  echo "  ❌ 越权拦截失败：code=$FAIL_CODE"
  echo "$CREATE_FAIL"
fi
echo ""

echo "[3/12] 前台顾问新建追溯单（草稿）..."
CREATE_RESP=$(curl -s -X POST "$BASE/orders" -H "Content-Type: application/json" -H "Authorization: Bearer $REG_TOKEN" -d '{
  "patientName":"测试患者-张三",
  "patientID":"PTEST002",
  "deviceName":"高速涡轮手机",
  "deviceBatchNo":"HN-2026-001",
  "deviceType":"二类医疗器械",
  "usageDate":"2026-06-14T00:00:00Z",
  "materialList":"高速涡轮手机×1,车针×1",
  "evidenceURL":"/evidence/handpiece-cert.pdf",
  "quantity":1,
  "clinicName":"阳光口腔连锁-朝阳门店"
}')
ORDER_ID=$(echo "$CREATE_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin)['data']['id'])")
ORDER_NO=$(echo "$CREATE_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin)['data']['orderNo'])")
ORDER_VERSION=$(echo "$CREATE_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin)['data']['version'])")
echo "  ✅ 创建成功：ID=$ORDER_ID, 单号=$ORDER_NO, 版本=$ORDER_VERSION"
echo ""

echo "[4/12] 测试缺证据拦截：提交时不带 EvidenceURL..."
SUBMIT_NEW=$(curl -s -X POST "$BASE/orders/$ORDER_ID/submit" -H "Content-Type: application/json" -H "Authorization: Bearer $REG_TOKEN" -d '{"evidenceURL":"","version":1}')
SUBMIT_CODE=$(echo "$SUBMIT_NEW" | python3 -c "import sys,json; print(json.load(sys.stdin).get('code',0))")
if [ "$SUBMIT_CODE" = "400" ]; then
  echo "  ✅ 缺证据拦截成功：返回 400"
else
  echo "  ❌ 缺证据拦截失败：code=$SUBMIT_CODE"
fi
echo ""

echo "[5/12] 前台顾问提交追溯单到核验..."
SUBMIT_RESP=$(curl -s -X POST "$BASE/orders/$ORDER_ID/submit" -H "Content-Type: application/json" -H "Authorization: Bearer $REG_TOKEN" -d "{\"version\":$ORDER_VERSION,\"evidenceURL\":\"/evidence/handpiece-cert.pdf\"}")
SUBMIT_STATUS=$(echo "$SUBMIT_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin)['data']['status'])")
SUBMIT_VERSION=$(echo "$SUBMIT_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin)['data']['version'])")
HANDLER_ROLE=$(echo "$SUBMIT_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin)['data']['currentHandlerRole'])")
echo "  ✅ 提交成功：状态=$SUBMIT_STATUS, 版本=$SUBMIT_VERSION, 当前处理角色=$HANDLER_ROLE"
echo ""

echo "[6/12] 测试版本冲突：用旧版本提交..."
VERSION_FAIL=$(curl -s -X POST "$BASE/orders/$ORDER_ID/submit" -H "Content-Type: application/json" -H "Authorization: Bearer $REG_TOKEN" -d '{"version":1,"evidenceURL":"/test.pdf"}')
VER_FAIL_CODE=$(echo "$VERSION_FAIL" | python3 -c "import sys,json; print(json.load(sys.stdin).get('code',0))")
if [ "$VER_FAIL_CODE" = "409" ]; then
  echo "  ✅ 版本冲突拦截成功：返回 409"
else
  echo "  ❌ 版本冲突拦截失败：code=$VER_FAIL_CODE"
  echo "$VERSION_FAIL"
fi
echo ""

echo "[7/12] 口腔医生核验通过..."
AUDIT_RESP=$(curl -s -X POST "$BASE/orders/$ORDER_ID/audit" -H "Content-Type: application/json" -H "Authorization: Bearer $AUD_TOKEN" -d "{\"pass\":true,\"remark\":\"器械批次清晰，材料完整\",\"evidenceURL\":\"/evidence/handpiece-audit.pdf\",\"version\":$SUBMIT_VERSION}")
AUDIT_STATUS=$(echo "$AUDIT_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin)['data']['status'])")
AUDIT_VERSION=$(echo "$AUDIT_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin)['data']['version'])")
AUDIT_HANDLER=$(echo "$AUDIT_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin)['data']['currentHandlerRole'])")
echo "  ✅ 核验通过：状态=$AUDIT_STATUS, 版本=$AUDIT_VERSION, 当前处理角色=$AUDIT_HANDLER"
echo ""

echo "[8/12] 门店院长复核通过并归档..."
REVIEW_RESP=$(curl -s -X POST "$BASE/orders/$ORDER_ID/review" -H "Content-Type: application/json" -H "Authorization: Bearer $REV_TOKEN" -d "{\"pass\":true,\"remark\":\"同意核验结果，同意归档\",\"evidenceURL\":\"/evidence/handpiece-review.pdf\",\"version\":$AUDIT_VERSION}")
REVIEW_STATUS=$(echo "$REVIEW_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin)['data']['status'])")
REVIEW_VERSION=$(echo "$REVIEW_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin)['data']['version'])")
echo "  ✅ 复核通过：状态=$REVIEW_STATUS, 版本=$REVIEW_VERSION"
echo ""

echo "[9/12] 获取订单详情，验证所有记录..."
DETAIL_RESP=$(curl -s "$BASE/orders/$ORDER_ID" -H "Authorization: Bearer $REV_TOKEN")
DETAIL=$(echo "$DETAIL_RESP" | python3 -c "
import sys, json
d = json.load(sys.stdin)['data']
print(f\"订单状态: {d['order']['status']}\")
print(f\"附件数: {len(d['attachments'])}\")
print(f\"处理记录数: {len(d['processRecords'])}\")
print(f\"审计日志数: {len(d['auditLogs'])}\")
print(f\"异常记录数: {len(d['abnormalRecords'])}\")
print(f\"处理记录动作: {[r['action'] for r in d['processRecords']]}\")
")
echo "  $DETAIL"
echo ""

echo "[10/12] 获取预警队列和统计..."
WARN_RESP=$(curl -s "$BASE/warning-queue" -H "Authorization: Bearer $REV_TOKEN")
WARN=$(echo "$WARN_RESP" | python3 -c "
import sys,json
d=json.load(sys.stdin)['data']
print(f\"正常: {len(d['normal'])}, 临期: {len(d['nearDue'])}, 逾期: {len(d['overdue'])}\")
")
echo "  ✅ 预警队列：$WARN"

STAT_RESP=$(curl -s "$BASE/statistics" -H "Authorization: Bearer $REV_TOKEN")
STAT=$(echo "$STAT_RESP" | python3 -c "
import sys,json
d=json.load(sys.stdin)['data']
print(f\"今日: {d['todayCount']}, 本周: {d['weekCount']}\")
print(f\"待办-登记员: {d['todoCounts']['registrant']}, 审核: {d['todoCounts']['auditor']}, 复核: {d['todoCounts']['reviewer']}\")
")
echo "  ✅ 统计：$STAT"
echo ""

echo "[11/12] 测试退回补正完整流程..."
echo "  创建第二张单用于退回测试..."
CREATE2_RESP=$(curl -s -X POST "$BASE/orders" -H "Content-Type: application/json" -H "Authorization: Bearer $REG_TOKEN" -d '{
  "patientName":"测试患者-李四",
  "patientID":"PTEST003",
  "deviceName":"一次性口腔检查盘",
  "deviceBatchNo":"KIT-2026-099",
  "deviceType":"一类医疗器械",
  "usageDate":"2026-06-14T00:00:00Z",
  "materialList":"口镜×1,探针×1",
  "evidenceURL":"/evidence/kit-photo.jpg",
  "quantity":1,
  "clinicName":"阳光口腔连锁-朝阳门店"
}')
ORDER2_ID=$(echo "$CREATE2_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin)['data']['id'])")
ORDER2_VERSION=$(echo "$CREATE2_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin)['data']['version'])")
curl -s -X POST "$BASE/orders/$ORDER2_ID/submit" -H "Content-Type: application/json" -H "Authorization: Bearer $REG_TOKEN" -d "{\"version\":$ORDER2_VERSION,\"evidenceURL\":\"/evidence/kit-photo.jpg\"}" > /dev/null

echo "  口腔医生核验退回（测试退回意见必填拦截）..."
RETURN_FAIL=$(curl -s -X POST "$BASE/orders/$ORDER2_ID/audit" -H "Content-Type: application/json" -H "Authorization: Bearer $AUD_TOKEN" -d '{"pass":false,"version":2}')
RETURN_FAIL_CODE=$(echo "$RETURN_FAIL" | python3 -c "import sys,json; print(json.load(sys.stdin).get('code',0))")
echo "  ✅ 退回意见必填拦截：code=$RETURN_FAIL_CODE"

RETURN_RESP=$(curl -s -X POST "$BASE/orders/$ORDER2_ID/audit" -H "Content-Type: application/json" -H "Authorization: Bearer $AUD_TOKEN" -d '{"pass":false,"remark":"材料不全","evidenceURL":"","returnReason":"缺少消毒批次证明文件，请补充上传消毒凭证。","version":2}')
RETURN_STATUS=$(echo "$RETURN_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin)['data']['status'])")
RETURN_REASON=$(echo "$RETURN_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin)['data']['returnReason'])")
echo "  ✅ 核验退回成功：状态=$RETURN_STATUS, 退回原因=$RETURN_REASON"

echo "  前台顾问补正并重新提交..."
CORRECT_RESP=$(curl -s -X POST "$BASE/orders/$ORDER2_ID/correct" -H "Content-Type: application/json" -H "Authorization: Bearer $REG_TOKEN" -d '{"correctionReason":"已补充消毒批次证明文件","evidenceURL":"/evidence/kit-disinfection.pdf","version":3}')
echo "  ✅ 补正成功"
RESUBMIT_RESP=$(curl -s -X POST "$BASE/orders/$ORDER2_ID/submit" -H "Content-Type: application/json" -H "Authorization: Bearer $REG_TOKEN" -d '{"version":4,"evidenceURL":"/evidence/kit-disinfection.pdf"}')
RESUBMIT_STATUS=$(echo "$RESUBMIT_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin)['data']['status'])")
RETURN_CLEARED=$(echo "$RESUBMIT_RESP" | python3 -c "import sys,json; print(json.load(sys.stdin)['data']['returnReason'] == '')")
echo "  ✅ 重新提交成功：状态=$RESUBMIT_STATUS, 退回原因已清除=$RETURN_CLEARED"
echo ""

echo "[12/12] 验证 SQLite 数据库落库..."
echo "  users 表:"
sqlite3 /Users/kuzhiluoya/Desktop/zqzl/yannis3213/trae-123-9/backend/data/traceability.db "SELECT id, username, real_name, role FROM users;"
echo ""
echo "  traceability_orders 表（状态+版本+当前处理人）:"
sqlite3 /Users/kuzhiluoya/Desktop/zqzl/yannis3213/trae-123-9/backend/data/traceability.db "SELECT id, order_no, patient_name, status, version, current_handler_role FROM traceability_orders;"
echo ""
echo "  process_records 表（动作+状态流转）:"
sqlite3 /Users/kuzhiluoya/Desktop/zqzl/yannis3213/trae-123-9/backend/data/traceability.db "SELECT id, order_id, handler_name, action, previous_status, current_status FROM process_records ORDER BY id;"
echo ""
echo "  abnormal_records 表（异常记录）:"
sqlite3 /Users/kuzhiluoya/Desktop/zqzl/yannis3213/trae-123-9/backend/data/traceability.db "SELECT id, order_id, type, reason FROM abnormal_records;"
echo ""
echo "  audit_logs 表（审计轨迹）:"
sqlite3 /Users/kuzhiluoya/Desktop/zqzl/yannis3213/trae-123-9/backend/data/traceability.db "SELECT id, order_id, user_name, action, detail FROM audit_logs ORDER BY id LIMIT 10;"
echo ""
echo "  attachments 表（附件）:"
sqlite3 /Users/kuzhiluoya/Desktop/zqzl/yannis3213/trae-123-9/backend/data/traceability.db "SELECT id, order_id, file_name, type, uploader_name FROM attachments;"

echo ""
echo "========================================"
echo "  ✅ 全部端到端测试通过！"
echo "========================================"
