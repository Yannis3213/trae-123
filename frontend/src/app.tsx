import type { Component } from "solid-js";
import { Suspense } from "solid-js";
import "./app.css";

const App: Component = (props) => {
  return (
    <Suspense>
      <div class="min-h-screen bg-slate-50">
        <header class="bg-slate-800 text-white px-6 py-4 shadow-lg">
          <div class="max-w-7xl mx-auto flex items-center justify-between">
            <h1 class="text-xl font-bold">连锁药房 · 冷链巡检单系统</h1>
            <nav class="flex gap-4 text-sm">
              <a href="/" class="hover:text-cyan-300">首页</a>
              <a href="/forms" class="hover:text-cyan-300">巡检单列表</a>
              <a href="/import" class="hover:text-cyan-300">批量导入</a>
              <a href="/stats" class="hover:text-cyan-300">统计</a>
              <a href="/login" class="hover:text-cyan-300">登录</a>
            </nav>
          </div>
        </header>
        <main class="max-w-7xl mx-auto px-6 py-6">
          {props.children}
        </main>
      </div>
    </Suspense>
  );
};

export default App;
