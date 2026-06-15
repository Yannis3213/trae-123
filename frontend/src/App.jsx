import { h } from 'preact'
import Router from 'preact-router'
import { useEffect, useState } from 'preact/hooks'
import api from './utils/api.js'

import Login from './pages/Login.jsx'
import Layout from './components/Layout.jsx'
import OrdersQueue from './pages/OrdersQueue.jsx'
import OrderDetail from './pages/OrderDetail.jsx'
import ImportCenter from './pages/ImportCenter.jsx'
import ImportBatchDetail from './pages/ImportBatchDetail.jsx'
import FailuresList from './pages/FailuresList.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Members from './pages/Members.jsx'

export default function App() {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const token = localStorage.getItem('token')
    const savedUser = localStorage.getItem('user')
    if (token && savedUser) {
      try {
        setUser(JSON.parse(savedUser))
      } catch (e) {}
      api.me().then((u) => {
        setUser(u)
        localStorage.setItem('user', JSON.stringify(u))
      }).catch(() => {
        localStorage.removeItem('token')
        localStorage.removeItem('user')
        setUser(null)
      }).finally(() => setLoading(false))
    } else {
      setLoading(false)
    }
  }, [])

  const handleLogin = (userData) => {
    setUser(userData.user)
    localStorage.setItem('token', userData.user.token)
    localStorage.setItem('user', JSON.stringify(userData.user))
  }

  const handleLogout = () => {
    api.logout().finally(() => {
      localStorage.removeItem('token')
      localStorage.removeItem('user')
      setUser(null)
      if (window.location.hash !== '#/login') {
        window.location.hash = '#/login'
      }
    })
  }

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', background: '#f0f2f5' }}>
        <div style={{ fontSize: 16, color: '#8c8c8c' }}>加载中...</div>
      </div>
    )
  }

  if (!user) {
    return <Login onLogin={handleLogin} />
  }

  return (
    <Router>
      <Login path="/login" onLogin={handleLogin} />
      <Layout default user={user} onLogout={handleLogout}>
        <Dashboard path="/" user={user} />
        <OrdersQueue path="/orders" user={user} />
        <OrderDetail path="/orders/:id" user={user} />
        <ImportCenter path="/import" user={user} />
        <ImportBatchDetail path="/import/batches/:batchNo" user={user} />
        <FailuresList path="/import/failures" user={user} />
        <Members path="/members" user={user} />
      </Layout>
    </Router>
  )
}
