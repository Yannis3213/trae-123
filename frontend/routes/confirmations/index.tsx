import { Handlers, PageProps } from "$fresh/server.ts";
import Layout from "../../components/Layout.tsx";
import ConfirmationList from "../../islands/ConfirmationList.tsx";

export const handler: Handlers = {
  GET(req, ctx) {
    const url = new URL(req.url);
    const tab = url.searchParams.get("tab") || "pending";
    return ctx.render({ tab });
  },
};

export default function ConfirmationsPage({ data }: PageProps<{ tab: string }>) {
  return (
    <Layout activeTab={data.tab}>
      <ConfirmationList initialTab={data.tab} />
    </Layout>
  );
}
