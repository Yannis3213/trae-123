import { Handlers, PageProps } from "$fresh/server.ts";
import Layout from "../../components/Layout.tsx";
import ConfirmationDetail from "../../islands/ConfirmationDetail.tsx";

export const handler: Handlers = {
  GET(_req, ctx) {
    const id = parseInt(ctx.params.id);
    if (isNaN(id)) {
      return new Response("Invalid ID", { status: 400 });
    }
    return ctx.render({ id });
  },
};

export default function ConfirmationDetailPage({
  data,
}: PageProps<{ id: number }>) {
  return (
    <Layout>
      <ConfirmationDetail confirmationId={data.id} />
    </Layout>
  );
}
