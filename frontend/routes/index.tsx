import { Handlers, type PageProps } from "$fresh/server.ts";
import OrdersListIsland from "../islands/OrdersListIsland.tsx";
import LayoutIsland from "../islands/LayoutIsland.tsx";

interface Data {
  role: string;
  userName: string;
  userId: number;
}

export const handler: Handlers<Data> = {
  GET(req, ctx) {
    const cookie = req.headers.get("cookie") || "";
    const url = new URL(req.url);
    const roleQuery = url.searchParams.get("role");

    let role = "", userName = "", userId = 0;
    const userStr = localStorageAvailable() ? (globalThis.localStorage?.getItem("chc_user") || "") : "";
    if (userStr) {
      try {
        const u = JSON.parse(userStr);
        role = u.role; userName = u.name; userId = u.id;
      } catch (_e) { /* ignore */ }
    }

    if (!role) {
      role = roleQuery || "nurse";
      userName = { nurse: "导诊护士-王芳", doctor: "全科医生-张伟", director: "医务科主任-陈刚" }[role] || "";
      userId = { nurse: 1, doctor: 3, director: 5 }[role] || 0;
    }

    if (!role) {
      return Response.redirect(new URL("/login", url).toString(), 302);
    }

    return ctx.render({ role, userName, userId });
  },
};

function localStorageAvailable(): boolean {
  try { return typeof localStorage !== "undefined"; } catch { return false; }
}

export default function OrdersPage({ data }: PageProps<Data>) {
  return (
    <LayoutIsland role={data.role} userName={data.userName} userId={data.userId}>
      <OrdersListIsland role={data.role} userName={data.userName} userId={data.userId} />
    </LayoutIsland>
  );
}
