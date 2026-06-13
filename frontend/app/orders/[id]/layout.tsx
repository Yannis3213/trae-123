import DashboardLayout from '../../dashboard-layout';
import OrderDetailPage from './order-detail';

export default function DetailLayout({
  params,
}: {
  params: { id: string };
}) {
  return (
    <DashboardLayout>
      <OrderDetailPage id={params.id} />
    </DashboardLayout>
  );
}
