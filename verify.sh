#!/bin/bash
API="http://localhost:8009/api"

echo ""
echo "============================================================"
echo "  三角色业务闭环快速验证"
echo "============================================================"

echo ""
echo "1. 健康检查"
curl -s $API/health
echo ""

echo ""
echo "2. 用户列表"
USERS=$(curl -s $API/users)
echo "$USERS" | python3 -c "import sys,json; d=json.load(sys.stdin); [print(f'  ✅ {u[\"name\"]} [{u[\"role\"]}] id={u[\"id\"]}') for u in d['data']]"

ZHANGWEI_ID=$(echo "$USERS" | python3 -c "import sys,json; d=json.load(sys.stdin); print([u['id'] for u in d['data'] if u['username']=='zhangwei'][0])")
LINA_ID=$(echo "$USERS" | python3 -c "import sys,json; d=json.load(sys.stdin); print([u['id'] for u in d['data'] if u['username']=='lina'][0])")
WANGQIANG_ID=$(echo "$USERS" | python3 -c "import sys,json; d=json.load(sys.stdin); print([u['id'] for u in d['data'] if u['username']=='wangqiang'][0])")
CHENJING_ID=$(echo "$USERS" | python3 -c "import sys,json; d=json.load(sys.stdin); print([u['id'] for u in d['data'] if u['username']=='chenjing'][0])")
LIUJIANGUO_ID=$(echo "$USERS" | python3 -c "import sys,json; d=json.load(sys.stdin); print([u['id'] for u in d['data'] if u['username']=='liujianguo'][0])")

echo ""
echo "3. 各角色可见队列"
for u in "$ZHANGWEI_ID:community_worker:张伟" "$WANGQIANG_ID:street_clerk:王强" "$LIUJIANGUO_ID:leader:刘建国"; do
    IFS=':' read -r uid role name <<< "$u"
    curl -s "$API/events?role=$role&userId=$uid" | python3 -c "import sys,json; d=json.load(sys.stdin)['data']; print(f'  ✅ {sys.argv[1]} 可见: 总数{d[\"total\"]} | 待签收{d[\"stats\"].get(\"pending_receipt\",0)} | 异常回传{d[\"stats\"].get(\"abnormal_return\",0)} | 签收完成{d[\"stats\"].get(\"receipt_completed\",0)}')" "$name"
done

echo ""
echo "4. 找张伟在异常回传队列的单"
EVENTS=$(curl -s "$API/events?role=community_worker&userId=$ZHANGWEI_ID&status=abnormal_return")
EVENT_ID=$(echo "$EVENTS" | python3 -c "import sys,json; d=json.load(sys.stdin)['data']; print(d['list'][0]['id'] if d['list'] else '')")
if [ -z "$EVENT_ID" ]; then
    EVENTS=$(curl -s "$API/events?role=community_worker&userId=$ZHANGWEI_ID&status=pending_receipt")
    EVENT_ID=$(echo "$EVENTS" | python3 -c "import sys,json; d=json.load(sys.stdin)['data']; print(d['list'][0]['id'] if d['list'] else '')")
    HANDLER_ID=$(echo "$EVENTS" | python3 -c "import sys,json; d=json.load(sys.stdin)['data']; print(d['list'][0]['current_handler_id'])")
    HANDLER_ROLE=$(echo "$EVENTS" | python3 -c "import sys,json; d=json.load(sys.stdin)['data']; print(d['list'][0]['current_handler_role'])")
    echo "  先让当前处理人把单退回..."
    curl -s -X POST $API/events/process -H "Content-Type: application/json" \
        -d "{\"eventId\":\"$EVENT_ID\",\"operatorId\":\"$HANDLER_ID\",\"action\":\"return\",\"returnReason\":\"测试用：附件缺失，需要补正\"}" \
        | python3 -c "import sys,json; d=json.load(sys.stdin); print(f'  退回结果: {d.get(\"message\",\"\")}')"
fi

EVENT_NO=$(curl -s "$API/events/$EVENT_ID" | python3 -c "import sys,json; print(json.load(sys.stdin)['data']['event']['event_no'])")
echo "  ✅ 测试单据: $EVENT_NO (id=$EVENT_ID)"

echo ""
echo "5. 越权测试"
echo "  5.1 街道科员补正提交(应被拦截)"
curl -s -X POST $API/events/process -H "Content-Type: application/json" \
    -d "{\"eventId\":\"$EVENT_ID\",\"operatorId\":\"$WANGQIANG_ID\",\"action\":\"complete\",\"result\":\"越权测试\"}" \
    | python3 -c "import sys,json; d=json.load(sys.stdin); print(f'    {\"✅ 拦截成功\" if \"越权\" in d.get(\"message\",\"\") else \"❌ 未拦截\"}: {d.get(\"message\",\"\")}')"

echo "  5.2 李娜处理张伟的单(应被拦截)"
curl -s -X POST $API/events/process -H "Content-Type: application/json" \
    -d "{\"eventId\":\"$EVENT_ID\",\"operatorId\":\"$LINA_ID\",\"action\":\"complete\",\"result\":\"越权测试\"}" \
    | python3 -c "import sys,json; d=json.load(sys.stdin); print(f'    {\"✅ 拦截成功\" if \"越权\" in d.get(\"message\",\"\") else \"❌ 未拦截\"}: {d.get(\"message\",\"\")}')"

