import { type PageProps } from "$fresh/server.ts";
import ImportFailDetailIsland from "../../../../islands/ImportFailDetailIsland.tsx";

export default function ImportFailDetailPage({ params }: PageProps) {
  return <ImportFailDetailIsland detailId={params.id} />;
}
