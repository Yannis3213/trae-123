import { useState, useEffect } from 'preact/hooks'
import { Routes, Route, useNavigate } from 'react-router-dom'
import { getCurrentUser, setCurrentUser, listUsers, seedData } from './api.js'
import OrderList from './pages/OrderList.jsx'
import OrderDetail from './pages/OrderDetail.jsx'

export const roleLabels = {
  fabric_registrar: '面料采购登记员',
  fabric_supervisor: '面料采购审核主管',
  order_follower: '跟单员',
  pattern_supervisor: '版房主管',
  factory_reviewer: '服装加工厂复核负责人'
}

export const statusLabels = {
  pending_verification: '待核验',
  verification_failed: '核验失败',
  verification_completed: '核验完成',
  supplement_required: '待补正',
  pending_cutting_receipt: '待裁剪领用补录',
  pending_follower_confirm: '待跟单员确认',
  pending_pattern_confirm: '待版房主管确认',
  pending_final_archive: '待厂长复核归档',
  archived: '已归档'
}

export const archiveStatusLabels = {
  not_archived: '未归档',
  pending_archive: '待归档',
  archived: '已归档'
}

export default function App() {
  const [currentUser, setUser] = useState(null)
  const [users, setUsers] = useState([])
  const navigate = useNavigate()

  useEffect(() => {
    const user = getCurrentUser()
    if (user) {
      setUser(user)
    }
    loadUsers()
  }, [])

  const loadUsers = async () => {
    try {
      const data = await listUsers()
      setUsers(data)
      if (data.length > 0 && !getCurrentUser()) {
        handleUserChange(data[0])
      }
    } catch (e) {
      try {
        await seedData()
        const data = await listUsers()
        setUsers(data)
        if (data.length > 0) {
          handleUserChange(data[0])
        }
      } catch (err) {
        console.error('加载用户失败', err)
      }
    }
  }

  const handleUserChange = (user) => {
    setUser(user)
    setCurrentUser(user)
  }

  const goToList = () => navigate('/orders')

  return (
    <div className="app-container">
      <header className="header">
        <h1>服装加工厂-月底集中处理面料采购单系统</h1>
        <div className="user-info">
          <span>当前角色：</span>
          <select
            className="role-select"
            value={currentUser?.username || ''}
            onChange={(e) => {
              const user = users.find(u => u.username === e.target.value)
              if (user) handleUserChange(user)
            }}
          >
            {users.map(u => (
              <option key={u.username} value={u.username}>
                {u.name} ({roleLabels[u.role]})
              </option>
            ))}
          </select>
        </div>
      </header>

      <main className="main-content">
        <Routes>
          <Route path="/" element={<OrderList currentUser={currentUser} />} />
          <Route path="/orders" element={<OrderList currentUser={currentUser} />} />
          <Route path="/orders/:id" element={<OrderDetail currentUser={currentUser} />} />
        </Routes>
      </main>
    </div>
  )
}
