import { createFileRoute } from '@tanstack/react-router'
import { BatchProcess } from '../components/BatchProcess'

export const Route = createFileRoute('/batch')({
  component: BatchPage,
})

function BatchPage() {
  return <BatchProcess />
}
