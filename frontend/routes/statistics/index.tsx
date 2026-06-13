import { useEffect } from "preact/hooks";
import Layout from "../../components/Layout.tsx";
import Statistics from "../../islands/Statistics.tsx";
import { isLoggedIn } from "../../lib/store.ts";

export default function StatisticsPage() {
  useEffect(() => {
    if (!isLoggedIn.value) {
      window.location.href = "/login";
      return;
    }
  }, []);

  if (!isLoggedIn.value) {
    return (
      <Layout active="stats">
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
    <Layout active="stats">
      <Statistics />
    </Layout>
  );
}
