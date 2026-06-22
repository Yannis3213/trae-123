import DashboardLayout from '../../../components/DashboardLayout';
import OrderDetail from './OrderDetail';

export default function OrderDetailPage({ params }: { params: { id: string } }) {
  return (
    <DashboardLayout>
      <OrderDetail id={params.id} />
    </DashboardLayout>
  );
}
