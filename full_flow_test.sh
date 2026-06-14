#!/bin/bash
set -e

echo "========================================================"
echo "  备件更换单状态流转经办人闭环完整测试"
echo "========================================================"
echo ""

echo "=== Step 0: 初始队列 ==="
echo -n "engineer 待办数: "
curl -s "http://localhost:8103/api/replacement-orders?role=engineer&status=pending_review" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d['total'])"
echo -n "manager 待办数: "
curl -s "http://localhost:8103/api/replacement-orders?role=manager&status=approved" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d['total'])"
echo -n "inspector 待办数: "
curl -s "http://localhost:8103/api/replacement-orders?role=inspector&status=returned" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d['total'])"
echo ""

echo "=== Step 1: inspector resubmit (returned -> pending) ==="
R_resp=$(curl -s "http://localhost:8103/api/replacement-orders?role=inspector&status=returned&page_size=1")
R_id=$(echo "$R_resp" | python3 -c "import sys,json; print(json.load(sys.stdin)['data'][0]['id'])")
R_no=$(echo "$R_resp" | python3 -c "import sys,json; print(json.load(sys.stdin)['data'][0]['order_no'])")
echo "退回单: $R_no"
R_ver=$(echo "$R_resp" | python3 -c "import sys,json; print(json.load(sys.stdin)['data'][0]['version'])")
echo "重新提交 v$R_ver -> engineer 队列..."
RES=$(curl -s -X PUT "http://localhost:8103/api/replacement-orders/$R_id/process" -H "Content-Type: application/json" -H "X-Role: inspector" -H "X-User-Id: inspector-001" -d "{\"action\":\"resubmit\",\"remark\":\"补正完毕\",\"version\":$R_ver}")
echo "$RES" | python3 -c "import sys,json; d=json.load(sys.stdin); print('  ->status:',d['status'],'ver:',d['version'],'handler:',d['current_handler'],d['current_role'])"
echo ""

echo "=== Step 2: engineer approve (pending -> approved) ==="
P_resp=$(curl -s "http://localhost:8103/api/replacement-orders?role=engineer&status=pending_review&page_size=1")
P_id=$(echo "$P_resp" | python3 -c "import sys,json; print(json.load(sys.stdin)['data'][0]['id'])")
P_no=$(echo "$P_resp" | python3 -c "import sys,json; print(json.load(sys.stdin)['data'][0]['order_no'])")
P_ver=$(echo "$P_resp" | python3 -c "import sys,json; print(json.load(sys.stdin)['data'][0]['version'])")
echo "待审核单: $P_no v=$P_ver"
curl -s -X POST "http://localhost:8103/api/replacement-orders/$P_id/attachments" -H "Content-Type: application/json" -H "X-Role: inspector" -H "X-User-Id: inspector-001" -d '{"filename":"证据.jpg","file_type":"image/jpeg","file_size":500000,"is_evidence":1}' > /dev/null
echo "审批通过 -> manager 队列..."
RES=$(curl -s -X PUT "http://localhost:8103/api/replacement-orders/$P_id/process" -H "Content-Type: application/json" -H "X-Role: engineer" -H "X-User-Id: engineer-001" -d "{\"action\":\"approve\",\"remark\":\"审核通过\",\"version\":$P_ver}")
echo "$RES" | python3 -c "import sys,json; d=json.load(sys.stdin); print('  ->status:',d['status'],'ver:',d['version'],'handler:',d['current_handler'],d['current_role'])"
echo ""

echo "=== Step 3: manager return (approved -> returned) ==="
A_resp=$(curl -s "http://localhost:8103/api/replacement-orders?role=manager&status=approved&page_size=1")
A_id=$(echo "$A_resp" | python3 -c "import sys,json; print(json.load(sys.stdin)['data'][0]['id'])")
A_no=$(echo "$A_resp" | python3 -c "import sys,json; print(json.load(sys.stdin)['data'][0]['order_no'])")
A_ver=$(echo "$A_resp" | python3 -c "import sys,json; print(json.load(sys.stdin)['data'][0]['version'])")
echo "已审核单: $A_no v=$A_ver"
echo "manager退回 -> inspector 队列..."
RES=$(curl -s -X PUT "http://localhost:8103/api/replacement-orders/$A_id/process" -H "Content-Type: application/json" -H "X-Role: manager" -H "X-User-Id: manager-001" -d "{\"action\":\"return\",\"remark\":\"材料不全\",\"exception_reason\":\"需要补附件\",\"version\":$A_ver}")
echo "$RES" | python3 -c "import sys,json; d=json.load(sys.stdin); print('  ->status:',d['status'],'ver:',d['version'],'handler:',d['current_handler'],d['current_role'])"
echo ""

