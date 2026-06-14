import { PageProps } from "$fresh/server.ts";
import AppLayout from "../../islands/AppLayout.tsx";
import BatchDetailIsland from "../../islands/BatchDetailIsland.tsx";

export default function BatchDetailPage(props: PageProps) {
  const batchNo = props.params.batchNo || "";
  return (
    <AppLayout activeMenu="batch">
      <BatchDetailIsland batchNo={batchNo} />
    </AppLayout>
  );
}
