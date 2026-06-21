import { PageProps } from "$fresh/server.ts";
import TransferDetail from "../../islands/TransferDetail.tsx";

export default function TransferDetailPage(props: PageProps) {
  const id = parseInt(props.params.id, 10);
  return <TransferDetail id={id} />;
}
