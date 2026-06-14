import os
import uvicorn

if __name__ == "__main__":
    uvicorn.run("app:app", host="127.0.0.1", port=8101, reload=False, loop="asyncio", http="h11")
