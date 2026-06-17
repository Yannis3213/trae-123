#!/bin/bash
set -e
TOKEN=$(curl -s -X POST http://localhost:8006/api/login \
  -H "Content-Type: application/json" \
  -d '{"username":"clerk","password":"123456"}' \
  | python3 -c "import sys,json; print(json.load(sys.stdin).get('token',''))")
echo "Token: ${TOKEN:0:30}..."

echo ""
echo "=== 按业务线查询 registration ==="
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:8006/api/registrations/line/registration" \
  | python3 -m json.tool | head -60

echo ""
echo "=== 详情 BM202406001（证据、批量结果） ==="
# 先找到 id
ID=$(curl -s -H "Authorization: Bearer $TOKEN" "http://localhost:8006/api/registrations" \
  | python3 -c "import sys,json; [print(r['id']) for r in json.load(sys.stdin) if r['registration_no']=='BM202406001']")
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:8006/api/registrations/$ID" \
  | python3 -m json.tool | head -100

echo ""
echo "=== evidence-files API ==="
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:8006/api/evidence-files/registration/$ID" \
  | python3 -m json.tool

echo ""
echo "=== batch-operations API ==="
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:8006/api/batch-operations" \
  | python3 -m json.tool

echo ""
echo "=== batch-results API ==="
curl -s -H "Authorization: Bearer $TOKEN" \
  "http://localhost:8006/api/batch-results" \
  | python3 -m json.tool
