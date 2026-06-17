import { Handlers, PageProps } from "$fresh/server.ts";
import Layout from "../../components/Layout.tsx";
import BatchResultView from "../../islands/BatchResultView.tsx";

export const handler: Handlers = {
  GET(_req, ctx) {
    const batchNo = ctx.params.batchNo;
    if (!batchNo) {
      return new Response("Missing batch number", { status: 400 });
    }
    return ctx.render({ batchNo });
  },
};

export default function BatchResultPage({
  data,
}: PageProps<{ batchNo: string }>) {
  return (
    <Layout>
      <BatchResultView batchNo={data.batchNo} />
    </Layout>
  );
}
