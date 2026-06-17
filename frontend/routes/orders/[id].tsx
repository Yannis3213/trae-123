import { Head } from "$fresh/runtime.ts";
import { PageProps } from "$fresh/server.ts";
import RoleSwitcher from "../../islands/RoleSwitcher.tsx";
import OrderDetail from "../../islands/OrderDetail.tsx";

export default function OrderDetailPage(props: PageProps) {
  const id = props.params.id;
  return (
    <>
      <Head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>备件申请单详情 - 维修服务平台</title>
        <link rel="stylesheet" href="/style.css" />
      </Head>
      <div>
        <header class="app-header">
          <div class="container header-inner">
            <div style={{ display: "flex", alignItems: "center" }}>
              <h1>🔧 维修服务平台</h1>
              <span class="sub">月底集中处理 · 备件申请单系统</span>
            </div>
            <div style={{ display: "flex", alignItems: "center" }}>
              <nav class="top-nav">
                <a href="/">首页队列</a>
                <a href="/orders" class="active">申请单列表</a>
              </nav>
              <RoleSwitcher />
            </div>
          </div>
        </header>
        <main>
          <div class="container">
            <div class="page-title">
              <h2>🔍 备件申请单详情</h2>
            </div>
            <OrderDetail id={id} />
          </div>
        </main>
      </div>
    </>
  );
}
