import { Handlers, PageProps } from "$fresh/server.ts";
import DashboardPage from "../islands/DashboardPage.tsx";

export const handler: Handlers = {
  GET(req, ctx) {
    return ctx.render({});
  },
};

export default function Dashboard() {
  return <DashboardPage />;
}
