import { Router, Route, route } from 'preact-router'
import { useEffect } from 'preact/hooks'
import { AuthProvider, useAuth } from './context/AuthContext'
import LoginPage from './pages/LoginPage'
import OrderListPage from './pages/OrderListPage'
import OrderDetailPage from './pages/OrderDetailPage'

function AppContent() {
  const { user, loading } = useAuth()

  useEffect(() => {
    if (!loading && !user && !window.location.pathname.includes('/login')) {
      route('/login')
    }
  }, [user, loading])

  if (loading) {
    return <div className="loading">加载中...</div>
  }

  return (
    <Router>
      <Route path="/login" component={LoginPage} />
      <Route path="/orders" component={OrderListPage} />
      <Route path="/orders/:id" component={OrderDetailPage} />
      <Route path="/" component={OrderListPage} />
    </Router>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  )
}
