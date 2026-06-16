import { Handlers, PageProps } from "$fresh/server.ts";
import Layout from "../../components/Layout.tsx";
import { UserInfo } from "../../utils/types.ts";

interface PageData {
  user: UserInfo | null;
}

export const handler: Handlers = {
  GET(req, ctx) {
    return ctx.render({ user: null });
  },
};

export default function BatchImports(props: PageProps<PageData>) {
  return (
    <Layout user={props.data.user} currentPage="batch-imports">
      <div class="mb-6">
        <h2 class="text-2xl font-bold text-gray-900">批量导入结果</h2>
        <p class="text-gray-500 mt-1">查看所有批量导入的历史记录和详细结果</p>
      </div>
      <div id="batch-imports-mount"></div>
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
            })();
          `,
        }}
      />
      <ClientBatchImports />
    </Layout>
  );
}

function ClientBatchImports() {
  return (
    <div id="client-batch-imports-mount"></div>
  );
}
