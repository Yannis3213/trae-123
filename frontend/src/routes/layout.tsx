import { component$, Slot } from "@builder.io/qwik";
import type { RequestHandler } from "@builder.io/qwik-city";

export const onGet: RequestHandler = async ({ cacheControl }) => {
  cacheControl("public, max-age=5, s-maxage=5");
};

export default component$(() => {
  return (
    <div style="min-height:100vh;background:var(--color-gray-50);">
      <nav style="background:var(--color-primary);color:#fff;padding:12px 24px;display:flex;align-items:center;gap:20px;">
        <a href="/" style="color:#fff;font-weight:700;font-size:16px;text-decoration:none;">🐟 投喂记录系统</a>
        <span style="font-size:12px;opacity:0.8;">水产养殖基地-月底集中处理</span>
      </nav>
      <main>
        <Slot />
      </main>
    </div>
  );
});
