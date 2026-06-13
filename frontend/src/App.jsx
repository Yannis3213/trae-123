import { Router } from 'preact-router'
import { useAuth } from './context/auth.jsx'
import Login from './pages/Login.jsx'
import Layout from './components/Layout.jsx'
import OrderList from './pages/OrderList.jsx'
import OrderDetail from './pages/OrderDetail.jsx'
import CreateOrder from './pages/CreateOrder.jsx'

export default function App() {
  const { user, loading } = useAuth()

  if (loading) {
    return <div class="loading">加载中...</div>
  }

  if (!user) {
    return <Login />
  }

  return (
    <Layout>
      <Router>
        <OrderList path="/" />
        <OrderList path="/orders" />
        <CreateOrder path="/orders/new" />
        <OrderDetail path="/orders/:id" />
        <OrderList path="/purchase" default />
      </Router>
    </Layout>
  )
}
