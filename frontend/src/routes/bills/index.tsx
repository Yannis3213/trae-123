import { Layout } from "~/components/Layout";
import { BillList } from "~/components/BillList";
import { useAuth } from "~/lib/auth";

export default function BillsPage() {
  const { requireAuth } = useAuth();
  requireAuth();

  return (
    <Layout>
      <h1 class="page-title">账单管理</h1>
      <BillList />
    </Layout>
  );
}