echo "=== Step 4: manager sync (approved -> synced) ==="
A2_resp=$(curl -s "http://localhost:8103/api/replacement-orders?role=manager&status=approved&page_size=1")
A2_id=$(echo "$A2_resp" | python3 -c "import sys,json; print(json.load(sys.stdin)['data'][0]['id'])")
A2_no=$(echo "$A2_resp" | python3 -c "import sys,json; print(json.load(sys.stdin)['data'][0]['order_no'])")
A2_ver=$(echo "$A2_resp" | python3 -c "import sys,json; print(json.load(sys.stdin)['data'][0]['version'])")
echo "已审核单: $A2_no v=$A2_ver"
echo "manager归档同步 -> 完结..."
RES=$(curl -s -X PUT "http://localhost:8103/api/replacement-orders/$A2_id/process" -H "Content-Type: application/json" -H "X-Role: manager" -H "X-User-Id: manager-001" -d "{\"action\":\"sync\",\"remark\":\"同步ERP\",\"version\":$A2_ver}")
echo "$RES" | python3 -c "import sys,json; d=json.load(sys.stdin); print('  ->status:',d['status'],'ver:',d['version'],'handler:',d['current_handler'],d['current_role'])"
echo ""

echo "=== Step 5: 处理记录 + 审计一致性校验 ==="
echo "$A2_no 的处理流水:"
curl -s "http://localhost:8103/api/replacement-orders/$A2_id" | python3 -c "
import sys,json
d = json.load(sys.stdin)
print('  order:', d['order_no'], '  status:',d['status'],'ver:',d['version'],'handler:',d['current_handler'])
for t in d['timeline']:
    print('   -', t['action'], t['handler'], t['from_status'],'->',t['to_status'],'v'+str(t['version_from']),'->v'+str(t['version_to']))
print('  audit_notes count:', len(d['audit_notes']))
for n in d['audit_notes']:
    print('   -', n['operator']+':', n['content'][:35])
"
echo ""

echo "=== Step 6: 批量退回 2 个待审核单 ==="
IDS=$(curl -s "http://localhost:8103/api/replacement-orders?role=engineer&status=pending_review&page_size=3" | python3 -c "import sys,json; d=json.load(sys.stdin); import json as j; print(j.dumps([o['id'] for o in d['data'][:2]]))")
echo "批量退回 2 单..."
RES=$(curl -s -X POST "http://localhost:8103/api/replacement-orders/batch-process" -H "Content-Type: application/json" -H "X-Role: engineer" -H "X-User-Id: engineer-001" -d "{\"order_ids\":$IDS,\"action\":\"return\",\"remark\":\"批量退回\"}")
echo "$RES" | python3 -c "import sys,json; d=json.load(sys.stdin); print('  total:',d['total'],'success:',d['success_count'],'fail:',d['fail_count'])"
echo ""

echo "=== Step 7: 越权校验 ==="
SY_resp=$(curl -s "http://localhost:8103/api/replacement-orders?status=synced&page_size=1")
SY_id=$(echo "$SY_resp" | python3 -c "import sys,json; print(json.load(sys.stdin)['data'][0]['id'])")
SY_ver=$(echo "$SY_resp" | python3 -c "import sys,json; print(json.load(sys.stdin)['data'][0]['version'])")
echo "对已同步单 engineer 尝试越权 approve:"
curl -s -X PUT "http://localhost:8103/api/replacement-orders/$SY_id/process" -H "Content-Type: application/json" -H "X-Role: engineer" -H "X-User-Id: engineer-001" -d "{\"action\":\"approve\",\"remark\":\"越权\",\"version\":$SY_ver}" | python3 -c "import sys,json; d=json.load(sys.stdin); print('  code:',d['code'],'msg:',d['message'])"
echo ""

echo "========================================================"
echo "  全链路测试完毕"
echo "========================================================"
