import { PageProps } from "$fresh/server.ts";
import AppLayout from "../../islands/AppLayout.tsx";
import RevisionDetailIsland from "../../islands/RevisionDetailIsland.tsx";

export default function RevisionDetailPage(props: PageProps) {
  const id = props.params.id || "";
  return (
    <AppLayout activeMenu="revisions">
      <RevisionDetailIsland id={id} />
    </AppLayout>
  );
}
