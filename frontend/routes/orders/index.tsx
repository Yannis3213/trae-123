import { Handlers, PageProps } from "$fresh/server.ts";
import OrderListPage from "../../islands/OrderListPage.tsx";

export const handler: Handlers = {
  GET(req, ctx) {
    return ctx.render({});
  },
};

export default function OrdersAll() {
  return (
    <OrderListPage
      currentPage="orders-all"
      pageTitle="全部补货计划单"
      pageDescription="查看所有权限范围内的补货计划单"
      showImport={false}
    />
  );
}
