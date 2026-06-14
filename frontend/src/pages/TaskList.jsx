import { useState, useEffect, useMemo } from 'preact/hooks'
import { route } from 'preact-router'
import { useAuth } from '../context/AuthContext.jsx'
import { api } from '../utils/api.js'
import { toast } from '../components/Toast.jsx'
import Header from '../components/Header.jsx'

const statusLabels = {
  pending_review: '待审核',
  reviewed: '审核通过',
  synced: '已同步',
  returned: '退回补正',
}

const roleNames = {
  clerk: '客房登记员',
  supervisor: '客房审核主管',
  manager: '酒店集团复核负责人',
}

const typeLabels = {
  cleaning: '客房清扫',
  deep_clean: '深度清洁',
  turn_down: '夜床服务',
  maintenance: '维修复检',
}

const myTurnLabels = {
  clerk: '待我补正/提交',
  supervisor: '待我审核',
  manager: '待我复核',
}

function formatDeadline(deadline) {
  if (!deadline) return null
  const d = new Date(deadline)
  const now = new Date()
  const diffMs = d - now
  const diffHours = diffMs / (1000 * 60 * 60)
  const diffDays = diffHours / 24

  if (diffHours < 0) {
    const absDays = Math.abs(Math.floor(diffDays))
    return { text: `已逾期 ${absDays} 天`, className: 'overdue' }
  } else if (diffHours <= 24) {
    return { text: `还剩 ${Math.floor(diffHours)} 小时`, className: 'near' }
  } else {
    return { text: `还剩 ${Math.floor(diffDays)} 天`, className: '' }
  }
}

function TaskCard({ task, selected, onSelect, onClick, currentUser }) {
  const deadlineInfo = formatDeadline(task.deadline)
  const isMyTurn = task.current_handler_role === currentUser?.role && task.assigned_to === currentUser?.id
  const isTrackOnly = !isMyTurn && task.created_by === currentUser?.id
  const handlerLabel = task.assigned_to_name || roleNames[task.current_handler_role] || task.current_handler_role

  return (
    <div
      className={`task-card ${selected ? 'selected' : ''} ${isMyTurn ? 'my-turn' : ''} ${isTrackOnly ? 'track-only' : ''}`}
      onClick={onClick}
    >
      <div className="checkbox-cell" onClick={(e) => e.stopPropagation()}>
        <input
          type="checkbox"
          checked={selected}
          onChange={(e) => onSelect(task.id, e.target.checked)}
          disabled={!isMyTurn}
        />
      </div>
      <div className="task-card-top">
        <div className="room-number">🏠 {task.room_number}</div>
        <span className={`status-tag status-${task.status}`}>
          {statusLabels[task.status] || task.status}
        </span>
      </div>
      <div className="title">{task.title}</div>
      <span className="task-type">{typeLabels[task.task_type] || task.task_type}</span>
      <div className="handler-info">
        <span className={`handler-badge ${isMyTurn ? 'my-turn-badge' : ''}`}>
          {isMyTurn ? '👤 轮到我' : isTrackOnly ? '👁️ 追踪中' : `📋 ${handlerLabel}`}
        </span>
      </div>
      <div className="evidence-summary">
        <span className={`evidence-chip ${task.has_cleaning_evidence ? 'has' : 'missing'}`}>
          {task.has_cleaning_evidence ? '✓' : '✗'} 清扫
        </span>
        <span className={`evidence-chip ${task.has_quality_evidence ? 'has' : 'missing'}`}>
          {task.has_quality_evidence ? '✓' : '✗'} 质检
        </span>
        <span className={`evidence-chip ${task.has_status_evidence ? 'has' : 'missing'}`}>
          {task.has_status_evidence ? '✓' : '✗'} 房态
        </span>
      </div>
      {deadlineInfo && (
        <div className={`deadline ${deadlineInfo.className}`}>
          ⏰ {deadlineInfo.text}
          {task.is_overdue && <span className="overdue-responsible"> — 责任人: {handlerLabel}</span>}
        </div>
      )}
    </div>
  )
}

