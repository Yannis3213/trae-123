import { Handlers, PageProps } from "$fresh/server.ts";
import Layout from "../../components/Layout.tsx";
import { UserInfo } from "../../utils/types.ts";

interface PageData {
  user: UserInfo | null;
  batchId: number;
}

export const handler: Handlers = {
  GET(req, ctx) {
    const batchId = parseInt(ctx.params.id);
    return ctx.render({ user: null, batchId });
  },
};

export default function BatchImportDetail(props: PageProps<PageData>) {
  return (
    <Layout user={props.data.user} currentPage="batch-imports">
      <div id="batch-import-detail-mount"></div>
      <script
        dangerouslySetInnerHTML={{
          __html: `
            (function() {
              const token = localStorage.getItem('token');
              const userStr = localStorage.getItem('user');
              
              if (!token || !userStr) {
                window.location.href = '/login';
                return;
              }
              
              const user = JSON.parse(userStr);
              window.__USER__ = user;
              window.__BATCH_ID__ = ${props.data.batchId};
            })();
          `,
        }}
      />
      <ClientBatchImportDetail />
    </Layout>
  );
}

function ClientBatchImportDetail() {
  return (
    <div id="client-batch-import-detail-mount"></div>
  );
}
