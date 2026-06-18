import Router from 'preact-router'
import { useState } from 'preact/hooks'

import Login from './pages/Login.jsx'
import TicketList from './pages/TicketList.jsx'
import TicketDetail from './pages/TicketDetail.jsx'
import BatchResult from './pages/BatchResult.jsx'
import Layout from './components/Layout.jsx'
import { useAuth } from './context/auth.jsx'

function App() {
  const { user } = useAuth()

  if (!user) {
    return <Login />
  }

  return (
    <Layout>
      <Router>
        <TicketList path="/" />
        <TicketList path="/tickets" />
        <TicketDetail path="/tickets/:id" />
        <BatchResult path="/batch-result" />
      </Router>
    </Layout>
  )
}

export default App
