import { Handlers, PageProps } from "$fresh/server.ts";
import OrderListPage from "../../islands/OrderListPage.tsx";

export const handler: Handlers = {
  GET(req, ctx) {
    return ctx.render({});
  },
};

export default function OrdersReview() {
  return (
    <OrderListPage
      currentPage="orders-review"
      pageTitle="复核归档"
      pageDescription="复核已审核通过的补货计划单，完成归档"
      showImport={false}
      statusFilter={["approved", "reviewed", "archived"]}
    />
  );
}