echo "  5.3 社区专干签收(应被拦截)"
curl -s -X POST $API/events/process -H "Content-Type: application/json" \
    -d "{\"eventId\":\"$EVENT_ID\",\"operatorId\":\"$ZHANGWEI_ID\",\"action\":\"sign\"}" \
    | python3 -c "import sys,json; d=json.load(sys.stdin); print(f'    {\"✅ 拦截成功\" if \"越权\" in d.get(\"message\",\"\") else \"❌ 未拦截\"}: {d.get(\"message\",\"\")}')"

echo "  5.4 非当前处理人派单(应被拦截)"
curl -s -X POST $API/events/process -H "Content-Type: application/json" \
    -d "{\"eventId\":\"$EVENT_ID\",\"operatorId\":\"$CHENJING_ID\",\"action\":\"dispatch\",\"targetUserId\":\"$LIUJIANGUO_ID\"}" \
    | python3 -c "import sys,json; d=json.load(sys.stdin); print(f'    {\"✅ 拦截成功\" if \"越权\" in d.get(\"message\",\"\") else \"❌ 未拦截\"}: {d.get(\"message\",\"\")}')"

echo ""
echo "6. 三角色闭环 - Step1: 张伟补正提交"
curl -s -X POST $API/events/process -H "Content-Type: application/json" \
    -d "{\"eventId\":\"$EVENT_ID\",\"operatorId\":\"$ZHANGWEI_ID\",\"action\":\"complete\",\"result\":\"已补充完整附件材料，整改完毕\",\"auditRemark\":\"月底集中处理，请领导复核\"}" \
    | python3 -c "
import sys,json
d=json.load(sys.stdin)
if d['code']==0:
    ev=d['data']
    print(f'  ✅ 补正提交成功: {d[\"message\"]}')
    print(f'     状态: abnormal_return → {ev[\"status\"]}')
    print(f'     当前处理人: {ev[\"current_handler_name\"]}({ev[\"current_handler_role\"]})')
    print(f'     处置结果: {len(ev[\"result\"])}字')
else:
    print(f'  ❌ 失败: {d.get(\"message\",\"\")}')
"

echo ""
echo "7. 三角色闭环 - Step2: 分管领导复核关闭"
curl -s -X POST $API/events/process -H "Content-Type: application/json" \
    -d "{\"eventId\":\"$EVENT_ID\",\"operatorId\":\"$LIUJIANGUO_ID\",\"action\":\"sign\",\"result\":\"复核通过，整改到位\",\"auditRemark\":\"分管领导刘建国复核通过，月底集中处理完成闭环\"}" \
    | python3 -c "
import sys,json
d=json.load(sys.stdin)
if d['code']==0:
    ev=d['data']
    print(f'  ✅ 复核关闭成功: {d[\"message\"]}')
    print(f'     状态: pending_receipt → {ev[\"status\"]}')
    print(f'     审计备注: {ev[\"audit_remark\"][:30]}...')
else:
    print(f'  ❌ 失败: {d.get(\"message\",\"\")}')
"

echo ""
echo "8. 审计轨迹"
curl -s "$API/events/$EVENT_ID" | python3 -c "
import sys,json
d=json.load(sys.stdin)['data']
audits=d['audits']
print(f'  ✅ 共 {len(audits)} 条审计记录')
for log in audits:
    print(f'    · [{log[\"created_at\"]}] {log[\"action\"]} - {log[\"operator_name\"]}({log[\"operator_role\"]}) | {log.get(\"old_status\",\"-\")}→{log.get(\"new_status\",\"-\")}')
"

echo ""
echo "9. 批量操作 & 失败明细"
BATCH_EVENTS=$(curl -s "$API/events?role=street_clerk&userId=$WANGQIANG_ID&status=pending_receipt")
BATCH_IDS=$(echo "$BATCH_EVENTS" | python3 -c "import sys,json; d=json.load(sys.stdin)['data']; ids=[e['id'] for e in d['list'][:3]]; print(json.dumps(ids))")

CHENJING_EVENTS=$(curl -s "$API/events?role=street_clerk&userId=$CHENJING_ID&status=pending_receipt")
CHENJING_EID=$(echo "$CHENJING_EVENTS" | python3 -c "import sys,json; d=json.load(sys.stdin)['data']; print(d['list'][0]['id'] if d['list'] else '')")

if [ -n "$CHENJING_EID" ]; then
    MERGED_IDS=$(python3 -c "import json; a=json.loads('$BATCH_IDS'); a.append('$CHENJING_EID'); print(json.dumps(a))")
else
    MERGED_IDS=$BATCH_IDS
fi

curl -s -X POST $API/events/batch -H "Content-Type: application/json" \
    -d "{\"eventIds\":$MERGED_IDS,\"operatorId\":\"$WANGQIANG_ID\",\"action\":\"sign\",\"auditRemark\":\"月底集中批量测试\"}" \
    | python3 -c "
import sys,json
d=json.load(sys.stdin)['data']
print(f'  ✅ 批量结果: {d[\"summary\"]}')
print(f'     全部成功? {d[\"allSuccess\"]}')
for r in d['results']:
    s='✓' if r['success'] else '✕'
    print(f'     {s} {r[\"event_no\"]}: {r[\"message\"]}')
"

echo ""
echo "10. 最近批量操作记录"
curl -s "$API/batches/recent?limit=3" | python3 -c "
import sys,json
d=json.load(sys.stdin)['data']
print(f'  ✅ 最近 {len(d)} 条批量记录')
for b in d:
    print(f'    · [{b[\"created_at\"]}] {b[\"action\"]} by {b[\"operator_name\"]} | 共{b[\"total_count\"]}成{b[\"success_count\"]}败{b[\"fail_count\"]}')
"

echo ""
echo "============================================================"
echo "  ✅ 快速验证完成"
echo "============================================================"
