import { createSignal, onMount, Show, For } from 'solid-js'
import { getCurrentUser, setCurrentUser, clearCurrentUser, login as apiLogin } from './utils/api'
import LoginPage from './pages/LoginPage.jsx'
import WorkOrderList from './pages/WorkOrderList.jsx'

export default function App() {
  const [user, setUser] = createSignal(null)
  const [showRoleSwitch, setShowRoleSwitch] = createSignal(false)

  onMount(() => {
    const saved = getCurrentUser()
    if (saved) setUser(saved)
  })

  const handleLogin = async (username, password) => {
    const res = await apiLogin(username, password)
    if (res.status === 200) {
      setCurrentUser(res.data)
      setUser(res.data)
      return true
    }
    return false
  }

  const handleLogout = () => {
    clearCurrentUser()
    setUser(null)
  }

  const switchUser = (u) => {
    setCurrentUser(u)
    setUser(u)
    setShowRoleSwitch(false)
  }

  return (
    <Show when={user()} fallback={<LoginPage onLogin={handleLogin} />}>
      <div class="app">
        <div class="header">
          <h1>🏢 物业服务中心 - 历史记录追溯报修工单系统</h1>
          <div class="user-info">
            <span>👤 {user()?.name}</span>
            <span class="role-tag">{user()?.role}</span>
            <button class="logout-btn" onClick={() => setShowRoleSwitch(!showRoleSwitch())}>切换角色</button>
            <button class="logout-btn" onClick={handleLogout}>退出</button>
          </div>
        </div>

        <Show when={showRoleSwitch()}>
          <div style="padding: 12px 24px; background: white; border-bottom: 1px solid #e5e7eb; display: flex; gap: 8px; align-items: center;">
            <span style="color: #6b7280; font-size: 13px;">快速切换演示账号：</span>
            <For each={[
              { id: 'u001', name: '赵登记', role: '报修登记员' },
              { id: 'u002', name: '钱审核', role: '报修审核主管' },
              { id: 'u003', name: '孙复核', role: '物业服务中心复核负责人' },
              { id: 'u004', name: '周管家', role: '客服管家' },
              { id: 'u005', name: '吴维修', role: '维修主管' },
              { id: 'u006', name: '郑项目', role: '项目经理' },
            ]}>
              {(u) => (
                <button
                  class="btn btn-sm btn-default"
                  onClick={() => switchUser(u)}
                  style={user()?.id === u.id ? 'background: #2563eb; color: white;' : ''}
                >
                  {u.name}（{u.role}）
                </button>
              )}
            </For>
          </div>
        </Show>

        <div class="main-content">
          <WorkOrderList user={user()} refreshKey={user()?.id} />
        </div>
      </div>
    </Show>
  )
}
