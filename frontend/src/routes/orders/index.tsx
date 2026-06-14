import { createFileRoute } from '@tanstack/react-router'
import { OrderList } from '../../components/OrderList'

export const Route = createFileRoute('/orders/')({
  component: OrdersPage,
})

function OrdersPage() {
  return <OrderList />
}
