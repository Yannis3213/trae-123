import { createSignal, onMount, Show } from 'solid-js'
import { api, getCurrentUser, clearAuth, setAuth, roleMap } from './api.js'
import LoginPage from './pages/LoginPage.jsx'
import ApplicationList from './pages/ApplicationList.jsx'
import ApplicationDetail from './pages/ApplicationDetail.jsx'
import ReturnTracking from './pages/ReturnTracking.jsx'
import ReviewPage from './pages/ReviewPage.jsx'

export default function App() {
  const [user, setUser] = createSignal(null)
  const [currentPage, setCurrentPage] = createSignal('list')
  const [selectedId, setSelectedId] = createSignal(null)
  const [loading, setLoading] = createSignal(true)

  onMount(async () => {
    const savedUser = getCurrentUser()
    if (savedUser) {
      try {
        const me = await api.getMe()
        if (me) {
          setUser(me)
        }
      } catch {
        clearAuth()
      }
    }
    setLoading(false)
  })

  const handleLogin = (token, userData) => {
    setAuth(token, userData)
    setUser(userData)
  }

  const handleLogout = () => {
    clearAuth()
    setUser(null)
  }

  const handleViewDetail = (id) => {
    setSelectedId(id)
    setCurrentPage('detail')
  }

  const handleBackToList = () => {
    setCurrentPage('list')
    setSelectedId(null)
  }

  if (loading()) {
    return <div class="app"><div style="padding: 40px; text-align: center;">加载中...</div></div>
  }

  if (!user()) {
    return <LoginPage onLogin={handleLogin} />
  }

  const navItems = []
  if (user().role === 'registrar') {
    navItems.push({ key: 'list', label: '馆际互借', icon: '📚' })
    navItems.push({ key: 'tracking', label: '归还跟踪', icon: '📦' })
  } else if (user().role === 'supervisor') {
    navItems.push({ key: 'list', label: '申请审核', icon: '✅' })
    navItems.push({ key: 'tracking', label: '归还跟踪', icon: '📦' })
  } else if (user().role === 'reviewer') {
    navItems.push({ key: 'list', label: '馆际互借', icon: '📚' })
    navItems.push({ key: 'review', label: '复核归档', icon: '🔍' })
    navItems.push({ key: 'tracking', label: '归还跟踪', icon: '📦' })
  }

  return (
    <div class="app">
      <div class="topbar">
        <h1>📚 图书馆-月底集中处理互借申请系统</h1>
        <div class="user-info">
          <span>{user().name}</span>
          <span class="role-badge">{roleMap[user().role]}</span>
          <button onClick={handleLogout}>退出</button>
        </div>
      </div>

      <div class="layout">
        <div class="sidebar">
          {navItems.map(item => (
            <div
              class={'nav-item ' + (currentPage() === item.key ? 'active' : '')}
              onClick={() => {
                setCurrentPage(item.key)
                setSelectedId(null)
              }}
            >
              <span>{item.icon}</span>
              <span>{item.label}</span>
            </div>
          ))}
        </div>

        <div class="main">
          <Show when={currentPage() === 'list'}>
            <ApplicationList
              user={user()}
              onViewDetail={handleViewDetail}
            />
          </Show>
          <Show when={currentPage() === 'detail'}>
            <ApplicationDetail
              id={selectedId()}
              user={user()}
              onBack={handleBackToList}
              onRefresh={() => {}}
            />
          </Show>
          <Show when={currentPage() === 'tracking'}>
            <ReturnTracking
              user={user()}
              onViewDetail={handleViewDetail}
            />
          </Show>
          <Show when={currentPage() === 'review'}>
            <ReviewPage
              user={user()}
              onViewDetail={handleViewDetail}
            />
          </Show>
        </div>
      </div>
    </div>
  )
}
