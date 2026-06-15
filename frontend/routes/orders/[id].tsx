import { Handlers, type PageProps, RouteConfig } from "$fresh/server.ts";
import DetailIsland from "../../islands/DetailIsland.tsx";
import LayoutIsland, { User } from "../../islands/LayoutIsland.tsx";
import { API_BASE } from "../../utils/api.ts";

interface Data {
  user: User;
  orderId: string;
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

      return ctx.render({ user: result.data, orderId: ctx.params.id });
    } catch (_e) {
      return Response.redirect(new URL("/login", url).toString(), 302);
    }
  },
};

export default function DetailPage({ data }: PageProps<Data>) {
  return (
    <LayoutIsland user={data.user}>
      <DetailIsland
        user={data.user}
        orderId={data.orderId}
      />
    </LayoutIsland>
  );
}
