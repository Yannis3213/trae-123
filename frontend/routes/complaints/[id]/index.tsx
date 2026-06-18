import { type PageProps } from "$fresh/server.ts";
import ComplaintDetailIsland from "../../../islands/ComplaintDetailIsland.tsx";

export default function ComplaintDetailPage({ params }: PageProps) {
  return <ComplaintDetailIsland orderId={params.id} />;
}
