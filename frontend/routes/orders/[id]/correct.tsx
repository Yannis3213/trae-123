import { Handlers, PageProps } from "$fresh/server.ts";
import OrderCorrectPage from "../../../islands/OrderCorrectPage.tsx";

interface PageData {
  orderId: number;
}

export const handler: Handlers = {
  GET(req, ctx) {
    const orderId = parseInt(ctx.params.id);
    return ctx.render({ orderId });
  },
};

export default function OrderCorrect(props: PageProps<PageData>) {
  return <OrderCorrectPage orderId={props.data.orderId} />;
}
