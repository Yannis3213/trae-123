import { Handlers, PageProps } from "$fresh/server.ts";
import Layout from "../components/Layout.tsx";
import OrderListPage from "../islands/OrderListPage.tsx";
import { UserInfo } from "../utils/types.ts";

interface PageData {
  user: UserInfo | null;
}

export const handler: Handlers = {
  GET(req, ctx) {
    return ctx.render({ user: null });
  },
};

export default function OrdersInitiate(props: PageProps<PageData>) {
  return (
    <Layout user={props.data.user} currentPage="orders-initiate">
      <div class="mb-6">
        <h2 class="text-2xl font-bold text-gray-900">发起/补正</h2>
        <p class="text-gray-500 mt-1">批量导入或新增补货计划单，对退回的单据进行补正</p>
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
              window.__SHOW_IMPORT__ = true;
              window.__STATUS_FILTER__ = ['draft', 'returned', 'corrected'];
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
