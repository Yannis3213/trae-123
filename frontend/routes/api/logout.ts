import { Handlers } from "$fresh/server.ts";

export const handler: Handlers = {
  async POST(_req, _ctx) {
    return new Response(JSON.stringify({ message: "退出登录成功" }), {
      headers: { "Content-Type": "application/json" },
    });
  },
};
