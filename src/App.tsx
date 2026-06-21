import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { useAuthStore } from '@/store/auth'
import Layout from '@/components/Layout'
import LoginPage from '@/components/LoginPage'
import OrderQueue from '@/components/OrderQueue'
import OrderDetail from '@/components/OrderDetail'
import StatisticsPanel from '@/components/StatisticsPanel'

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  if (!isAuthenticated) return <Navigate to="/login" replace />
  return <>{children}</>
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          }
        >
          <Route path="/" element={<Navigate to="/orders" replace />} />
          <Route path="/orders" element={<OrderQueue />} />
          <Route path="/orders/:id" element={<OrderDetail />} />
          <Route path="/statistics" element={<StatisticsPanel />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
