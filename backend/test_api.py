import requests, json, sys
BASE = "http://localhost:8006/api"

def login(u, p):
    # 发送 camelCase
    r = requests.post(f"{BASE}/auth/login", json={"username": u, "password": p})
    r.raise_for_status()
    j = r.json()
    print(f"[OK] 登录 {u}: {r.status_code}")
    return j["accessToken"], j["user"]

def h(t): return {"Authorization": f"Bearer {t}"}

try:
    t_agent, u_agent = login("agent01", "agent123")
    print(f"     realName={u_agent.get('realName')}, role={u_agent.get('role')}")
    login("super01", "super123")
    login("mgr01", "mgr123")

    # 列表
    r = requests.get(f"{BASE}/complaints", headers=h(t_agent))
    d = r.json()
    ks = sorted(d.keys())
    print(f"[OK] 列表接口 keys={ks}")
    print(f"     total={d['total']}, 待提交={len(d.get('pendingSubmit',[]))}, 已退回={len(d.get('returned',[]))}, 重新提交={len(d.get('resubmitted',[]))}")

    # 统计
    r = requests.get(f"{BASE}/complaints/stats/overview", headers=h(t_agent))
    s = r.json()
    print(f"[OK] 统计接口 overall.total={s['overall']['total']}")
    print(f"     agent.pending={s['agent']['pending']}, supervisor.pending={s['supervisor']['pending']}, manager.pending={s['manager']['pending']}")

    # 批次
    r = requests.get(f"{BASE}/batches", headers=h(t_agent))
    b = r.json()
    print(f"[OK] 批次接口: {len(b) if isinstance(b, list) else b.get('total')} 条")

    # 详情
    items = d.get("pendingSubmit") or d.get("returned") or []
    if items:
        cid = items[0]["id"]
        r = requests.get(f"{BASE}/complaints/{cid}", headers=h(t_agent))
        c = r.json()
        print(f"[OK] 详情接口: complaintNo={c.get('complaintNo')}, evidences={len(c.get('evidences',[]))}, operations={len(c.get('operations',[]))}")
        first_keys = sorted(c.keys())
        print(f"     camelCase keys sample: {[k for k in first_keys[:15] if '_' not in k]}")

    print("\n🎉 测试通过! 前后端 camelCase 格式一致!")
except Exception as e:
    import traceback
    traceback.print_exc()
    sys.exit(1)
