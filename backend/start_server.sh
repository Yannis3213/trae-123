#!/bin/bash
cd "$(dirname "$0")"

echo "=== Starting Backend Server ==="
echo "Time: $(date)"

# Remove old database and logs
rm -f data/app.db
rm -f server.log server.pid

echo "Building server..."
go build -o server main.go
if [ $? -ne 0 ]; then
    echo "Build failed"
    exit 1
fi
echo "Build successful"

echo "Starting server on port 8105..."
./server > server.log 2>&1 &
echo $! > server.pid

sleep 3

echo ""
echo "=== Server Log ==="
cat server.log

echo ""
echo "=== Testing Health Endpoint ==="
curl -s http://localhost:8105/api/health

echo ""
echo "=== Testing Statistics Endpoint ==="
curl -s -H "X-Role: personnel" -H "X-User-Id: user_001" -H "X-User-Name: test" http://localhost:8105/api/statistics

echo ""
echo "=== Server PID: $(cat server.pid) ==="
ps aux | grep "./server" | grep -v grep

echo ""
echo "=== Done ==="
