import { Head } from "$fresh/runtime.ts";
import RoleSwitcher from "../islands/RoleSwitcher.tsx";
import MonthEndQueue from "../islands/MonthEndQueue.tsx";

export default function Home() {
  return (
    <>
      <Head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>维修服务平台 - 月底集中处理备件申请单系统</title>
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
                <a href="/" class="active">首页队列</a>
                <a href="/orders">申请单列表</a>
              </nav>
              <RoleSwitcher />
            </div>
          </div>
        </header>
        <main>
          <div class="container">
            <div class="page-title">
              <h2>📅 月底集中处理 · 备件申请单队列</h2>
              <div class="actions">
                <a href="/orders" class="btn btn-primary">查看全部申请单</a>
              </div>
            </div>
            <MonthEndQueue />
          </div>
        </main>
      </div>
    </>
  );
}
