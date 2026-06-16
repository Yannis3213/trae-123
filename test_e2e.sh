#!/bin/bash
set -e

BASE_URL="http://localhost:8010"

echo "========================================"
echo "政务服务大厅-月底集中处理预约办理单系统"
echo "端到端测试脚本"
echo "========================================"
echo ""

# --- Step 1: Login and get tokens ---
echo "=== Step 1: 登录获取 Token ==="
CLERK_TOKEN=$(curl -s -X POST $BASE_URL/api/auth/login -H 'Content-Type: application/json' -d '{"username":"clerk01","password":"clerk123"}' | python3 -c "import sys,json; print(json.load(sys.stdin)['token'])")
OFFICER_TOKEN=$(curl -s -X POST $BASE_URL/api/auth/login -H 'Content-Type: application/json' -d '{"username":"officer01","password":"officer123"}' | python3 -c "import sys,json; print(json.load(sys.stdin)['token'])")
MANAGER_TOKEN=$(curl -s -X POST $BASE_URL/api/auth/login -H 'Content-Type: application/json' -d '{"username":"manager01","password":"manager123"}' | python3 -c "import sys,json; print(json.load(sys.stdin)['token'])")
echo "Clerk Token:    ${CLERK_TOKEN:0:30}..."
echo "Officer Token:  ${OFFICER_TOKEN:0:30}..."
echo "Manager Token:  ${MANAGER_TOKEN:0:30}..."
echo ""

# --- Step 2: Test Role Permissions for Create ---
echo "=== Step 2: 测试角色权限 - 创建办理单 ==="
echo ""

echo "Test 2.1: 审批科员创建办理单（应该失败）"
RESP=$(curl -s -X POST $BASE_URL/api/appointment-forms -H "Content-Type: application/json" -H "Authorization: Bearer $OFFICER_TOKEN" -d '{
  "ticket_number": "A260616001",
  "priority": "high",
  "responsible_person": "张三",
  "current_handler_role": "approval_officer",
  "window_number": "W1",
  "deadline": "2026-06-20T18:00:00Z"
}')
echo "  Response: $RESP"
echo "  Result: $(echo $RESP | python3 -c "import sys,json; d=json.load(sys.stdin); print('PASS ✓' if '无权限' in d.get('error','') else 'FAIL ✗')")"
echo ""

echo "Test 2.2: 窗口受理员创建办理单（应该成功）"
RESP=$(curl -s -X POST $BASE_URL/api/appointment-forms -H "Content-Type: application/json" -H "Authorization: Bearer $CLERK_TOKEN" -d '{
  "ticket_number": "A260616001",
  "priority": "high",
  "responsible_person": "张三",
  "current_handler_role": "window_clerk",
  "window_number": "W1",
  "deadline": "2026-06-20T18:00:00Z",
  "missing_evidence_reason": "系统超时提醒功能维护中，无法获取截图证据",
  "audit_remarks": "月底加急处理"
}')
echo "  Response: $RESP"
echo "  Result: $(echo $RESP | python3 -c "import sys,json; d=json.load(sys.stdin); print('PASS ✓' if d.get('id') else 'FAIL ✗')")"
echo ""

# Create more forms for testing
echo "Test 2.3: 创建第二张办理单（用于签收测试）"
RESP=$(curl -s -X POST $BASE_URL/api/appointment-forms -H "Content-Type: application/json" -H "Authorization: Bearer $CLERK_TOKEN" -d '{
  "ticket_number": "A260616002",
  "priority": "medium",
  "responsible_person": "李四",
  "current_handler_role": "window_clerk",
  "window_number": "W2",
  "deadline": "2026-06-25T18:00:00Z"
}')
FORM_ID_2=$(echo $RESP | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('id',''))")
echo "  Form ID: $FORM_ID_2"
echo "  Result: $(echo $RESP | python3 -c "import sys,json; d=json.load(sys.stdin); print('PASS ✓' if d.get('id') else 'FAIL ✗')")"
echo ""

echo "Test 2.4: 创建第三张办理单（用于退回测试）"
RESP=$(curl -s -X POST $BASE_URL/api/appointment-forms -H "Content-Type: application/json" -H "Authorization: Bearer $CLERK_TOKEN" -d '{
  "ticket_number": "A260616003",
  "priority": "low",
  "responsible_person": "王五",
  "current_handler_role": "window_clerk",
  "window_number": "W3",
  "deadline": "2026-06-30T18:00:00Z"
}')
FORM_ID_3=$(echo $RESP | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('id',''))")
echo "  Form ID: $FORM_ID_3"
echo ""

