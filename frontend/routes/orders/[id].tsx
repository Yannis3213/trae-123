import { Handlers, PageProps } from "$fresh/server.ts";
import Layout from "../../components/Layout.tsx";
import { UserInfo } from "../../utils/types.ts";

interface PageData {
  user: UserInfo | null;
  orderId: number;
}

export const handler: Handlers = {
  GET(req, ctx) {
    const orderId = parseInt(ctx.params.id);
    return ctx.render({ user: null, orderId });
  },
};

export default function OrderDetail(props: PageProps<PageData>) {
  return (
    <Layout user={props.data.user} currentPage="orders-all">
      <div id="order-detail-mount"></div>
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
              window.__ORDER_ID__ = ${props.data.orderId};
            })();
          `,
        }}
      />
      <ClientOrderDetail />
    </Layout>
  );
}

function ClientOrderDetail() {
  return (
    <div id="client-order-detail-mount"></div>
  );
}
