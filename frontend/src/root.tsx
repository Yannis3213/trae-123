// @refresh reload
import { Router } from "@solidjs/router";
import { FileRoutes } from "@solidjs/start/router";
import { onMount, Suspense } from "solid-js";
import "./app.css";

export default function App() {
  onMount(() => {
    console.log("[前端启动] 宠物医院寄养申请校验系统 - 端口: 3005");
    console.log("[API 基址] http://127.0.0.1:8005");
  });
  return (
    <Router
      root={(props) => (
        <Suspense>{props.children}</Suspense>
      )}
    >
      <FileRoutes />
    </Router>
  );
}
