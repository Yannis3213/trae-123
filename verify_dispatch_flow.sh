#!/bin/bash
API="http://localhost:8009/api"

echo ""
echo "============================================================"
echo "  街道科员处置→领导复核流转 验证脚本"
echo "============================================================"

USERS=$(curl -s $API/users)
ZHANGWEI_ID=$(echo "$USERS" | python3 -c "import sys,json; d=json.load(sys.stdin); print([u['id'] for u in d['data'] if u['username']=='zhangwei'][0])")
WANGQIANG_ID=$(echo "$USERS" | python3 -c "import sys,json; d=json.load(sys.stdin); print([u['id'] for u in d['data'] if u['username']=='wangqiang'][0])")
CHENJING_ID=$(echo "$USERS" | python3 -c "import sys,json; d=json.load(sys.stdin); print([u['id'] for u in d['data'] if u['username']=='chenjing'][0])")
LIUJIANGUO_ID=$(echo "$USERS" | python3 -c "import sys,json; d=json.load(sys.stdin); print([u['id'] for u in d['data'] if u['username']=='liujianguo'][0])")

echo ""
echo "1. 找王强队列里：1张未处置(无result)+1张已处置(有result)的待签收单"
# 找王强队列里的所有待签收
EVENTS=$(curl -s "$API/events?role=street_clerk&userId=$WANGQIANG_ID&status=pending_receipt")
EV_IDS=$(echo "$EVENTS" | python3 -c "
import sys,json
d=json.load(sys.stdin)['data']['list']
# 一张有处置结果，一张没有
with_result = [e for e in d if e.get('result') and e['result'].strip()]
no_result = [e for e in d if not e.get('result') or not e['result'].strip()]
selected = []
if no_result: selected.append(no_result[0])
if with_result: selected.append(with_result[0])
if len(selected)<2:
    # 不够就补
    for e in d:
        if e['id'] not in [s['id'] for s in selected]:
            selected.append(e)
            if len(selected)>=2: break
for e in selected:
    has='已处置' if (e.get('result') and e['result'].strip()) else '未处置'
    print(f'  · {e[\"event_no\"]} [{has}] id={e[\"id\"]}')
import json
print(json.dumps([e['id'] for e in selected[:2]]))
" | tail -1)

# 分开两张单
EV1_ID=$(echo "$EV_IDS" | python3 -c "import sys,json; print(json.load(sys.stdin)[0])")
EV2_ID=$(echo "$EV_IDS" | python3 -c "import sys,json; print(json.load(sys.stdin)[1])")
EV1_NO=$(curl -s "$API/events/$EV1_ID" | python3 -c "import sys,json; print(json.load(sys.stdin)['data']['event']['event_no'])")
EV2_NO=$(curl -s "$API/events/$EV2_ID" | python3 -c "import sys,json; print(json.load(sys.stdin)['data']['event']['event_no'])")

echo ""
echo "2. 单A（$EV1_NO）：未处置 → 尝试派给领导（应被拦截：无处置结果不能直接报领导）"
curl -s -X POST $API/events/process -H "Content-Type: application/json" \
    -d "{\"eventId\":\"$EV1_ID\",\"operatorId\":\"$WANGQIANG_ID\",\"action\":\"dispatch\",\"targetUserId\":\"$LIUJIANGUO_ID\"}" \
    | python3 -c "
import sys,json
d=json.load(sys.stdin)
msg=d.get('message','')
if '流转限制' in msg and '尚未填写处置结果' in msg:
    print(f'  ✅ 拦截成功: {msg}')
else:
    print(f'  ❌ 未拦截! code={d[\"code\"]} msg={msg}')
"

echo ""
echo "3. 单A：先派给社区专干张伟补正（应成功）"
curl -s -X POST $API/events/process -H "Content-Type: application/json" \
    -d "{\"eventId\":\"$EV1_ID\",\"operatorId\":\"$WANGQIANG_ID\",\"action\":\"dispatch\",\"targetUserId\":\"$ZHANGWEI_ID\",\"auditRemark\":\"附件缺失，退回社区专干补正\"}" \
    | python3 -c "
import sys,json
d=json.load(sys.stdin)
if d['code']==0:
    ev=d['data']
    print(f'  ✅ 派单给社区专干成功')
    print(f'     状态: {ev[\"status\"]}')
    print(f'     当前处理人: {ev[\"current_handler_name\"]}({ev[\"current_handler_role\"]})')
else:
    print(f'  ❌ 失败: {d.get(\"message\",\"\")}')
"

echo ""
echo "4. 单A：张伟补正提交后 → 自动派给领导（验证流转）"
curl -s -X POST $API/events/process -H "Content-Type: application/json" \
    -d "{\"eventId\":\"$EV1_ID\",\"operatorId\":\"$ZHANGWEI_ID\",\"action\":\"complete\",\"result\":\"已补正：现场照片5张+整改通知书+居民签字+复查记录，整改到位\",\"auditRemark\":\"月底集中处理，补正后请领导复核\"}" \
    | python3 -c "
import sys,json
d=json.load(sys.stdin)
if d['code']==0:
    ev=d['data']
    print(f'  ✅ 补正提交成功')
    print(f'     自动流转给: {ev[\"current_handler_name\"]}({ev[\"current_handler_role\"]})')
    assert ev['current_handler_role']=='leader', '没有自动派给领导!'
    print(f'     ✅ 自动流转给分管领导验证通过')
else:
    print(f'  ❌ 失败: {d.get(\"message\",\"\")}')
"

echo ""
echo "5. 单B（$EV2_NO）：已处置有result → 尝试派给社区专干张伟（应被拦截：有处置结果必须报领导复核不能绕回）"
EV2_RESULT=$(curl -s "$API/events/$EV2_ID" | python3 -c "import sys,json; e=json.load(sys.stdin)['data']['event']; print(e.get('result','')[:20])")
# 如果EV2本身没有result，先给它写一个result模拟已处置
if [ -z "$EV2_RESULT" ]; then
    echo "  单B无处置结果，先模拟完成处置（写入result但不派单）"
    curl -s -X POST $API/events/process -H "Content-Type: application/json" \
        -d "{\"eventId\":\"$EV2_ID\",\"operatorId\":\"$WANGQIANG_ID\",\"action\":\"dispatch\",\"targetUserId\":\"$ZHANGWEI_ID\"}" > /dev/null 2>&1
    # 张伟补正给回
    curl -s -X POST $API/events/process -H "Content-Type: application/json" \
        -d "{\"eventId\":\"$EV2_ID\",\"operatorId\":\"$ZHANGWEI_ID\",\"action\":\"complete\",\"result\":\"已补正：现场处置完毕+整改材料齐全\"}" > /dev/null 2>&1
    # 现在又在领导那了，找一张在王强那的有result的
    # 换一张：找一张王强队列里的有result的
    ALT_EV=$(curl -s "$API/events?role=street_clerk&userId=$WANGQIANG_ID&status=pending_receipt" | python3 -c "
import sys,json
d=json.load(sys.stdin)['data']['list']
for e in d:
    if e.get('result') and e['result'].strip():
        print(e['id'])
        exit()
# 没有就打印第一张
print(d[0]['id'] if d else '')
")
    if [ -n "$ALT_EV" ] && [ "$ALT_EV" != "$EV2_ID" ]; then
        EV2_ID=$ALT_EV
        EV2_NO=$(curl -s "$API/events/$EV2_ID" | python3 -c "import sys,json; print(json.load(sys.stdin)['data']['event']['event_no'])")
        echo "  更换测试单为: $EV2_NO"
    fi
fi

curl -s -X POST $API/events/process -H "Content-Type: application/json" \
    -d "{\"eventId\":\"$EV2_ID\",\"operatorId\":\"$WANGQIANG_ID\",\"action\":\"dispatch\",\"targetUserId\":\"$ZHANGWEI_ID\"}" \
    | python3 -c "
import sys,json
d=json.load(sys.stdin)
msg=d.get('message','')
if '流转限制' in msg and ('绕开复核' in msg or '已有处置结果' in msg):
    print(f'  ✅ 拦截成功: {msg}')
else:
    print(f'  ❌ 未拦截! code={d[\"code\"]} msg={msg}')
"

echo ""
echo "6. 单B：尝试派给另一个街道科员陈静（应被拦截：禁止同角色内部流转绕开复核）"
curl -s -X POST $API/events/process -H "Content-Type: application/json" \
    -d "{\"eventId\":\"$EV2_ID\",\"operatorId\":\"$WANGQIANG_ID\",\"action\":\"dispatch\",\"targetUserId\":\"$CHENJING_ID\"}" \
    | python3 -c "
import sys,json
d=json.load(sys.stdin)
msg=d.get('message','')
if '流转限制' in msg and '其他街道科员' in msg:
    print(f'  ✅ 拦截成功: {msg}')
else:
    print(f'  ❌ 未拦截! code={d[\"code\"]} msg={msg}')
"

echo ""
echo "7. 单B：派给分管领导刘建国（应成功）"
curl -s -X POST $API/events/process -H "Content-Type: application/json" \
    -d "{\"eventId\":\"$EV2_ID\",\"operatorId\":\"$WANGQIANG_ID\",\"action\":\"dispatch\",\"targetUserId\":\"$LIUJIANGUO_ID\",\"auditRemark\":\"已完成现场处置，报送刘建国领导复核关闭\"}" \
    | python3 -c "
import sys,json
d=json.load(sys.stdin)
if d['code']==0:
    ev=d['data']
    print(f'  ✅ 派单给领导成功')
    print(f'     状态: {ev[\"status\"]}')
    print(f'     当前处理人: {ev[\"current_handler_name\"]}({ev[\"current_handler_role\"]})')
else:
    print(f'  ❌ 失败: {d.get(\"message\",\"\")}')
"

echo ""
echo "8. 验证：两张单A、单B现在都在领导待签收队列中"
curl -s "$API/events?role=leader&userId=$LIUJIANGUO_ID&status=pending_receipt" | python3 -c "
import sys,json
d=json.load(sys.stdin)['data']
ids_in_queue = [e['id'] for e in d['list']]
ev1_in = '$EV1_ID' in ids_in_queue
ev2_in = '$EV2_ID' in ids_in_queue
print(f'  领导待签收队列共 {len(d[\"list\"])} 张')
if ev1_in and ev2_in:
    print('  ✅ 两张测试单均已在领导待签收队列')
else:
    print(f'  ❌ 异常: 单A在={ev1_in}, 单B在={ev2_in}')
"

echo ""
echo "9. SQLite 审计轨迹：派单/补正 目标处理人字段验证"
curl -s "$API/events/$EV2_ID" | python3 -c "
import sys,json
d=json.load(sys.stdin)['data']
audits = d['audits']
print(f'  本单共 {len(audits)} 条审计记录')
has_target = False
for log in audits:
    tgt = log.get('target_handler_id','') or ''
    tgt_role = log.get('target_handler_role','') or ''
    if tgt:
        has_target = True
        print(f'    · 有目标处理人: 动作={log[\"action\"]} 目标={log.get(\"target_handler_name\",\"\")}({tgt_role})')
if has_target:
    print('  ✅ 审计轨迹目标处理人字段已正确持久化')
else:
    print('  ❌ 审计轨迹未找到目标处理人')
"

echo ""
echo "10. 领导复核关闭单B"
curl -s -X POST $API/events/process -H "Content-Type: application/json" \
    -d "{\"eventId\":\"$EV2_ID\",\"operatorId\":\"$LIUJIANGUO_ID\",\"action\":\"sign\",\"result\":\"复核通过，整改到位，材料齐全，同意月底集中闭环\",\"auditRemark\":\"刘建国复核通过，闭环处理\"}" \
    | python3 -c "
import sys,json
d=json.load(sys.stdin)
if d['code']==0:
    ev=d['data']
    print(f'  ✅ 领导复核关闭成功')
    print(f'     状态: {ev[\"status\"]}')
    print(f'     审计备注: {ev[\"audit_remark\"][:30]}...')
else:
    print(f'  ❌ 失败: {d.get(\"message\",\"\")}')
"

echo ""
echo "11. 批量测试：王强尝试批量派给陈静（同角色），应全被拦截并写入失败明细"
# 找王强队列里3张单
BATCH_EVENTS=$(curl -s "$API/events?role=street_clerk&userId=$WANGQIANG_ID&status=pending_receipt")
BATCH_IDS=$(echo "$BATCH_EVENTS" | python3 -c "import sys,json; d=json.load(sys.stdin)['data']; print(__import__('json').dumps([e['id'] for e in d['list'][:3]]))")

BATCH_COUNT=$(echo "$BATCH_IDS" | python3 -c "import sys,json; print(len(json.load(sys.stdin)))")
if [ "$BATCH_COUNT" -gt "0" ]; then
    # 模拟批量 dispatch 到陈静（同角色街道科员）
    # 注意：batch接口目前只支持 sign/return/complete，所以我们这里直接用循环调用
    echo "  (注：batch接口只支持sign/return/complete，这里用dispatch循环模拟批量场景)"
    FAIL_COUNT=0
    for eid in $(echo "$BATCH_IDS" | python3 -c "import sys,json; [print(x) for x in json.load(sys.stdin)]"); do
        R=$(curl -s -X POST $API/events/process -H "Content-Type: application/json" \
            -d "{\"eventId\":\"$eid\",\"operatorId\":\"$WANGQIANG_ID\",\"action\":\"dispatch\",\"targetUserId\":\"$CHENJING_ID\"}")
        MSG=$(echo "$R" | python3 -c "import sys,json; print(json.load(sys.stdin).get('message',''))")
        if echo "$MSG" | grep -q "其他街道科员"; then
            FAIL_COUNT=$((FAIL_COUNT+1))
        fi
    done
    echo "  共测试 $BATCH_COUNT 张单，$FAIL_COUNT 张被同角色流转规则拦截"
    if [ "$FAIL_COUNT" = "$BATCH_COUNT" ]; then
        echo "  ✅ 全部被拦截，同角色内部流转绕过复核被彻底禁止"
    fi
fi

echo ""
echo "12. 最近批量操作记录（验证目标处理人持久化）"
curl -s "$API/batches/recent?limit=3" | python3 -c "
import sys,json
d=json.load(sys.stdin)['data']
print(f'  共 {len(d)} 条批量记录')
for b in d:
    print(f'    · [{b[\"created_at\"][-8:]}] {b[\"action\"]} by {b[\"operator_name\"]}({b[\"operator_role\"]}) | 成{b[\"success_count\"]}败{b[\"fail_count\"]}')
"

echo ""
echo "============================================================"
echo "  ✅ 街道科员处置→领导复核流转 验证完成"
echo "============================================================"
