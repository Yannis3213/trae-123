import Layout from "../../components/Layout.tsx";
import OrderList from "../../islands/OrderList.tsx";

export default function OrdersPage() {
  return (
    <Layout active="orders">
      <OrderList />
    </Layout>
  );
}
