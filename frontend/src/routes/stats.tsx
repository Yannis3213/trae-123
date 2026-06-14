import { createFileRoute } from '@tanstack/react-router'
import { StatsDashboard } from '../components/StatsDashboard'

export const Route = createFileRoute('/stats')({
  component: StatsPage,
})

function StatsPage() {
  return <StatsDashboard />
}
