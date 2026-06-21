import { PageProps } from "$fresh/server.ts";
import PrescriptionDetail from "../../islands/PrescriptionDetail.tsx";

export default function PrescriptionDetailPage(props: PageProps) {
  const id = parseInt(props.params.id, 10);
  return <PrescriptionDetail id={id} />;
}
