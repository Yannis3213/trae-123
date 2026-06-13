import { useEffect } from "preact/hooks";
import { type PageProps } from "$fresh/server.ts";
import Layout from "../../components/Layout.tsx";
import OrderDetail from "../../islands/OrderDetail.tsx";
import { isLoggedIn } from "../../lib/store.ts";

export default function OrderDetailPage({ params, url }: PageProps) {
  const orderId = Number(params.id);
  const action = url.searchParams.get("action") as "correct" | "audit" | "review" | undefined;

  useEffect(() => {
    if (!isLoggedIn.value) {
      window.location.href = "/login";
      return;
    }
  }, []);

  if (!isLoggedIn.value) {
    return (
      <Layout active="orders">
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            height: "60vh",
            color: "#6b7280",
            fontSize: "14px",
          }}
        >
          正在跳转...
        </div>
      </Layout>
    );
  }

  return (
    <Layout active="orders">
      <OrderDetail orderId={orderId} action={action} />
    </Layout>
  );
}
