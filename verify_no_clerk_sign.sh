#!/bin/bash
API="http://localhost:8009/api"

echo ""
echo "============================================================"
echo "  街道科员绕过领导关闭修复 - 验证脚本"
echo "============================================================"

USERS=$(curl -s $API/users)
WANGQIANG_ID=$(echo "$USERS" | python3 -c "import sys,json; d=json.load(sys.stdin); print([u['id'] for u in d['data'] if u['username']=='wangqiang'][0])")
CHENJING_ID=$(echo "$USERS" | python3 -c "import sys,json; d=json.load(sys.stdin); print([u['id'] for u in d['data'] if u['username']=='chenjing'][0])")
LIUJIANGUO_ID=$(echo "$USERS" | python3 -c "import sys,json; d=json.load(sys.stdin); print([u['id'] for u in d['data'] if u['username']=='liujianguo'][0])")

echo ""
echo "1. 找一张王强(街道科员)队列里的待签收单"
EVENTS=$(curl -s "$API/events?role=street_clerk&userId=$WANGQIANG_ID&status=pending_receipt")
EVENT_ID=$(echo "$EVENTS" | python3 -c "import sys,json; d=json.load(sys.stdin)['data']; print(d['list'][0]['id'] if d['list'] else '')")
EVENT_NO=$(echo "$EVENTS" | python3 -c "import sys,json; d=json.load(sys.stdin)['data']; print(d['list'][0]['event_no'] if d['list'] else '')")

if [ -z "$EVENT_ID" ]; then
    echo "  没有待签收单，找一张其他状态的..."
    EVENTS=$(curl -s "$API/events?role=street_clerk&userId=$WANGQIANG_ID")
    EVENT_ID=$(echo "$EVENTS" | python3 -c "import sys,json; d=json.load(sys.stdin)['data']; print(d['list'][0]['id'] if d['list'] else '')")
    EVENT_NO=$(echo "$EVENTS" | python3 -c "import sys,json; d=json.load(sys.stdin)['data']; print(d['list'][0]['event_no'] if d['list'] else '')")
fi

echo "  ✅ 测试单据: $EVENT_NO"

echo ""
echo "2. 测试：街道科员直接签收（应被越权拦截）"
curl -s -X POST $API/events/process -H "Content-Type: application/json" \
    -d "{\"eventId\":\"$EVENT_ID\",\"operatorId\":\"$WANGQIANG_ID\",\"action\":\"sign\"}" \
    | python3 -c "
import sys,json
d=json.load(sys.stdin)
success = d['code']==0
has_yuequan = '越权' in d.get('message','')
print(f'  code={d[\"code\"]}, msg={d.get(\"message\",\"\")}')
if not success and has_yuequan:
    print('  ✅ 拦截成功：街道科员无法直接签收关闭单据')
else:
    print('  ❌ 拦截失败！街道科员竟然能直接签收？')
"

echo ""
echo "3. 测试：街道科员派单给分管领导（应成功）"
curl -s -X POST $API/events/process -H "Content-Type: application/json" \
    -d "{\"eventId\":\"$EVENT_ID\",\"operatorId\":\"$WANGQIANG_ID\",\"action\":\"dispatch\",\"targetUserId\":\"$LIUJIANGUO_ID\",\"result\":\"已完成现场处置，报送领导复核\"}" \
    | python3 -c "
import sys,json
d=json.load(sys.stdin)
if d['code']==0:
    ev=d['data']
    print(f'  ✅ 派单成功: {d[\"message\"]}')
    print(f'     状态: {ev[\"status\"]}')
    print(f'     当前处理人: {ev[\"current_handler_name\"]}（{ev[\"current_handler_role\"]}）')
else:
    print(f'  ❌ 派单失败: {d.get(\"message\",\"\")}')
"

echo ""
echo "4. 验证：单据出现在领导待签收队列"
LEADER_EVENTS=$(curl -s "$API/events?role=leader&userId=$LIUJIANGUO_ID&status=pending_receipt")
echo "$LEADER_EVENTS" | python3 -c "
import sys,json
d=json.load(sys.stdin)['data']
found = any(e['event_no']=='$EVENT_NO' for e in d['list'])
print(f'  领导待签收队列: {len(d[\"list\"])} 张')
if found:
    print(f'  ✅ 单据 $EVENT_NO 已在领导待签收队列中')
else:
    print(f'  ❌ 单据未在领导队列中')
"

