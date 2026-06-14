import os
import uvicorn

PORT = int(os.environ.get("BACKEND_PORT", 8101))

if __name__ == "__main__":
    print(f"[启动] 长租公寓租金账单后端 | 监听: 0.0.0.0:{PORT}")
    uvicorn.run("app:app", host="0.0.0.0", port=PORT, reload=False, loop="asyncio", http="h11")
