import { Handlers, type PageProps, RouteConfig } from "$fresh/server.ts";
import DetailIsland from "../../islands/DetailIsland.tsx";
import LayoutIsland from "../../islands/LayoutIsland.tsx";

interface Data {
  role: string;
  userName: string;
  userId: number;
  orderId: string;
}

export const handler: Handlers<Data> = {
  GET(_req, ctx) {
    let role = "nurse", userName = "导诊护士-王芳", userId = 1;
    try {
      const s = localStorage.getItem("chc_user");
      if (s) {
        const u = JSON.parse(s);
        role = u.role; userName = u.name; userId = u.id;
      }
    } catch (_e) { /* ignore */ }
    return ctx.render({ role, userName, userId, orderId: ctx.params.id });
  },
};

export default function DetailPage({ data }: PageProps<Data>) {
  return (
    <LayoutIsland role={data.role} userName={data.userName} userId={data.userId}>
      <DetailIsland
        role={data.role}
        userName={data.userName}
        userId={data.userId}
        orderId={data.orderId}
      />
    </LayoutIsland>
  );
}
