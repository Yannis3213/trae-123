import { useEffect } from "preact/hooks";
import Layout from "../../components/Layout.tsx";
import OrderForm from "../../islands/OrderForm.tsx";
import { currentUser, isLoggedIn } from "../../lib/store.ts";
import { ROLE_REGISTRANT } from "../../lib/types.ts";

export default function NewOrderPage() {
  useEffect(() => {
    if (!isLoggedIn.value) {
      window.location.href = "/login";
      return;
    }
    if (currentUser.value?.role !== ROLE_REGISTRANT) {
      alert("无权限访问此页面");
      window.location.href = "/orders";
    }
  }, []);

  if (!isLoggedIn.value || currentUser.value?.role !== ROLE_REGISTRANT) {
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
      <OrderForm />
    </Layout>
  );
}
