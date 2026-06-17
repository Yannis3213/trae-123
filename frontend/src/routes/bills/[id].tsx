import { useParams } from "@solidjs/router";
import { Layout } from "~/components/Layout";
import { BillDetail } from "~/components/BillDetail";
import { useAuth } from "~/lib/auth";

export default function BillDetailPage() {
  const params = useParams();
  const { requireAuth } = useAuth();
  requireAuth();

  return (
    <Layout>
      <BillDetail billId={params.id} />
    </Layout>
  );
}
