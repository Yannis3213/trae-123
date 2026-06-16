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

export default function OrdersAll(props: PageProps<PageData>) {
  return (
    <Layout user={props.data.user} currentPage="orders-all">
      <div class="mb-6">
        <h2 class="text-2xl font-bold text-gray-900">全部补货计划单</h2>
        <p class="text-gray-500 mt-1">查看所有权限范围内的补货计划单</p>
      </div>
      <div id="order-list-mount"></div>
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
              window.__USER_ROLE__ = user.role;
              window.__SHOW_IMPORT__ = user.role === 'clerk';
              window.__STATUS_FILTER__ = null;
            })();
          `,
        }}
      />
      <ClientOrderList />
    </Layout>
  );
}

function ClientOrderList() {
  return (
    <div id="client-order-list-mount"></div>
  );
}
