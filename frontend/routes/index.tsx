import { Handlers, PageProps } from "$fresh/server.ts";

export const handler: Handlers = {
  GET(req, ctx) {
    return new Response("", {
      status: 302,
      headers: { Location: "/login" },
    });
  },
};

export default function Home() {
  return null;
}
