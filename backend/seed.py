#!/usr/bin/env python3
"""seed.py - 中医馆复诊记录系统 初始化数据脚本

这个脚本会:
1. 删除旧的 followup.db（可选）
2. 验证后端启动后 seed 是否成功写入（请求健康检查）
3. 模拟一批异常场景（缺材料、逾期、退回补正、状态冲突）用于演示

使用方式:
    python3 seed.py                  # 仅验证后端 seed 数据
    python3 seed.py --reset          # 先删除 DB 再启动后端做全新 seed
    python3 seed.py --scenario demo  # 演示：通过 API 制造异常场景（需后端运行中）

后端默认端口: 8105
前端默认端口: 3105
"""
import argparse
import json
import os
import sys
import urllib.request
import urllib.error

BACKEND = "http://localhost:8105"
DB_PATH = os.path.join(os.path.dirname(__file__), "followup.db")


def http(method, path, data=None):
    url = f"{BACKEND}{path}"
    body = None
    headers = {"Content-Type": "application/json"}
    if data is not None:
        body = json.dumps(data).encode("utf-8")
    req = urllib.request.Request(url, data=body, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        try:
            return json.loads(e.read().decode("utf-8"))
        except Exception:
            return {"code": e.code, "message": str(e), "data": None}


def health_check():
    try:
        r = http("GET", "/api/health")
        return r.get("code") == 0 or r.get("data", {}).get("status") == "ok"
    except Exception as e:
        print(f"  [X] 后端不可达: {e}")
        return False


def print_stat(title, r):
    d = r.get("data") or {}
    print(f"\n=== {title} ===")
    for k, v in d.items():
        if v:
            print(f"  {k}: {v}")


def scenario_demo():
    """通过 API 模拟正常流转 + 故意制造异常场景，测试接口校验。"""
    print("\n🎬 演示场景：通过 API 模拟正常 + 异常流程")

    # 1. 列表
    r = http("GET", "/api/records?role=REGISTRAR&user_id=u_reg_01&page=1&page_size=100")
    items = (r.get("data") or {}).get("items", [])
    print(f"\n[1] 获取复诊登记员可见列表: {len(items)} 条")

    # 2. 找一条 DRAFT，提交
    draft = next((x for x in items if x["record"]["status"] == "DRAFT"), None)
    if draft:
        rid = draft["record"]["id"]
        v = draft["record"]["version"]
        print(f"\n[2] 提交草稿 {rid} (v{v})")
        r = http("POST", f"/api/records/{rid}/action", {
            "action": "SUBMIT",
            "operator_id": "u_reg_01",
            "expected_version": v,
        })
        if r.get("code") == 0:
            print(f"  ✓ 成功: {r['data']}")
        else:
            print(f"  ✗ 拦截: {r.get('message')}")

    # 3. 越权测试：复诊登记员尝试直接审核
    any_pending = next((x for x in items if x["record"]["status"] in ("PENDING_REVIEW", "RESUBMITTED")), None)
    if any_pending:
        rid = any_pending["record"]["id"]
        v = any_pending["record"]["version"]
        print(f"\n[3] 越权测试: 登记员(u_reg_01)尝试审核 {rid}")
        r = http("POST", f"/api/records/{rid}/action", {
            "action": "REVIEW_PASS",
            "operator_id": "u_reg_01",
            "expected_version": v,
        })
        print(f"  预期被拦截: {r.get('message')}")

    # 4. 版本冲突测试（故意传旧版本）
    if any_pending:
        rid = any_pending["record"]["id"]
        print(f"\n[4] 旧版本提交测试: 审核 {rid} 传 v=0")
        r = http("POST", f"/api/records/{rid}/action", {
            "action": "REVIEW_PASS",
            "operator_id": "u_sup_01",
            "expected_version": 0,
        })
        print(f"  预期版本冲突: {r.get('message')}")

    # 5. 正常审核（主管）
    if any_pending:
        rid = any_pending["record"]["id"]
        v = any_pending["record"]["version"]
        print(f"\n[5] 正常审核: 主管(u_sup_01)审核 {rid} (v{v})")
        r = http("POST", f"/api/records/{rid}/action", {
            "action": "REVIEW_PASS",
            "operator_id": "u_sup_01",
            "expected_version": v,
        })
        if r.get("code") == 0:
            print(f"  ✓ 成功: {r['data']}")
        else:
            print(f"  拦截: {r.get('message')}")

    # 6. 批量逾期推进测试
    print(f"\n[6] 批量逾期推进（主任执行）")
    odue = [x for x in items if x["record"]["status"] == "OVERDUE"]
    if odue:
        ids = [x["record"]["id"] for x in odue]
        r = http("POST", "/api/batch/overdue_push", {
            "operator_id": "u_rev_01",
            "record_ids": ids,
        })
        results = (r.get("data") or {}).get("results", [])
        ok = sum(1 for x in results if x["success"])
        print(f"  结果: 成功 {ok}/{len(results)}")
        for x in results:
            if x["success"]:
                print(f"    ✓ {x['record_id']} {x['patient_name']} → {x.get('result')}")
            else:
                print(f"    ✗ {x['record_id']} {x['patient_name']} → 失败: {x.get('error')}")

    # 7. 统计
    r = http("GET", "/api/stats?role=REVIEWER&user_id=u_rev_01")
    print_stat("最终统计（主任视角）", r)


def main():
    ap = argparse.ArgumentParser(description="复诊记录系统 seed 工具")
    ap.add_argument("--reset", action="store_true", help="删除 followup.db 重置数据")
    ap.add_argument("--scenario", default="", help="运行场景: demo/health")
    args = ap.parse_args()

    if args.reset and os.path.exists(DB_PATH):
        print(f"🗑  删除旧 DB: {DB_PATH}")
        os.remove(DB_PATH)
        for suf in ("-wal", "-shm", "-journal"):
            p = DB_PATH + suf
            if os.path.exists(p):
                os.remove(p)

    print(f"🔌 检查后端健康: {BACKEND}")
    ok = health_check()
    if not ok:
        print("\n⚠️  后端未启动，请先执行:")
        print("  cd backend && cargo run")
        print(f"  端口: 8105")
        sys.exit(1)
    print("  ✓ 后端已就绪")

    r = http("GET", "/api/stats?role=REGISTRAR&user_id=u_reg_01")
    print_stat("初始 seed 数据（登记员视角）", r)

    if args.scenario == "demo":
        scenario_demo()

    print("\n🧪 建议测试步骤（按真实值班方式）：")
    print("  1. 正常流转：李登记(u_reg_01) → 王主管(u_sup_01) → 陈主任(u_rev_01) 归档")
    print("  2. 缺材料：草稿提交但少预约材料（预期接口拦截 MISSING_EVIDENCE）")
    print("  3. 退回补正：主管审核→退回，登记员补充后重新提交")
    print("  4. 越权：登记员直接点审核（预期拦截 PERMISSION_DENIED）")
    print("  5. 版本冲突：打开两个详情页，第一个提交后第二个再提交（预期 VERSION_CONFLICT）")
    print("  6. 状态冲突：已归档记录尝试退回（预期 STATUS_CONFLICT）")
    print("  7. 批量逾期推进：陈主任执行，观察跨角色拦截 + 成功条目对比")


if __name__ == "__main__":
    main()
