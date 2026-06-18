import { Routes, Route, Navigate } from 'react-router-dom'
import { Spin } from 'antd'
import { useAuth } from './hooks/useAuth'
import Layout from './components/Layout'
import Login from './pages/Login'
import EventList from './pages/EventList'
import EventDetail from './pages/EventDetail'
import BatchProcess from './pages/BatchProcess'

const PrivateRoute = ({ children }: { children: JSX.Element }) => {
  const { user, isLoading } = useAuth()
  
  if (isLoading) {
    return (
      <div style={{ 
        display: 'flex', 
        justifyContent: 'center', 
        alignItems: 'center', 
        height: '100vh' 
      }}>
        <Spin size="large" />
      </div>
    )
  }
  
  return user ? children : <Navigate to="/login" replace />
}

const App = () => {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/" element={<Navigate to="/events" replace />} />
      <Route 
        path="/events" 
        element={
          <PrivateRoute>
            <Layout>
              <EventList />
            </Layout>
          </PrivateRoute>
        } 
      />
      <Route 
        path="/events/:id" 
        element={
          <PrivateRoute>
            <Layout>
              <EventDetail />
            </Layout>
          </PrivateRoute>
        } 
      />
      <Route 
        path="/batch" 
        element={
          <PrivateRoute>
            <Layout>
              <BatchProcess />
            </Layout>
          </PrivateRoute>
        } 
      />
      <Route path="*" element={<Navigate to="/events" replace />} />
    </Routes>
  )
}

export default App
