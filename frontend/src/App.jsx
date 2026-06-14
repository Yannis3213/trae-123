import { Router, route } from 'preact-router'
import { AuthProvider, useAuth } from './context/AuthContext.jsx'
import Login from './pages/Login.jsx'
import TaskList from './pages/TaskList.jsx'
import TaskDetail from './pages/TaskDetail.jsx'
import { useEffect } from 'preact/hooks'

function AppContent() {
  const { user } = useAuth()

  useEffect(() => {
    if (!user && location.pathname !== '/login') {
      route('/login')
    }
  }, [user])

  if (!user) {
    return <Login />
  }

  return (
    <Router>
      <TaskList path="/" />
      <TaskDetail path="/task/:id" />
      <Login path="/login" />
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
