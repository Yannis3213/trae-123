import { PageProps } from '$fresh/server.ts';
import ApprovalDetailIsland from '../../islands/ApprovalDetail.tsx';

export default function ApprovalDetail(props: PageProps) {
  const { id } = props.params;
  return <ApprovalDetailIsland id={id} />;
}
