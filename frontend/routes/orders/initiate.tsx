import { Handlers, PageProps } from "$fresh/server.ts";
import OrderListPage from "../../islands/OrderListPage.tsx";

export const handler: Handlers = {
  GET(req, ctx) {
    return ctx.render({});
  },
};

export default function OrdersInitiate() {
  return (
    <OrderListPage
      currentPage="orders-initiate"
      pageTitle="发起/补正"
      pageDescription="批量导入或新增补货计划单，对退回的单据进行补正"
      showImport={true}
      statusFilter={["draft", "returned"]}
    />
  );
}
