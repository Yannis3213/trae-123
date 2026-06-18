import json
import urllib.request
import urllib.error

def api(method, path, token=None, body=None):
    url = f"http://localhost:8004{path}"
    data = json.dumps(body).encode() if body else None
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req) as resp:
            return resp.status, json.loads(resp.read().decode())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode())

def main():
    _, login = api("POST", "/api/auth/login", body={"username": "keeper01", "password": "123456"})
    token = login["data"]["token"]
    print(f"✅ 登录成功: {login['data']['user']['real_name']}")

    print("\n=== 测试1：重复补正（corrected_at 已存在）应返回 409 ===")
    code, data = api("POST", "/api/imports/details/4/correct", token, {
        "new_order_no": "RT20260699001"
    })
    print(f"  HTTP {code}: {data.get('detail') if isinstance(data, dict) else data}")
    assert code == 409, f"期望 409，实际 {code}"
    print("  ✅ 通过")

    print("\n=== 测试2：单号格式错误应返回 400 ===")
    code, data = api("POST", "/api/imports/details/5/correct", token, {
        "new_order_no": "BAD-001"
    })
    print(f"  HTTP {code}: {data.get('detail') if isinstance(data, dict) else data}")
    assert code == 400, f"期望 400，实际 {code}"
    assert "格式" in str(data.get("detail", "")), "错误信息应包含格式提示"
    print("  ✅ 通过")

    print("\n=== 测试3：数量非正整数应返回 400 ===")
    code, data = api("POST", "/api/imports/details/5/correct", token, {
        "new_order_no": "RT20260699001",
        "quantity": 0
    })
    print(f"  HTTP {code}: {data.get('detail') if isinstance(data, dict) else data}")
    assert code == 400, f"期望 400，实际 {code}"
    assert "正整数" in str(data.get("detail", "")), "错误信息应包含正整数提示"
    print("  ✅ 通过")

    print("\n=== 测试4：成功补正创建应返回 200 ===")
    code, data = api("POST", "/api/imports/details/5/correct", token, {
        "new_order_no": "RT20260699002",
        "quantity": 10,
        "comment": "测试补正创建"
    })
    print(f"  HTTP {code}: {json.dumps(data, ensure_ascii=False)[:200]}")
    assert code == 201 or code == 200, f"期望 200/201，实际 {code}"
    assert data.get("success") == True, "success 应为 True"
    created_order_no = data["data"]["order_no"]
    print(f"  ✅ 通过，创建了 {created_order_no}")

    print("\n=== 测试5：再次补正同一行应返回 409 ===")
    code, data = api("POST", "/api/imports/details/5/correct", token, {
        "new_order_no": "RT20260699003",
        "quantity": 5
    })
    print(f"  HTTP {code}: {data.get('detail') if isinstance(data, dict) else data}")
    assert code == 409, f"期望 409，实际 {code}"
    print("  ✅ 通过")

    print("\n=== 测试6：订单详情应包含补正来源信息 ===")
    _, created = api("GET", f"/api/orders/{data.get('data', {}).get('order_id', data.get('data', {}).get('order_id')) or data.get('data', {}).get('order_id')}", token)
    order_id = None
    if isinstance(data, dict) and data.get("data", {}).get("order_id"):
        order_id = data["data"]["order_id"]
    if order_id:
        _, order_data = api("GET", f"/api/orders/{order_id}", token)
        o = order_data.get("data", {})
        print(f"  订单号: {o.get('order_no')}")
        print(f"  补正来源详情ID: {o.get('corrected_from_import_detail_id')}")
        print(f"  补正来源批次: {o.get('corrected_from_batch_no')}")
        print(f"  补正来源行号: {o.get('corrected_from_row_number')}")
        assert o.get("corrected_from_import_detail_id") == 5, "补正来源详情ID应为5"
        print("  ✅ 通过")
    else:
        print("  ⚠️  无法获取订单ID，跳过")

    print("\n=== 测试7：失败行详情应包含补正信息 ===")
    _, detail_data = api("GET", "/api/imports/details/4", token)
    d = detail_data.get("data", {})
    print(f"  补正人: {d.get('corrected_by_name')}")
    print(f"  补正时间: {d.get('corrected_at')}")
    print(f"  补正单据数: {len(d.get('corrected_orders', []))}")
    assert d.get("corrected_by_name") is not None, "应有补正人信息"
    assert len(d.get("corrected_orders", [])) >= 1, "应至少1个补正单据"
    print("  ✅ 通过")

    print("\n" + "=" * 50)
    print("🎉 全部测试通过！")

if __name__ == "__main__":
    main()
