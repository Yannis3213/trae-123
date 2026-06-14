#!/bin/bash

echo "=== Test 1: 正常上传附件（核验节点-王审核-订单1）==="
curl -s -X POST 'http://127.0.0.1:8105/api/orders/1/attachments' \
  -H 'X-Role: auditor' \
  -H 'X-User-Id: 3' \
  -H 'X-User-Name: 王审核' \
  -H 'Content-Type: application/json' \
  -d '{"fileName": "测试附件.pdf", "fileUrl": "#", "category": "other", "remark": "测试上传", "version": 1}' \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print('成功:', d.get('success'), '| 消息:', d.get('message'), '| 类型:', d.get('type'), '| 新版本:', d.get('data',{}).get('version'))"

echo ""
echo "=== Test 2: 越权上传附件（王审核操作赵审核的单-订单7）==="
curl -s -X POST 'http://127.0.0.1:8105/api/orders/7/attachments' \
  -H 'X-Role: auditor' \
  -H 'X-User-Id: 3' \
  -H 'X-User-Name: 王审核' \
  -H 'Content-Type: application/json' \
  -d '{"fileName": "越权测试.pdf", "fileUrl": "#", "category": "other", "version": 1}' \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print('成功:', d.get('success'), '| 类型:', d.get('type'), '| 消息:', d.get('message'))"

echo ""
echo "=== Test 3: 旧版本上传附件（version=0 触发冲突）==="
curl -s -X POST 'http://127.0.0.1:8105/api/orders/1/attachments' \
  -H 'X-Role: auditor' \
  -H 'X-User-Id: 3' \
  -H 'X-User-Name: 王审核' \
  -H 'Content-Type: application/json' \
  -d '{"fileName": "旧版本测试.pdf", "fileUrl": "#", "category": "other", "version": 0}' \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print('成功:', d.get('success'), '| 类型:', d.get('type'), '| 消息:', d.get('message'))"

echo ""
echo "=== Test 4: 角色不匹配（登记员在核验节点上传附件）==="
curl -s -X POST 'http://127.0.0.1:8105/api/orders/1/attachments' \
  -H 'X-Role: registrar' \
  -H 'X-User-Id: 1' \
  -H 'X-User-Name: 张登记' \
  -H 'Content-Type: application/json' \
  -d '{"fileName": "角色越权.pdf", "fileUrl": "#", "category": "other", "version": 2}' \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print('成功:', d.get('success'), '| 类型:', d.get('type'), '| 消息:', d.get('message'))"

echo ""
echo "=== Test 5: 正常添加备注（核验节点-王审核-订单1）==="
curl -s -X POST 'http://127.0.0.1:8105/api/orders/1/notes' \
  -H 'X-Role: auditor' \
  -H 'X-User-Id: 3' \
  -H 'X-User-Name: 王审核' \
  -H 'Content-Type: application/json' \
  -d '{"content": "测试备注内容", "noteType": "general", "version": 2}' \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print('成功:', d.get('success'), '| 类型:', d.get('type'), '| 新版本:', d.get('data',{}).get('version'))"

echo ""
echo "=== Test 6: 越权添加备注（登记员在核验节点加备注）==="
curl -s -X POST 'http://127.0.0.1:8105/api/orders/1/notes' \
  -H 'X-Role: registrar' \
  -H 'X-User-Id: 1' \
  -H 'X-User-Name: 张登记' \
  -H 'Content-Type: application/json' \
  -d '{"content": "越权备注", "noteType": "general", "version": 3}' \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print('成功:', d.get('success'), '| 类型:', d.get('type'), '| 消息:', d.get('message'))"

echo ""
echo "=== Test 7: 已归档订单禁止操作（订单5）==="
curl -s -X POST 'http://127.0.0.1:8105/api/orders/5/attachments' \
  -H 'X-Role: reviewer' \
  -H 'X-User-Id: 5' \
  -H 'X-User-Name: 钱复核' \
  -H 'Content-Type: application/json' \
  -d '{"fileName": "归档后测试.pdf", "fileUrl": "#", "category": "other", "version": 3}' \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print('成功:', d.get('success'), '| 类型:', d.get('type'), '| 消息:', d.get('message'))"

echo ""
echo "=== Test 8: 删除附件越权测试（登记员删核验节点的附件）==="
curl -s -X DELETE 'http://127.0.0.1:8105/api/orders/1/attachments/1' \
  -H 'X-Role: registrar' \
  -H 'X-User-Id: 1' \
  -H 'X-User-Name: 张登记' \
  -H 'Content-Type: application/json' \
  -d '{"version": 3}' \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print('成功:', d.get('success'), '| 类型:', d.get('type'), '| 消息:', d.get('message'))"

echo ""
echo "=== Test 9: 验证失败不落库（失败后附件数量不变）==="
echo "查询订单1当前附件数和版本号："
curl -s 'http://127.0.0.1:8105/api/orders/1' \
  -H 'X-Role: auditor' \
  -H 'X-User-Id: 3' \
  -H 'X-User-Name: 王审核' \
  | python3 -c "import sys,json; d=json.load(sys.stdin)['data']; print('版本:', d['version'], '| 附件数:', len(d['attachments']), '| 备注数:', len(d['auditNotes']), '| 处理记录数:', len(d['processRecords']))"
