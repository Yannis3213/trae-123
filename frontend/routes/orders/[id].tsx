import { type PageProps } from "$fresh/server.ts";
import Layout from "../../components/Layout.tsx";
import OrderDetail from "../../islands/OrderDetail.tsx";

export default function OrderDetailPage({ params }: PageProps) {
  const orderId = params.id;

  return (
    <Layout active="orders">
      <OrderDetail orderId={orderId} />
    </Layout>
  );
}
