import { type PageProps } from "$fresh/server.ts";
import ImportAuditDetailIsland from "../../../islands/ImportAuditDetailIsland.tsx";

export default function ImportDetailPage({ params }: PageProps) {
  return <ImportAuditDetailIsland importId={params.id} />;
}
