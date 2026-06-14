import { PageProps } from "$fresh/server.ts";
import AppLayout from "../../islands/AppLayout.tsx";
import RevisionsIsland from "../../islands/RevisionsIsland.tsx";

export default function RevisionsPage(props: PageProps) {
  return (
    <AppLayout activeMenu="revisions">
      <RevisionsIsland />
    </AppLayout>
  );
}
