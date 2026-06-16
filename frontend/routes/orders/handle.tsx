import { Handlers, PageProps } from "$fresh/server.ts";
import OrderListPage from "../../islands/OrderListPage.tsx";

export const handler: Handlers = {
  GET(req, ctx) {
    return ctx.render({});
  },
};

export default function OrdersHandle() {
  return (
    <OrderListPage
      currentPage="orders-handle"
      pageTitle="办理"
      pageDescription="审核待办理的补货计划单，可审核通过或退回补正"
      showImport={false}
      statusFilter={["submitted", "corrected"]}
    />
  );
}