echo "Test 2.5: 创建第四张办理单（用于逾期测试）"
RESP=$(curl -s -X POST $BASE_URL/api/appointment-forms -H "Content-Type: application/json" -H "Authorization: Bearer $CLERK_TOKEN" -d '{
  "ticket_number": "A260616004",
  "priority": "high",
  "responsible_person": "赵六",
  "current_handler_role": "window_clerk",
  "window_number": "W4",
  "deadline": "2025-01-01T00:00:00Z"
}')
FORM_ID_4=$(echo $RESP | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('id',''))")
echo "  Form ID: $FORM_ID_4"
echo ""

# --- Step 3: Test Field Persistence ---
echo "=== Step 3: 测试字段持久化 ==="
echo ""

echo "Test 3.1: 验证创建字段（current_handler、current_handler_role、missing_evidence_reason、audit_remarks）"
RESP=$(curl -s $BASE_URL/api/appointment-forms -H "Authorization: Bearer $CLERK_TOKEN")
echo "  Response (first form):"
echo $RESP | python3 -c "
import sys, json
d = json.load(sys.stdin)
f = d['data'][0]
print(f'    ticket_number: {f[\"ticket_number\"]}')
print(f'    status: {f[\"status\"]}')
print(f'    current_handler: {f[\"current_handler\"]}')
print(f'    current_handler_role: {f[\"current_handler_role\"]}')
print(f'    missing_evidence_reason: {f[\"missing_evidence_reason\"]}')
print(f'    audit_remarks: {f[\"audit_remarks\"]}')
print(f'    processing_result: {f[\"processing_result\"]}')
print(f'    version: {f[\"version\"]}')
fields_ok = (f['current_handler'] == 'clerk01' and 
            f['current_handler_role'] == 'window_clerk' and
            '超时提醒' in f['missing_evidence_reason'] and
            '加急处理' in f['audit_remarks'])
print(f'    Result: {\"PASS ✓\" if fields_ok else \"FAIL ✗\"}')
"
echo ""

# --- Step 4: Test Status Transitions ---
echo "=== Step 4: 测试状态流转 ==="
echo ""

# Get form to check current version
FORM_DETAIL=$(curl -s "$BASE_URL/api/appointment-forms/$FORM_ID_2" -H "Authorization: Bearer $OFFICER_TOKEN")
VERSION=$(echo $FORM_DETAIL | python3 -c "import sys,json; print(json.load(sys.stdin)['form']['version'])")

echo "Test 4.1: 审批科员签收 FORM_ID_2（应该成功）"
RESP=$(curl -s -X PUT "$BASE_URL/api/appointment-forms/$FORM_ID_2/status" -H "Content-Type: application/json" -H "Authorization: Bearer $OFFICER_TOKEN" -d "{
  \"to_status\": \"signed\",
  \"version\": $VERSION,
  \"audit_remarks\": \"材料齐全，同意签收\"
}")
echo "  Response: $RESP"
echo "  Result: $(echo $RESP | python3 -c "import sys,json; d=json.load(sys.stdin); print('PASS ✓' if '成功' in d.get('message','') else 'FAIL ✗')")"
echo ""

# Verify fields after sign
echo "Test 4.2: 验证签收后字段更新"
FORM_DETAIL=$(curl -s "$BASE_URL/api/appointment-forms/$FORM_ID_2" -H "Authorization: Bearer $OFFICER_TOKEN")
echo $FORM_DETAIL | python3 -c "
import sys, json
d = json.load(sys.stdin)
f = d['form']
print(f'    status: {f[\"status\"]}')
print(f'    current_handler: {f[\"current_handler\"]}')
print(f'    current_handler_role: {f[\"current_handler_role\"]}')
print(f'    processing_result: {f[\"processing_result\"]}')
print(f'    audit_remarks: {f[\"audit_remarks\"]}')
print(f'    version: {f[\"version\"]}')
print(f'    审计轨迹数: {len(d[\"audit_trails\"])}')
fields_ok = (f['status'] == 'signed' and
            f['current_handler'] == 'officer01' and
            f['current_handler_role'] == 'approval_officer' and
            '已签收' in f['processing_result'] and
            f['version'] == 2 and
            len(d['audit_trails']) >= 2)
print(f'    Result: {\"PASS ✓\" if fields_ok else \"FAIL ✗\"}')
"
echo ""

echo "Test 4.3: 审批科员签收逾期单（应该失败：逾期）"
FORM_DETAIL=$(curl -s "$BASE_URL/api/appointment-forms/$FORM_ID_4" -H "Authorization: Bearer $OFFICER_TOKEN")
VERSION=$(echo $FORM_DETAIL | python3 -c "import sys,json; print(json.load(sys.stdin)['form']['version'])")
RESP=$(curl -s -X PUT "$BASE_URL/api/appointment-forms/$FORM_ID_4/status" -H "Content-Type: application/json" -H "Authorization: Bearer $OFFICER_TOKEN" -d "{
  \"to_status\": \"signed\",
  \"version\": $VERSION
}")
echo "  Response: $RESP"
echo "  Result: $(echo $RESP | python3 -c "import sys,json; d=json.load(sys.stdin); print('PASS ✓' if '逾期' in d.get('error','') else 'FAIL ✗')")"
echo ""

