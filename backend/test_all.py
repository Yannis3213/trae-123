#!/usr/bin/env python3
import requests, json

BASE = "http://localhost:8006/api"

def login(u, p):
    r = requests.post(f"{BASE}/login", json={"username":u,"password":p})
    print(f"登录 {u}:", r.status_code)
    return r.json()["token"]

def h(t): return {"Authorization": f"Bearer {t}"}
def get_list(d):
    if isinstance(d, list): return d
    if isinstance(d, dict): return d.get("data", d)
    return []

t = login("clerk", "123456")
ts = login("supervisor", "123456")
tr = login("reviewer", "123456")

print("\n=== 列表全部(4条+1条新建) ===")
r = requests.get(f"{BASE}/registrations", headers=h(t))
regs = get_list(r.json())
print("列表接口返回类型:", type(r.json()).__name__, "总数:", len(regs))
for reg in regs:
    print(f"  {reg['registration_no']} line={reg['current_line']:12s} "
          f"ev={reg['evidence_count']} ex={reg['has_exception']} "
          f"batch={reg['batch_processed']} ex_reason={(reg.get('exception_reason') or '')[:18]}")

print("\n=== registration 线 ===")
r = requests.get(f"{BASE}/registrations/line/registration", headers=h(t))
d = r.json()
print("总数:", d.get("total", len(get_list(d))))

print("\n=== BM202406001 详情(证据、异常) ===")
rid = [x["id"] for x in regs if x["registration_no"]=="BM202406001"][0]
r = requests.get(f"{BASE}/registrations/{rid}", headers=h(t))
d = r.json()
print("  evidence_count:", d.get("evidence_count"))
print("  has_exception:", d.get("has_exception"))
print("  exception_reason:", d.get("exception_reason"))
efs = d.get("evidence_files")
print("  evidence_files:", type(efs).__name__)
if isinstance(efs, list) and efs:
    for e in efs[:2]: print("   ", e.get("file_name"), e.get("evidence_type"), "异常:", e.get("is_exception"))
elif isinstance(efs, str) and efs:
    print("   ", efs[:120])

print("\n=== BM202406003 详情(批量) ===")
rid3 = [x["id"] for x in regs if x["registration_no"]=="BM202406003"][0]
r = requests.get(f"{BASE}/registrations/{rid3}", headers=h(tr))
d = r.json()
print("  batch_processed:", d.get("batch_processed"))
print("  batch_operation_id:", d.get("batch_operation_id"))
brs = d.get("batch_results")
print("  batch_results 类型:", type(brs).__name__, "数量:", len(brs) if isinstance(brs,list) else 0)
if isinstance(brs, list):
    for br in brs[:2]:
        print("   ", br.get("registration_no"), br.get("success"), br.get("error_message",""))

print("\n=== EvidenceFile API ===")
r = requests.get(f"{BASE}/evidence-files/registration/{rid}", headers=h(t))
efs = get_list(r.json())
print("证据总数:", len(efs))
for e in efs[:3]:
    print(f"  {e.get('file_name','?'):25s} type={e.get('evidence_type','?'):12s} "
          f"异常={e.get('is_exception')} 备注={e.get('exception_note','')}")

print("\n=== BatchOperation API ===")
r = requests.get(f"{BASE}/batch-operations", headers=h(t))
bos = get_list(r.json())
print("批量操作数:", len(bos))
for b in bos:
    print(f"  {b.get('batch_no','?')} action={b.get('action','?'):8s} status={b.get('status','?')} "
          f"成功={b.get('success_count','?')}/{b.get('total_count','?')}")

print("\n=== BatchResult API ===")
r = requests.get(f"{BASE}/batch-results", headers=h(t))
brs = get_list(r.json())
print("批量结果数:", len(brs))

print("\n=== 测试:新建带证据的报名单 ===")
payload = {
    "event_name": "测试羽毛球赛",
    "team_name": "测试队",
    "contact_person": "测试人",
    "contact_phone": "13900139000",
    "venue": "羽毛球馆",
    "due_date": "2026-07-01T00:00:00+08:00",
    "remark": "测试",
    "evidence_files": [
        {"file_name": "报名表.pdf", "file_url": "/tmp/1.pdf", "file_size": 1024, "file_type": "application/pdf", "evidence_type": "registration", "description": "测试报名表"},
        {"file_name": "异常附件.jpg", "file_url": "/tmp/2.jpg", "file_size": 2048, "file_type": "image/jpeg", "evidence_type": "other", "description": "有问题的附件", "is_exception": True, "exception_note": "图片模糊看不清"},
    ],
    "exception_reason": "测试新建异常登记",
    "has_exception": True,
}
r = requests.post(f"{BASE}/registrations", json=payload, headers=h(t))
print("  状态:", r.status_code)
new_reg = r.json()
if r.status_code == 200:
    print("  编号:", new_reg.get("registration_no"))
    print("  evidence_count:", new_reg.get("evidence_count"))
    print("  has_exception:", new_reg.get("has_exception"))
    print("  exception_reason:", new_reg.get("exception_reason"))
else:
    print("  error:", new_reg)

print("\n=== 测试:核验操作带证据(submit_for_archive 对 BM202406002) ===")
rid2 = [x["id"] for x in regs if x["registration_no"]=="BM202406002"][0]
r = requests.post(f"{BASE}/registrations/{rid2}/action", json={
    "action": "submit_for_archive",
    "remark": "主管核验通过",
    "evidence_files": [
        {"file_name": "核验确认书.pdf", "file_url": "/tmp/v.pdf", "file_size": 3000, "file_type": "application/pdf", "evidence_type": "schedule", "description": "核验通过确认书"},
    ],
    "exception_reason": "",
    "has_exception": False,
}, headers=h(ts))
print("  状态:", r.status_code, "msg:", r.json().get("error") or r.json().get("message") or str(r.json())[:80])

print("\n=== 测试:批量归档 ===")
r = requests.get(f"{BASE}/registrations/line/verification", headers=h(tr))
ids_to_batch = [x["id"] for x in get_list(r.json()) if x.get("status") in ("processing",)][:2]
print("  批量处理ID数:", len(ids_to_batch))
if ids_to_batch:
    r = requests.post(f"{BASE}/registrations/batch", json={
        "ids": ids_to_batch,
        "action": "archive",
        "remark": "月底批量归档测试",
        "evidence_files": [
            {"file_name": "批量审批.pdf", "file_url": "/tmp/b.pdf", "file_size": 5000, "file_type": "application/pdf", "evidence_type": "other", "description": "批量审批"},
        ],
    }, headers=h(tr))
    print("  状态:", r.status_code)
    res = r.json()
    print("  batch_no:", res.get("batch_no"))
    print("  成功:", res.get("success_count"), "/", res.get("total_count"))

print("\n所有后端测试完成 ✓")
