import { Handlers, type PageProps } from "$fresh/server.ts";
import OrdersListIsland from "../islands/OrdersListIsland.tsx";
import LayoutIsland, { User } from "../islands/LayoutIsland.tsx";
import { API_BASE } from "../utils/api.ts";

interface Data {
  user: User;
}

export const handler: Handlers<Data> = {
  async GET(req, ctx) {
    const cookie = req.headers.get("cookie") || "";
    const url = new URL(req.url);

    try {
      const resp = await fetch(`${API_BASE}/auth/me`, {
        headers: { cookie },
        credentials: "include",
      });
      const result = await resp.json();

      if (!result.success || !result.data) {
        return Response.redirect(new URL("/login", url).toString(), 302);
      }

      return ctx.render({ user: result.data });
    } catch (_e) {
      return Response.redirect(new URL("/login", url).toString(), 302);
    }
  },
};

export default function OrdersPage({ data }: PageProps<Data>) {
  return (
    <LayoutIsland user={data.user}>
      <OrdersListIsland user={data.user} />
    </LayoutIsland>
  );
}
