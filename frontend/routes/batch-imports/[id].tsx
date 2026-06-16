import { Handlers, PageProps } from "$fresh/server.ts";
import BatchImportDetailPage from "../../islands/BatchImportDetailPage.tsx";

interface PageData {
  batchId: number;
}

export const handler: Handlers = {
  GET(req, ctx) {
    const batchId = parseInt(ctx.params.id);
    return ctx.render({ batchId });
  },
};

export default function BatchImportDetail(props: PageProps<PageData>) {
  return <BatchImportDetailPage batchId={props.data.batchId} />;
}
