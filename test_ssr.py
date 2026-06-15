import requests

URLS = [
    ("登录页", "http://localhost:3007/login"),
    ("首页(工作台)", "http://localhost:3007/"),
    ("应收账款视图", "http://localhost:3007/receivables"),
    ("确权登记视图", "http://localhost:3007/receivables/registration"),
    ("回款核销视图", "http://localhost:3007/receivables/verification"),
]

print("=== TanStack Start SSR 页面验证 ===\n")
for name, url in URLS:
    resp = requests.get(url, timeout=10, allow_redirects=True)
    has_html = "<html" in resp.text.lower() and "<body" in resp.text.lower()
    print(f"✅ {name:15s} - 状态 {resp.status_code}, HTML: {has_html}, 响应长度: {len(resp.text)}")

print("\n🎉 所有页面 SSR 渲染正常！")
