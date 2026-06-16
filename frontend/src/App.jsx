import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { useAuth } from './context/AuthContext'
import Layout from './components/Layout'
import Login from './pages/Login'
import PlannerWorkbench from './pages/PlannerWorkbench'
import QCWorkbench from './pages/QCWorkbench'
import ManagerWorkbench from './pages/ManagerWorkbench'
import BatchOrderDetail from './pages/BatchOrderDetail'
import Statistics from './pages/Statistics'
import Export from './pages/Export'

const ROLE_WORKBENCH = {
  production_planner: '/planner',
  qc_supervisor: '/qc',
  production_manager: '/manager',
}

function ProtectedRoute({ children, allowedRoles }) {
  const { user, loading } = useAuth()

  if (loading) return <div className="loading">加载中...</div>
  if (!user) return <Navigate to="/login" replace />
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={ROLE_WORKBENCH[user.role] || '/planner'} replace />
  }
  return <Layout>{children}</Layout>
}

function PublicRoute({ children }) {
  const { user, loading } = useAuth()

  if (loading) return <div className="loading">加载中...</div>
  if (user) return <Navigate to={ROLE_WORKBENCH[user.role] || '/planner'} replace />
  return children
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/login"
          element={
            <PublicRoute>
              <Login />
            </PublicRoute>
          }
        />
        <Route
          path="/planner"
          element={
            <ProtectedRoute allowedRoles={['production_planner']}>
              <PlannerWorkbench />
            </ProtectedRoute>
          }
        />
        <Route
          path="/qc"
          element={
            <ProtectedRoute allowedRoles={['qc_supervisor']}>
              <QCWorkbench />
            </ProtectedRoute>
          }
        />
        <Route
          path="/manager"
          element={
            <ProtectedRoute allowedRoles={['production_manager']}>
              <ManagerWorkbench />
            </ProtectedRoute>
          }
        />
        <Route
          path="/batch-orders/:id"
          element={
            <ProtectedRoute>
              <BatchOrderDetail />
            </ProtectedRoute>
          }
        />
        <Route
          path="/statistics"
          element={
            <ProtectedRoute>
              <Statistics />
            </ProtectedRoute>
          }
        />
        <Route
          path="/export"
          element={
            <ProtectedRoute>
              <Export />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
