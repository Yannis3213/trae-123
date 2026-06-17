#!/usr/bin/env python3
import subprocess
import time
import sys
import os
import signal

BASE_DIR = "/Users/kuzhiluoya/Desktop/zqzl/yannis3213/trae-123-9"
BACKEND_DIR = os.path.join(BASE_DIR, "backend")
FRONTEND_DIR = os.path.join(BASE_DIR, "frontend")
PYTHON = os.path.join(BACKEND_DIR, "venv", "bin", "python")

def run_command(cmd, cwd=None, timeout=None):
    print(f"\n$ {cmd}")
    try:
        result = subprocess.run(cmd, shell=True, cwd=cwd, capture_output=True, text=True, timeout=timeout)
        if result.stdout:
            print(result.stdout)
        if result.stderr:
            print(result.stderr, file=sys.stderr)
        return result.returncode
    except subprocess.TimeoutExpired:
        print(f"⏰ 命令超时: {cmd}")
        return -1

def main():
    print("=" * 70)
    print("中医馆药材验收单系统 - 完整验证流程")
    print("=" * 70)
    
    # 1. 清理旧进程
    print("\n🧹 步骤1: 清理旧进程和旧数据库")
    run_command("pkill -f 'python main.py' 2>/dev/null; pkill -f 'vite' 2>/dev/null; sleep 2")
    
    if os.path.exists(os.path.join(BACKEND_DIR, "tcm_acceptance.db")):
        os.remove(os.path.join(BACKEND_DIR, "tcm_acceptance.db"))
        print("  ✅ 旧数据库已删除")
    
    # 2. 重新初始化数据库
    print("\n🗄️  步骤2: 重新初始化数据库")
    rc = run_command(f"{PYTHON} init_db.py", cwd=BACKEND_DIR)
    if rc != 0:
        print("❌ 数据库初始化失败")
        return 1
    
    # 3. 启动后端服务器
    print("\n🚀 步骤3: 启动后端服务器 (端口 8009)")
    backend_proc = subprocess.Popen(
        f"{PYTHON} main.py",
        shell=True,
        cwd=BACKEND_DIR,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        preexec_fn=os.setsid
    )
    print(f"  后端进程 PID: {backend_proc.pid}")
    
    # 等待后端启动
    print("  ⏳ 等待后端启动...")
    time.sleep(5)
    
    # 检查后端是否正常
    import urllib.request
    try:
        with urllib.request.urlopen("http://127.0.0.1:8009/api/users", timeout=3) as resp:
            if resp.status == 200:
                print("  ✅ 后端启动成功")
            else:
                print(f"❌ 后端响应异常: {resp.status}")
                os.killpg(os.getpgid(backend_proc.pid), signal.SIGTERM)
                return 1
    except Exception as e:
        print(f"❌ 后端连接失败: {e}")
        stdout, stderr = backend_proc.communicate()
        print(stdout.decode())
        print(stderr.decode())
        os.killpg(os.getpgid(backend_proc.pid), signal.SIGTERM)
        return 1
    
    # 4. 运行 API 测试
    print("\n🧪 步骤4: 运行 API 功能测试")
    rc = run_command(f"{PYTHON} test_api.py", cwd=BASE_DIR)
    
    # 5. 启动前端开发服务器
    print("\n🌐 步骤5: 启动前端开发服务器 (端口 3009)")
    frontend_proc = subprocess.Popen(
        "npm run dev",
        shell=True,
        cwd=FRONTEND_DIR,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        preexec_fn=os.setsid
    )
    print(f"  前端进程 PID: {frontend_proc.pid}")
    
    print("  ⏳ 等待前端启动...")
    time.sleep(8)
    
    # 检查前端是否正常
    try:
        with urllib.request.urlopen("http://127.0.0.1:3009", timeout=3) as resp:
            if resp.status == 200:
                print("  ✅ 前端启动成功")
            else:
                print(f"⚠️  前端响应状态: {resp.status}")
    except Exception as e:
        print(f"⚠️  前端连接检查: {e} (可能仍在启动中)")
    
    print("\n" + "=" * 70)
    print("🎉 系统启动完成！")
    print("=" * 70)
    print(f"  后端地址: http://localhost:8009")
    print(f"  前端地址: http://localhost:3009")
    print(f"  后端 PID: {backend_proc.pid}")
    print(f"  前端 PID: {frontend_proc.pid}")
    print("\n📋 演示账号:")
    print("  - 接诊助理:     assistant / 123456")
    print("  - 坐诊医师:     doctor    / 123456")
    print("  - 药材验收登记员: register  / 123456")
    print("  - 药材验收审核主管: auditor   / 123456")
    print("  - 中医馆复核负责人: reviewer  / 123456")
    print("  - 药房管理员:    pharmacy   / 123456")
    print("\n" + "=" * 70)
    print("⚠️  注意: 此脚本运行结束后，前后端进程将继续在后台运行")
    print("   如需停止，请执行: pkill -f 'python main.py' && pkill -f 'vite'")
    print("=" * 70)
    
    return rc

if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        print("\n\n⏹️  用户中断")
        sys.exit(0)
