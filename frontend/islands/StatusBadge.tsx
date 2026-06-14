import { StatusBadge as SB } from './AppLayout.tsx';

export default function StatusBadge({ status }: { status: string }) {
  return <SB status={status} />;
}
