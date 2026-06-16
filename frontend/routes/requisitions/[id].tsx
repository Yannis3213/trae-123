import { PageProps } from "$fresh/server.ts";
import RequisitionDetail from "../../islands/RequisitionDetail.tsx";

export default function RequisitionDetailPage(props: PageProps) {
  const { id } = props.params;
  return <RequisitionDetail id={id} />;
}
