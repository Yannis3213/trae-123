import { Handlers, PageProps } from "$fresh/server.ts";
import BatchImportListPage from "../../islands/BatchImportListPage.tsx";

export const handler: Handlers = {
  GET(req, ctx) {
    return ctx.render({});
  },
};

export default function BatchImports() {
  return <BatchImportListPage />;
}
