import { createFileRoute } from '@tanstack/react-router'
import { OverdueAlerts } from '../components/OverdueAlerts'

export const Route = createFileRoute('/overdue')({
  component: OverduePage,
})

function OverduePage() {
  return <OverdueAlerts />
}
