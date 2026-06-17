import { Layout } from "~/components/Layout";
import { BatchImport } from "~/components/BatchImport";
import { useAuth } from "~/lib/auth";

export default function BatchImportPage() {
  const { requireAuth } = useAuth();
  requireAuth();

  return (
    <Layout>
      <h1 class="page-title">批量导入</h1>
      <BatchImport />
    </Layout>
  );
}
