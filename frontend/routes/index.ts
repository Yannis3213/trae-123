import { type Handlers } from "$fresh/server.ts";

export const handler: Handlers = {
  GET(req) {
    const url = new URL(req.url);
    const token = req.headers.get("cookie")?.includes("returns_auth_token") 
      ? true
      : false;
    // 由于 localStorage 在服务端不可用，交给客户端首页判断
    return new Response("", {
      status: 307,
      headers: { Location: url.origin + "/complaints" },
    });
  },
};
