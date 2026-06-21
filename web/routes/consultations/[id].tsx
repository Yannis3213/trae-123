import { PageProps } from "$fresh/server.ts";
import ConsultationDetail from "../../islands/ConsultationDetail.tsx";

export default function ConsultationDetailPage(props: PageProps) {
  const id = parseInt(props.params.id, 10);
  return <ConsultationDetail id={id} />;
}