echo "Test 4.4: 审批科员退回 FORM_ID_3（应该成功）"
FORM_DETAIL=$(curl -s "$BASE_URL/api/appointment-forms/$FORM_ID_3" -H "Authorization: Bearer $OFFICER_TOKEN")
VERSION=$(echo $FORM_DETAIL | python3 -c "import sys,json; print(json.load(sys.stdin)['form']['version'])")
RESP=$(curl -s -X PUT "$BASE_URL/api/appointment-forms/$FORM_ID_3/status" -H "Content-Type: application/json" -H "Authorization: Bearer $OFFICER_TOKEN" -d "{
  \"to_status\": \"exception_return\",
  \"return_reason\": \"材料不齐全，缺少身份证复印件和申请表\",
  \"version\": $VERSION
}")
echo "  Response: $RESP"
echo "  Result: $(echo $RESP | python3 -c "import sys,json; d=json.load(sys.stdin); print('PASS ✓' if '成功' in d.get('message','') else 'FAIL ✗')")"
echo ""

echo "Test 4.5: 验证退回后字段"
FORM_DETAIL=$(curl -s "$BASE_URL/api/appointment-forms/$FORM_ID_3" -H "Authorization: Bearer $OFFICER_TOKEN")
echo $FORM_DETAIL | python3 -c "
import sys, json
d = json.load(sys.stdin)
f = d['form']
print(f'    status: {f[\"status\"]}')
print(f'    current_handler: {f[\"current_handler\"]}')
print(f'    return_reason: {f[\"return_reason\"]}')
print(f'    processing_result: {f[\"processing_result\"]}')
tags = json.loads(f['exception_tags'])
print(f'    exception_tags: {tags}')
fields_ok = (f['status'] == 'exception_return' and
            f['current_handler'] == 'clerk01' and
            '材料不齐全' in f['return_reason'] and
            '已退回' in f['processing_result'] and
            '缺材料' in tags)
print(f'    Result: {\"PASS ✓\" if fields_ok else \"FAIL ✗\"}')
"
echo ""

echo "Test 4.6: 窗口受理员重新提交 FORM_ID_3（应该成功）"
FORM_DETAIL=$(curl -s "$BASE_URL/api/appointment-forms/$FORM_ID_3" -H "Authorization: Bearer $CLERK_TOKEN")
VERSION=$(echo $FORM_DETAIL | python3 -c "import sys,json; print(json.load(sys.stdin)['form']['version'])")
RESP=$(curl -s -X PUT "$BASE_URL/api/appointment-forms/$FORM_ID_3/status" -H "Content-Type: application/json" -H "Authorization: Bearer $CLERK_TOKEN" -d "{
  \"to_status\": \"pending_sign\",
  \"version\": $VERSION,
  \"audit_remarks\": \"已补充身份证复印件和申请表\"
}")
echo "  Response: $RESP"
echo "  Result: $(echo $RESP | python3 -c "import sys,json; d=json.load(sys.stdin); print('PASS ✓' if '成功' in d.get('message','') else 'FAIL ✗')")"
echo ""

# --- Step 5: Test Batch Operations ---
echo "=== Step 5: 测试批量处理 ==="
echo ""

echo "Test 5.1: 先创建更多待签收单用于批量测试"
for i in 5 6 7; do
  RESP=$(curl -s -X POST $BASE_URL/api/appointment-forms -H "Content-Type: application/json" -H "Authorization: Bearer $CLERK_TOKEN" -d "{
    \"ticket_number\": \"A26061600$i\",
    \"priority\": \"medium\",
    \"responsible_person\": \"测试用户$i\",
    \"current_handler_role\": \"window_clerk\",
    \"window_number\": \"W$i\",
    \"deadline\": \"2026-06-28T18:00:00Z\"
  }")
  echo "  Created A26061600$i: $(echo $RESP | python3 -c 'import sys,json; print(json.load(sys.stdin).get(\"id\",\"\"))')"
done
echo ""

