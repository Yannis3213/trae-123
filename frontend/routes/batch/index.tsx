import { PageProps } from "$fresh/server.ts";
import AppLayout from "../../islands/AppLayout.tsx";
import BatchIsland from "../../islands/BatchIsland.tsx";

export default function BatchPage(props: PageProps) {
  return (
    <AppLayout activeMenu="batch">
      <BatchIsland />
    </AppLayout>
  );
}
