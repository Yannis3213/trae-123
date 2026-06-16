import { Router, route } from 'preact-router'
import { useEffect } from 'preact/hooks'
import { AuthProvider, useAuth } from './context/AuthContext.jsx'
import Login from './pages/Login.jsx'
import Layout from './components/Layout.jsx'
import Dashboard from './pages/Dashboard.jsx'
import InquiryList from './pages/InquiryList.jsx'
import InquiryDetail from './pages/InquiryDetail.jsx'
import AuditTrail from './pages/AuditTrail.jsx'

function ProtectedRoutes() {
  const { user, loading } = useAuth()

  useEffect(() => {
    if (!loading && !user) {
      route('/login', true)
    }
  }, [user, loading])

  if (loading || !user) {
    return <div style={{ padding: '40px', textAlign: 'center' }}>加载中...</div>
  }

  return (
    <Layout>
      <Router>
        <Dashboard path="/" />
        <InquiryList path="/inquiry-orders" />
        <InquiryDetail path="/inquiry-orders/:id" />
        <AuditTrail path="/audit-trail" />
      </Router>
    </Layout>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <Router>
        <Login path="/login" />
        <ProtectedRoutes default />
      </Router>
    </AuthProvider>
  )
}
