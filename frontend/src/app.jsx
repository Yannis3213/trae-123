import { signal } from '@preact/signals'
import { Router } from 'preact-router'
import { isLoggedIn } from './store.js'
import { Sidebar } from './components/Sidebar.jsx'
import { LoginPage } from './pages/LoginPage.jsx'
import { OrderList } from './pages/OrderList.jsx'
import { OrderDetail } from './pages/OrderDetail.jsx'
import { BatchImport } from './pages/BatchImport.jsx'
import { AuditQuery } from './pages/AuditQuery.jsx'

const currentPath = signal('/')
const currentOrderId = signal(null)

function handleRouteChange(e) {
  const url = e.url || e
  currentPath.value = url
  const match = url.match(/^\/order\/(.+)$/)
  if (match) {
    currentOrderId.value = match[1]
  } else {
    currentOrderId.value = null
  }
}

function AppRouter({ onNavigate }) {
  return (
    <Router onChange={handleRouteChange}>
      <OrderList path="/" onNavigate={onNavigate} />
      <OrderDetail path="/order/:id" orderId={currentOrderId.value} onNavigate={onNavigate} />
      <BatchImport path="/import" />
      <AuditQuery path="/audit" />
    </Router>
  )
}

export function App() {
  function navigate(path) {
    currentPath.value = path
    if (typeof window !== 'undefined') {
      window.history.pushState(null, '', path)
      const popStateEvent = new PopStateEvent('popstate', { state: null })
      window.dispatchEvent(popStateEvent)
    }
  }

  if (!isLoggedIn.value) {
    return <LoginPage />
  }

  return (
    <div style={{ display: 'flex', minHeight: '100vh', backgroundColor: '#0f172a' }}>
      <Sidebar currentPath={currentPath.value} onNavigate={navigate} />
      <main style={{ flex: 1, overflowY: 'auto' }}>
        <AppRouter onNavigate={navigate} />
      </main>
    </div>
  )
}
