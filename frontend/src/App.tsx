import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Layout } from '@/components/Layout'
import { OrderListPage } from '@/pages/OrderListPage'
import { OrderDetailPage } from '@/pages/OrderDetailPage'
import { BatchResultPage } from '@/pages/BatchResultPage'
import { AuditTrailPage } from '@/pages/AuditTrailPage'

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/replacement-orders" element={<OrderListPage />} />
          <Route path="/replacement-orders/:id" element={<OrderDetailPage />} />
          <Route path="/batch-result/:batchId" element={<BatchResultPage />} />
          <Route path="/audit-trail" element={<AuditTrailPage />} />
          <Route path="/" element={<Navigate to="/replacement-orders" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}

export default App