echo ""
echo "5. 测试：分管领导复核关闭（应成功）"
curl -s -X POST $API/events/process -H "Content-Type: application/json" \
    -d "{\"eventId\":\"$EVENT_ID\",\"operatorId\":\"$LIUJIANGUO_ID\",\"action\":\"sign\",\"result\":\"复核通过，同意闭环\",\"auditRemark\":\"分管领导刘建国复核通过，月底集中处理完成\"}" \
    | python3 -c "
import sys,json
d=json.load(sys.stdin)
if d['code']==0:
    ev=d['data']
    print(f'  ✅ 领导复核关闭成功')
    print(f'     状态: {ev[\"status\"]}')
    print(f'     审计备注: {ev[\"audit_remark\"][:30]}...')
else:
    print(f'  ❌ 领导复核失败: {d.get(\"message\",\"\")}')
"

echo ""
echo "6. 验证：单据已闭环，状态=receipt_completed"
curl -s "$API/events/$EVENT_ID" | python3 -c "
import sys,json
d=json.load(sys.stdin)['data']['event']
print(f'  当前状态: {d[\"status\"]}')
print(f'  当前处理人: {d[\"current_handler_name\"]}（{d[\"current_handler_role\"]}）')
if d['status']=='receipt_completed':
    print('  ✅ 单据已成功闭环')
else:
    print('  ❌ 单据未闭环')
"

echo ""
echo "7. 审计轨迹检查"
curl -s "$API/events/$EVENT_ID" | python3 -c "
import sys,json
d=json.load(sys.stdin)['data']['audits']
print(f'  共 {len(d)} 条审计记录')
for log in d[-4:]:
    print(f'    · [{log[\"created_at\"][-8:]}] {log[\"action\"]} - {log[\"operator_name\"]}({log[\"operator_role\"]}) | {log.get(\"old_status\",\"-\")}→{log.get(\"new_status\",\"-\")}')
"

echo ""
echo "8. 批量测试：街道科员尝试批量签收（应全部被拦截并写入失败明细）"
BATCH_EVENTS=$(curl -s "$API/events?role=leader&userId=$LIUJIANGUO_ID&status=pending_receipt")
BATCH_IDS=$(echo "$BATCH_EVENTS" | python3 -c "import sys,json; d=json.load(sys.stdin)['data']; ids=[e['id'] for e in d['list'][:2]]; print(ids[0] if len(ids)>0 else '')")

if [ -n "$BATCH_IDS" ]; then
    # 找领导队列里的单，用街道科员去批量签收，测试越权
    BATCH_IDS_JSON=$(echo "$BATCH_EVENTS" | python3 -c "import sys,json; d=json.load(sys.stdin)['data']; ids=[e['id'] for e in d['list'][:2]]; print(__import__('json').dumps(ids))")
    
    curl -s -X POST $API/events/batch -H "Content-Type: application/json" \
        -d "{\"eventIds\":$BATCH_IDS_JSON,\"operatorId\":\"$WANGQIANG_ID\",\"action\":\"sign\",\"auditRemark\":\"街道科员越权批量测试\"}" \
        | python3 -c "
import sys,json
d=json.load(sys.stdin)['data']
print(f'  批量结果: {d[\"summary\"]}')
print(f'  全部成功? {d[\"allSuccess\"]}')
fail_count = sum(1 for r in d['results'] if not r['success'])
if fail_count == len(d['results']):
    print(f'  ✅ 全部 {len(d[\"results\"])} 条都被拦截，街道科员批量签收被完全阻断')
else:
    print(f'  ❌ 有 {len(d[\"results\"])-fail_count} 条没被拦截！')
for r in d['results'][:3]:
    s='✓' if r['success'] else '✕'
    print(f'    {s} {r[\"event_no\"]}: {r[\"message\"][:50]}')
"
fi

echo ""
echo "9. 批量失败明细持久化验证（SQLite）"
curl -s "$API/batches/recent?limit=3" | python3 -c "
import sys,json
d=json.load(sys.stdin)['data']
print(f'  最近 {len(d)} 条批量记录')
for b in d:
    print(f'    · [{b[\"created_at\"][-8:]}] {b[\"action\"]} by {b[\"operator_name\"]}({b[\"operator_role\"]}) | 共{b[\"total_count\"]}成{b[\"success_count\"]}败{b[\"fail_count\"]}')
"

echo ""
echo "============================================================"
echo "  ✅ 街道科员绕过领导关闭 修复验证完成"
echo "============================================================"
