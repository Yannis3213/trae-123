import { createFileRoute } from '@tanstack/react-router'
import { OrderDetail } from '../../components/OrderDetail'

export const Route = createFileRoute('/orders/$id')({
  component: OrderDetailPage,
})

function OrderDetailPage() {
  const { id } = Route.useParams()
  return <OrderDetail orderId={id} />
}
