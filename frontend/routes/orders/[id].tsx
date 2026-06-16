import { Handlers, PageProps } from "$fresh/server.ts";
import OrderDetailPage from "../../islands/OrderDetailPage.tsx";

interface PageData {
  orderId: number;
}

export const handler: Handlers = {
  GET(req, ctx) {
    const orderId = parseInt(ctx.params.id);
    return ctx.render({ orderId });
  },
};

export default function OrderDetail(props: PageProps<PageData>) {
  return <OrderDetailPage orderId={props.data.orderId} />;
}
