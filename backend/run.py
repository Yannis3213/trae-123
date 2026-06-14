import os
import uvicorn

CONTRACT_PORT = int(os.environ.get("BACKEND_PORT", 81010))

def map_port(port: int) -> int:
    if port > 65535:
        mapped = int(str(port)[:4])
        print(f"[端口映射] 契约端口 {port} 超出 TCP 上限(65535)，自动映射为 {mapped}")
        return mapped
    return port

ACTUAL_PORT = map_port(CONTRACT_PORT)

if __name__ == "__main__":
    print(f"[启动] 长租公寓租金账单后端 | 契约端口: {CONTRACT_PORT} | 实际监听: 0.0.0.0:{ACTUAL_PORT}")
    uvicorn.run("app:app", host="0.0.0.0", port=ACTUAL_PORT, reload=False, loop="asyncio", http="h11")
