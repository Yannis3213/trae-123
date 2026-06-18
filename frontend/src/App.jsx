import { Router, Route, Navigate } from '@solidjs/router'
import { Toaster } from 'solid-toast'
import { createEffect } from 'solid-js'
import Login from './pages/Login'
import Layout from './components/Layout'
import OrderList from './pages/OrderList'
import OrderDetail from './pages/OrderDetail'
import OrderForm from './pages/OrderForm'
import ReturnForm from './pages/ReturnForm'
import ExceptionForm from './pages/ExceptionForm'
import CorrectionForm from './pages/CorrectionForm'
import Statistics from './pages/Statistics'
import AuditLogs from './pages/AuditLogs'
import { token, setToken, user, setUser } from './store'

function AuthGuard(props) {
  createEffect(() => {
    const storedToken = localStorage.getItem('token') || sessionStorage.getItem('token')
    const storedUser = localStorage.getItem('user') || sessionStorage.getItem('user')
    
    if (storedToken && !token()) {
      setToken(storedToken)
    }
    if (storedUser && !user()) {
      setUser(JSON.parse(storedUser))
    }
  })

  const isAuthenticated = () => {
    return token() || localStorage.getItem('token') || sessionStorage.getItem('token')
  }

  if (!isAuthenticated()) {
    return <Navigate to="/login" />
  }

  return props.children
}

function App() {
  return (
    <div>
      <Toaster position="top-right" />
      <Router>
        <Route path="/login" element={<Login />} />
        
        <Route path="/" element={
          <AuthGuard>
            <Layout>
              <Route path="/" element={<Navigate to="/orders" />} />
              <Route path="/orders" element={<OrderList />} />
              <Route path="/orders/create" element={<OrderForm />} />
              <Route path="/orders/:id/edit" element={<OrderForm />} />
              <Route path="/orders/:id/return" element={<ReturnForm />} />
              <Route path="/orders/:id/mark-shortage" element={<ExceptionForm />} />
              <Route path="/orders/:id/mark-overdue" element={<ExceptionForm />} />
              <Route path="/orders/:id/mark-conflict" element={<ExceptionForm />} />
              <Route path="/orders/:id/corrections" element={<CorrectionForm />} />
              <Route path="/orders/:id" element={<OrderDetail />} />
              <Route path="/statistics" element={<Statistics />} />
              <Route path="/audit-logs" element={<AuditLogs />} />
            </Layout>
          </AuthGuard>
        } />
        
        <Route path="*" element={<Navigate to="/" />} />
      </Router>
    </div>
  )
}

export default App
