import urllib.request
import urllib.error
import json

BASE_URL = "http://localhost:8005"

def login():
    data = json.dumps({"username": "prodmanager", "password": "123456"}).encode()
    req = urllib.request.Request(f"{BASE_URL}/api/auth/login", data=data, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req) as resp:
        return json.loads(resp.read())["token"]

def get(url, token):
    req = urllib.request.Request(url, headers={"Authorization": f"Bearer {token}"})
    with urllib.request.urlopen(req) as resp:
        return json.loads(resp.read())

def post(url, token, body):
    data = json.dumps(body).encode()
    req = urllib.request.Request(url, data=data, headers={
        "Content-Type": "application/json",
        "Authorization": f"Bearer {token}"
    })
    with urllib.request.urlopen(req) as resp:
        return json.loads(resp.read())

def main():
    token = login()
    print("✅ 登录成功")
    print()

    import_records = get(f"{BASE_URL}/api/import-records", token)
    batch1 = [r for r in import_records if "BATCH20260619001" in r["batchNo"]][0]
    print(f"批次一: {batch1['batchNo']}")
    print(f"  总计: {batch1['totalCount']}, 成功: {batch1['successCount']}, 失败: {batch1['failureCount']}")

    detail = get(f"{BASE_URL}/api/import-records/{batch1['id']}", token)
    failed = [d for d in detail["details"] if not d["success"]]
    print(f"  失败项数: {len(failed)}")
    for d in failed:
        print(f"    - 行{d['rowIndex']} {d['orderNo']}: {d['errorMessage']} (detailId: {d['id'][:8]}...)")
    print()

    detail2 = [d for d in failed if d["orderNo"] == "PS20260619002"][0]
    print(f"对 PS20260619002 执行带补正的重试...")
    print(f"  detailId: {detail2['id']}")
    print()

    corrections = [{
        "detailId": detail2["id"],
        "loadingDetail": "冷链车京B·66666装车05:45（测试补正）",
        "signDetail": "门店签收：测试员10:00（测试补正）",
        "differenceNote": "测试补正：覆盖核验失败单据，状态回流",
        "auditRemark": "测试：重试补正覆盖，指定李娜为处理人",
        "currentHandler": "李娜"
    }]

    result = post(f"{BASE_URL}/api/import-records/{batch1['id']}/retry", token, {"corrections": corrections})
    print(f"新批次: {result['record']['batchNo']}")
    print(f"结果: 成功{result['record']['successCount']}, 失败{result['record']['failureCount']}")
    print()

    for d in result["details"]:
        status = "✅成功" if d["success"] else "❌失败"
        print(f"  {status} {d['orderNo']}: {d['resultType']}")
        if not d["success"]:
            print(f"       原因: {d['errorMessage']}")
        if d.get("rawRowData"):
            raw = json.loads(d["rawRowData"])
            print(f"       补正后处理人: {raw.get('currentHandler', '-')}")
            print(f"       补正后配送装车: {raw.get('loadingDetail', '-')[:40]}")
    print()

    order2_id = None
    for d in result["details"]:
        if d["orderNo"] == "PS20260619002" and d["deliveryId"]:
            order2_id = d["deliveryId"]
            break

    if order2_id:
        print("验证覆盖后的单据状态:")
        order_detail = get(f"{BASE_URL}/api/delivery-orders/{order2_id}", token)
        order = order_detail["order"]
        print(f"  订单号: {order['orderNo']}")
        print(f"  状态: {order['status']} (预期: 待核验)")
        print(f"  当前处理人: {order['currentHandler']} (预期: 李娜)")
        print(f"  版本号: {order['version']} (预期: 4)")
        print(f"  配送装车: {order['loadingDetail'][:50]}...")
        print(f"  差异反馈: {order['differenceNote'][:40]}...")
        print(f"  审计备注: {order['auditRemark'][:40]}...")

        trails = order_detail["auditTrails"]
        retry_cover_trails = [t for t in trails if "重试导入覆盖" in t["action"]]
        print(f"  重试覆盖审计轨迹: {len(retry_cover_trails)} 条")
        for t in retry_cover_trails:
            print(f"    - {t['action']}: {t['oldStatus']} → {t['newStatus']}")
            if "含补正数据" in t["remark"]:
                print(f"      ✅ 备注含「含补正数据」标记")

        print()
        all_ok = True
        checks = [
            ("状态=待核验", order["status"] == "待核验"),
            ("处理人=李娜", order["currentHandler"] == "李娜"),
            ("版本=4", order["version"] == 4),
            ("配送装车含测试补正", "测试补正" in order["loadingDetail"]),
            ("审计轨迹含补正标记", any("含补正数据" in t["remark"] for t in retry_cover_trails)),
            ("审计 oldStatus=核验失败", any(t["oldStatus"] == "核验失败" for t in retry_cover_trails)),
            ("审计 newStatus=待核验", any(t["newStatus"] == "待核验" for t in retry_cover_trails)),
        ]
        for name, ok in checks:
            status = "✅" if ok else "❌"
            if not ok:
                all_ok = False
            print(f"  {status} {name}")

        print()
        if all_ok:
            print("🎉 覆盖重试补正 + 状态回流 + 审计轨迹 全部验证通过！")
        else:
            print("❌ 验证失败")
    else:
        print("未找到 PS20260619002 的 deliveryId")

if __name__ == "__main__":
    main()