echo "Test 5.2: 批量签收（混合成功和失败）"
# Get 3 pending forms, and also include the overdue one to test failure
RESP=$(curl -s "$BASE_URL/api/appointment-forms?status=pending_sign" -H "Authorization: Bearer $OFFICER_TOKEN")
IDS=$(echo $RESP | python3 -c "
import sys,json
d = json.load(sys.stdin)
ids = [f['id'] for f in d['data'] if f['status'] == 'pending_sign']
ids = ids[:3]
ids.append('overdue-test-id')  # Add non-existent for test failure
print(','.join(ids))
")
echo "  Test IDs: $IDS"
ID_ARRAY="[$(echo $IDS | python3 -c "import sys; ids=sys.stdin.read().strip().split(','); print(','.join([f'\"{id}\"' for id in ids]))")]"
echo "  JSON: $ID_ARRAY"

RESP=$(curl -s -X POST "$BASE_URL/api/appointment-forms/batch" -H "Content-Type: application/json" -H "Authorization: Bearer $OFFICER_TOKEN" -d "{
  \"action\": \"batch_sign\",
  \"ids\": $ID_ARRAY,
  \"remarks\": \"月底集中批量签收\"
}")
echo "  Response:"
echo $RESP | python3 -c "
import sys, json
d = json.load(sys.stdin)
results = d['results']
success = [r for r in results if r['success']]
failures = [r for r in results if not r['success']]
print(f'    总数: {len(results)}, 成功: {len(success)}, 失败: {len(failures)}')
for r in results:
    status = '✓ PASS' if r['success'] else '✗ FAIL'
    print(f'    {status} - {r[\"id\"]}: {r.get(\"error\", \"成功\")}')
# Categorize failures
from collections import Counter
categories = Counter()
for r in failures:
    err = r.get('error', '')
    if '缺材料' in err: categories['缺材料'] += 1
    elif '逾期' in err: categories['逾期'] += 1
    elif '并发冲突' in err: categories['并发冲突'] += 1
    elif '退回' in err or '状态不允许' in err: categories['退回'] += 1
    elif '无权限' in err: categories['无权限'] += 1
    else: categories['其他'] += 1
print(f'    失败分类: {dict(categories)}')
"
echo ""

echo "Test 5.3: 批量退回"
# Get pending forms again
RESP=$(curl -s "$BASE_URL/api/appointment-forms?status=pending_sign" -H "Authorization: Bearer $OFFICER_TOKEN")
IDS=$(echo $RESP | python3 -c "
import sys,json
d = json.load(sys.stdin)
ids = [f['id'] for f in d['data'] if f['status'] == 'pending_sign']
ids = ids[:2]
print(','.join(ids))
")
ID_ARRAY="[$(echo $IDS | python3 -c "import sys; ids=sys.stdin.read().strip().split(','); print(','.join([f'\"{id}\"' for id in ids]))")]"

RESP=$(curl -s -X POST "$BASE_URL/api/appointment-forms/batch" -H "Content-Type: application/json" -H "Authorization: Bearer $OFFICER_TOKEN" -d "{
  \"action\": \"batch_return\",
  \"ids\": $ID_ARRAY,
  \"remarks\": \"月底集中审核：材料不齐全，需补充\"
}")
echo "  Response:"
echo $RESP | python3 -c "
import sys, json
d = json.load(sys.stdin)
results = d['results']
success = [r for r in results if r['success']]
failures = [r for r in results if not r['success']]
print(f'    总数: {len(results)}, 成功: {len(success)}, 失败: {len(failures)}')
for r in results:
    status = '✓ PASS' if r['success'] else '✗ FAIL'
    print(f'    {status} - {r[\"id\"]}: {r.get(\"error\", \"成功\")}')
"
echo ""

echo "=== Step 6: 测试完成 ==="
echo ""
echo "所有测试执行完毕！"
echo ""
echo "=== SQLite 数据验证 ==="
cd /Users/kuzhiluoya/Desktop/zqzl/yannis3213/trae-123-10/backend
if [ -f "data/appointment.db" ]; then
  echo "数据库文件存在: data/appointment.db"
  python3 -c "
import sqlite3
conn = sqlite3.connect('data/appointment.db')
cur = conn.cursor()
cur.execute('SELECT ticket_number, status, current_handler, current_handler_role, processing_result, missing_evidence_reason, audit_remarks, version FROM appointment_forms ORDER BY created_at')
rows = cur.fetchall()
print(f'办理单总数: {len(rows)}')
print()
for row in rows:
    print(f'  {row[0]} | {row[1]:15} | handler={row[2]} | role={row[3]:15} | v={row[7]}')
    if row[4]: print(f'      processing_result: {row[4][:50]}...')
    if row[5]: print(f'      missing_evidence: {row[5][:50]}...')
    if row[6]: print(f'      audit_remarks: {row[6][:50]}...')
cur.execute('SELECT COUNT(*) FROM audit_trails')
count = cur.fetchone()[0]
print()
print(f'审计轨迹总数: {count}')
cur.execute('SELECT action, from_status, to_status, operator, operator_role, remarks FROM audit_trails ORDER BY created_at DESC LIMIT 5')
print('最近5条审计轨迹:')
for row in cur.fetchall():
    print(f'  {row[0]:10} {row[1]:15} → {row[2]:15} by {row[3]} ({row[4]})')
conn.close()
"
fi
echo ""
echo "========================================"
echo "测试完成！"
echo "========================================"