function BatchModal({ visible, onClose, tasks, onConfirm }) {
  const [remark, setRemark] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)

  if (!visible) return null

  const handleConfirm = async () => {
    setLoading(true)
    setResult(null)
    try {
      const res = await onConfirm(remark || undefined)
      setResult(res)
    } catch (err) {
      toast(err.message || '批量操作失败', 'error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>批量审核</h3>
        <p style={{ marginBottom: 12, fontSize: 13, color: '#6b7280' }}>
          已选择 <strong style={{ color: '#2563eb' }}>{tasks.length}</strong> 条任务进行批量审核
        </p>
        <div className="form-group">
          <label>备注（可选）</label>
          <textarea
            value={remark}
            onInput={(e) => setRemark(e.target.value)}
            placeholder="填写批量审核备注"
            rows={3}
          />
        </div>

        {result && (
          <div className="batch-result">
            <p style={{ marginBottom: 8, fontWeight: 600 }}>
              共 {result.total} 条，成功 {result.success_count} 条，失败 {result.failure_count} 条
            </p>
            {result.results.map((r, i) => (
              <div key={i} className={`batch-result-item ${r.success ? 'success' : 'failure'}`}>
                {r.success ? '✓' : '✗'} 房号 {r.room_number} — 处理人: {r.handler_name} — {r.message}
              </div>
            ))}
          </div>
        )}

        <div className="modal-actions">
          <button className="btn btn-default" onClick={onClose} disabled={loading}>
            {result ? '关闭' : '取消'}
          </button>
          {!result && (
            <button className="btn btn-primary" onClick={handleConfirm} disabled={loading || tasks.length === 0}>
              {loading ? '处理中...' : '确认批量审核'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

function CreateTaskModal({ visible, onClose, onCreate }) {
  const [form, setForm] = useState({
    room_number: '',
    title: '',
    description: '',
    task_type: 'cleaning',
    deadline: '',
  })
  const [loading, setLoading] = useState(false)

  if (!visible) return null

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.room_number || !form.title) {
      toast('请填写房号和标题', 'error')
      return
    }
    setLoading(true)
    try {
      const deadline = form.deadline ? new Date(form.deadline).toISOString() : undefined
      await onCreate({
        room_number: form.room_number,
        title: form.title,
        description: form.description || undefined,
        task_type: form.task_type,
        deadline,
      })
      toast('创建成功', 'success')
      onClose()
    } catch (err) {
      toast(err.message || '创建失败', 'error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>新建客房任务</h3>
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>房号 *</label>
            <input
              type="text"
              value={form.room_number}
              onInput={(e) => setForm({ ...form, room_number: e.target.value })}
              placeholder="如：1023"
            />
          </div>
          <div className="form-group">
            <label>任务类型</label>
            <select
              value={form.task_type}
              onInput={(e) => setForm({ ...form, task_type: e.target.value })}
            >
              <option value="cleaning">客房清扫</option>
              <option value="deep_clean">深度清洁</option>
              <option value="turn_down">夜床服务</option>
              <option value="maintenance">维修复检</option>
            </select>
          </div>
          <div className="form-group">
            <label>任务标题 *</label>
            <input
              type="text"
              value={form.title}
              onInput={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="简要描述任务"
            />
          </div>
          <div className="form-group">
            <label>任务描述</label>
            <textarea
              value={form.description}
              onInput={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="详细描述任务要求"
              rows={3}
            />
          </div>
          <div className="form-group">
            <label>截止时间</label>
            <input
              type="datetime-local"
              value={form.deadline}
              onInput={(e) => setForm({ ...form, deadline: e.target.value })}
            />
          </div>
          <div className="modal-actions">
            <button type="button" className="btn btn-default" onClick={onClose}>
              取消
            </button>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? '创建中...' : '创建任务'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default function TaskList() {
  const { user } = useAuth()
  const [tasks, setTasks] = useState([])
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(false)
  const [statusFilter, setStatusFilter] = useState('')
  const [roomFilter, setRoomFilter] = useState('')
  const [selectedIds, setSelectedIds] = useState(new Set())
  const [showBatchModal, setShowBatchModal] = useState(false)
  const [showCreateModal, setShowCreateModal] = useState(false)

  const loadData = async () => {
    setLoading(true)
    try {
      const [taskRes, statsRes] = await Promise.all([
        api.getTasks({ status: statusFilter || undefined, room_number: roomFilter || undefined, page_size: 100 }),
        api.getStats(),
      ])
      setTasks(taskRes.items)
      setStats(statsRes)
    } catch (err) {
      toast(err.message || '加载失败', 'error')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [statusFilter])

  const handleSearch = () => {
    loadData()
  }

  const handleReset = () => {
    setStatusFilter('')
    setRoomFilter('')
  }

  const { myTasks, normalTasks, nearTasks, overdueTasks } = useMemo(() => {
    const normal = []
    const near = []
    const overdue = []
    const my = []
    tasks.forEach((t) => {
      if (t.current_handler_role === user?.role && t.assigned_to === user?.id) {
        my.push(t)
      }
      if (t.is_overdue) {
        overdue.push(t)
      } else if (t.is_near_due) {
        near.push(t)
      } else {
        normal.push(t)
      }
    })
    return { myTasks: my, normalTasks: normal, nearTasks: near, overdueTasks: overdue }
  }, [tasks, user])

  const handleSelect = (id, checked) => {
    const newSet = new Set(selectedIds)
    if (checked) {
      newSet.add(id)
    } else {
      newSet.delete(id)
    }
    setSelectedIds(newSet)
  }

  const handleClickTask = (id) => {
    route(`/task/${id}`)
  }

  const handleBatchAudit = async (remark) => {
    const ids = Array.from(selectedIds)
    const res = await api.batchAudit({ task_ids: ids, remark })
    if (res.success_count > 0) {
      loadData()
      setSelectedIds(new Set())
    }
    return res
  }

  const handleCreateTask = async (data) => {
    await api.createTask(data)
    loadData()
  }

  const canCreate = user?.role === 'clerk'
  const canBatchAudit = user?.role === 'supervisor'
  const roleLabel = roleNames[user?.role] || ''

  const selectedTaskList = tasks.filter((t) => selectedIds.has(t.id))

  const myTurnCount = myTasks.length

  return (
    <div className="app-container">
      <Header />
      <div className="main-content">
        <div className="stats-bar">
          <div className="stat-card my-turn-card">
            <div className="label">👤 {myTurnLabels[user?.role] || '我的待办'}</div>
            <div className="value" style={{ color: '#7c3aed' }}>{myTurnCount}</div>
          </div>
          <div className="stat-card">
            <div className="label">全部任务</div>
            <div className="value">{stats?.total || 0}</div>
          </div>
          <div className="stat-card pending">
            <div className="label">待审核</div>
            <div className="value">{stats?.pending_review || 0}</div>
          </div>
          <div className="stat-card overdue">
            <div className="label">逾期/临期</div>
            <div className="value" style={{ fontSize: 20 }}>
              <span style={{ color: '#dc2626' }}>{stats?.overdue || 0}</span>
              <span style={{ color: '#9ca3af', fontSize: 14 }}>/</span>
              <span style={{ color: '#f59e0b' }}>{stats?.near_due || 0}</span>
            </div>
          </div>
          <div className="stat-card synced">
            <div className="label">已同步</div>
            <div className="value">{stats?.synced || 0}</div>
          </div>
        </div>

        {myTurnCount > 0 && (
          <div className="my-turn-section">
            <div className="my-turn-header">
              <h3>👤 {myTurnLabels[user?.role] || '我的待办'} ({myTurnCount})</h3>
              <span className="my-turn-hint">以下任务当前轮到您处理</span>
            </div>
            <div className="my-turn-list">
              {myTasks.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  selected={selectedIds.has(task.id)}
                  onSelect={handleSelect}
                  onClick={() => handleClickTask(task.id)}
                  currentUser={user}
                />
              ))}
            </div>
          </div>
        )}

        <div className="filter-bar">
          <div>
            <label>状态:</label>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">全部</option>
              <option value="pending_review">待审核</option>
              <option value="reviewed">审核通过</option>
              <option value="synced">已同步</option>
              <option value="returned">退回补正</option>
            </select>
          </div>
          <div>
            <label>房号:</label>
            <input
              type="text"
              placeholder="搜索房号"
              value={roomFilter}
              onInput={(e) => setRoomFilter(e.target.value)}
              style={{ width: 120 }}
            />
          </div>
          <div className="filter-actions">
            <button className="btn btn-default" onClick={handleReset}>重置</button>
            <button className="btn btn-primary" onClick={handleSearch}>🔍 查询</button>
            {canCreate && (
              <button className="btn btn-success" onClick={() => setShowCreateModal(true)}>
                + 新建任务
              </button>
            )}
            {canBatchAudit && selectedIds.size > 0 && (
              <button className="btn btn-warning" onClick={() => setShowBatchModal(true)}>
                批量审核 ({selectedIds.size})
              </button>
            )}
          </div>
        </div>

        <div className="three-columns">
          <div className="task-column column-normal">
            <div className="column-header">
              <h3>🟢 正常</h3>
              <span className="count">{normalTasks.length}</span>
            </div>
            <div className="task-list">
              {normalTasks.length === 0 ? (
                <div className="empty-state">
                  <div className="icon">📋</div>
                  <div>暂无正常任务</div>
                </div>
              ) : (
                normalTasks.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    selected={selectedIds.has(task.id)}
                    onSelect={handleSelect}
                    onClick={() => handleClickTask(task.id)}
                    currentUser={user}
                  />
                ))
              )}
            </div>
          </div>

          <div className="task-column column-near">
            <div className="column-header">
              <h3>🟡 临期 (24h内)</h3>
              <span className="count">{nearTasks.length}</span>
            </div>
            <div className="task-list">
              {nearTasks.length === 0 ? (
                <div className="empty-state">
                  <div className="icon">⏰</div>
                  <div>暂无临期任务</div>
                </div>
              ) : (
                nearTasks.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    selected={selectedIds.has(task.id)}
                    onSelect={handleSelect}
                    onClick={() => handleClickTask(task.id)}
                    currentUser={user}
                  />
                ))
              )}
            </div>
          </div>

          <div className="task-column column-overdue">
            <div className="column-header">
              <h3>🔴 逾期</h3>
              <span className="count">{overdueTasks.length}</span>
            </div>
            <div className="task-list">
              {overdueTasks.length === 0 ? (
                <div className="empty-state">
                  <div className="icon">✅</div>
                  <div>暂无逾期任务</div>
                </div>
              ) : (
                overdueTasks.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    selected={selectedIds.has(task.id)}
                    onSelect={handleSelect}
                    onClick={() => handleClickTask(task.id)}
                    currentUser={user}
                  />
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      <BatchModal
        visible={showBatchModal}
        onClose={() => setShowBatchModal(false)}
        tasks={selectedTaskList}
        onConfirm={handleBatchAudit}
      />

      <CreateTaskModal
        visible={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onCreate={handleCreateTask}
      />
    </div>
  )
}
