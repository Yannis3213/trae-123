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

export default function OrdersReview(props: PageProps<PageData>) {
  return (
    <Layout user={props.data.user} currentPage="orders-review">
      <div class="mb-6">
        <h2 class="text-2xl font-bold text-gray-900">复核归档</h2>
        <p class="text-gray-500 mt-1">复核审核通过的补货计划单，完成最终归档</p>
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
              window.__SHOW_IMPORT__ = false;
              window.__STATUS_FILTER__ = ['approved', 'reviewed', 'archived'];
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
