import { useState, useEffect, useMemo } from 'preact/hooks'
import { route } from 'preact-router'
import { ticketApi, statisticsApi } from '../api/index.js'
import { useAuth } from '../context/auth.jsx'

const STATUS_GROUPS = [
  { key: 'pending_submit', label: '待提交', color: 'blue', statuses: ['pending_submit'] },
  { key: 'returned', label: '已退回', color: 'red', statuses: ['returned'] },
  { key: 'resubmitted', label: '重新提交', color: 'orange', statuses: ['resubmitted'] },
  { key: 'processing', label: '办理中', color: 'cyan', statuses: ['pending_audit', 'processing'] },
  { key: 'pending_archive', label: '待归档', color: 'blue', statuses: ['pending_archive'] },
  { key: 'archived', label: '已归档', color: 'green', statuses: ['archived'] },
]

const WARNING_LEVELS = [
  { value: '', label: '全部预警' },
  { value: 'normal', label: '普通' },
  { value: 'high', label: '高' },
  { value: 'urgent', label: '紧急' },
]

const COMPLAINT_TYPES = [
  { value: '', label: '全部类型' },
  { value: 'service', label: '服务质量' },
  { value: 'safety', label: '安全问题' },
  { value: 'attitude', label: '服务态度' },
  { value: 'clean', label: '环境卫生' },
]

function TicketList() {
  const { user } = useAuth()
  const [tickets, setTickets] = useState([])
  const [statistics, setStatistics] = useState(null)
  const [loading, setLoading] = useState(false)
  const [activeGroup, setActiveGroup] = useState('')
  const [keyword, setKeyword] = useState('')
  const [warningLevel, setWarningLevel] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize] = useState(10)
  const [total, setTotal] = useState(0)
  const [selectedIds, setSelectedIds] = useState([])
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [showReturnModal, setShowReturnModal] = useState(false)
  const [returnReason, setReturnReason] = useState('')
  const [viewMode, setViewMode] = useState('list')

  useEffect(() => {
    loadStatistics()
    loadTickets()
  }, [activeGroup, keyword, warningLevel, page])

  const loadStatistics = async () => {
    try {
      const data = await statisticsApi.get()
      setStatistics(data.statistics)
    } catch (err) {
      console.error('加载统计失败', err)
    }
  }

  const loadTickets = async () => {
    setLoading(true)
    try {
      const params = {
        page,
        page_size: pageSize,
      }
      if (activeGroup) {
        const group = STATUS_GROUPS.find((g) => g.key === activeGroup)
        if (group && group.statuses.length === 1) {
          params.status = group.statuses[0]
        }
      }
      if (keyword) params.keyword = keyword
      if (warningLevel) params.warning_level = warningLevel

      const data = await ticketApi.list(params)
      setTickets(data.tickets)
      setTotal(data.total)
    } catch (err) {
      console.error('加载工单列表失败', err)
    } finally {
      setLoading(false)
    }
  }

  const handleGroupClick = (groupKey) => {
    setActiveGroup(activeGroup === groupKey ? '' : groupKey)
    setPage(1)
    setSelectedIds([])
  }

  const goToDetail = (id) => {
    route(`/tickets/${id}`)
  }

  const toggleSelect = (id) => {
    if (selectedIds.includes(id)) {
      setSelectedIds(selectedIds.filter((i) => i !== id))
    } else {
      setSelectedIds([...selectedIds, id])
    }
  }

  const toggleSelectAll = () => {
    if (selectedIds.length === tickets.length) {
      setSelectedIds([])
    } else {
      setSelectedIds(tickets.map((t) => t.id))
    }
  }

  const handleBatchSubmit = async () => {
    if (selectedIds.length === 0) {
      alert('请先选择要提交的工单')
      return
    }
    if (!confirm(`确定批量提交 ${selectedIds.length} 条投诉工单？`)) return

    try {
      const result = await ticketApi.batchSubmit(selectedIds)
      sessionStorage.setItem('batchResult', JSON.stringify(result))
      route(`/batch-result?type=submit&batch_id=${result.batch_id}`)
    } catch (err) {
      alert(err.message)
    }
  }

  const handleBatchReturn = () => {
    if (selectedIds.length === 0) {
      alert('请先选择要退回的工单')
      return
    }
    setShowReturnModal(true)
  }

  const confirmBatchReturn = async () => {
    if (!returnReason.trim()) {
      alert('请输入退回原因')
      return
    }
    try {
      const result = await ticketApi.batchReturn(selectedIds, returnReason)
      setShowReturnModal(false)
      setReturnReason('')
      sessionStorage.setItem('batchResult', JSON.stringify(result))
      route(`/batch-result?type=return&batch_id=${result.batch_id}`)
    } catch (err) {
      alert(err.message)
    }
  }

  const totalPages = Math.ceil(total / pageSize)

  const canBatchSubmit = user.role === 'registrar'
  const canBatchReturn = user.role === 'auditor'

  const filteredTickets = useMemo(() => {
    if (!activeGroup || !tickets.length) return tickets
    const group = STATUS_GROUPS.find((g) => g.key === activeGroup)
    if (!group) return tickets
    if (group.statuses.length === 1) return tickets
    return tickets.filter((t) => group.statuses.includes(t.status))
  }, [tickets, activeGroup])

  const monthEndQueue = useMemo(() => {
    return tickets
      .filter((t) => t.status !== 'archived')
      .sort((a, b) => {
        const levelOrder = { urgent: 0, high: 1, normal: 2 }
        return levelOrder[a.warning_level] - levelOrder[b.warning_level]
      })
  }, [tickets])

  return (
    <div>
      <div class="page-title">投诉工单列表</div>

      <div class="tab-bar">
        <div
          class={`tab ${viewMode === 'list' ? 'active' : ''}`}
          onClick={() => setViewMode('list')}
        >
          列表视图
        </div>
        <div
          class={`tab ${viewMode === 'queue' ? 'active' : ''}`}
          onClick={() => setViewMode('queue')}
        >
          月底队列视图
        </div>
      </div>

      {statistics && (
        <div class="stats-grid">
          {STATUS_GROUPS.map((group) => {
            const count = group.statuses.reduce(
              (sum, s) => sum + (statistics.by_status[s] || 0),
              0
            )
            return (
              <div
                class={`stat-card ${group.color} ${activeGroup === group.key ? 'active' : ''}`}
                onClick={() => handleGroupClick(group.key)}
              >
                <div class="stat-label">{group.label}</div>
                <div class="stat-value">{count}</div>
              </div>
            )
          })}
        </div>
      )}

      <div class="toolbar">
        <div class="toolbar-left">
          {canBatchSubmit && (
            <button class="btn btn-primary" onClick={handleBatchSubmit}>
              批量提交
            </button>
          )}
          {canBatchReturn && (
            <button class="btn btn-warning" onClick={handleBatchReturn}>
              批量退回
            </button>
          )}
          {selectedIds.length > 0 && (
            <span style={{ color: '#666', fontSize: 13 }}>
              已选 {selectedIds.length} 条
            </span>
          )}
        </div>
        <div class="toolbar-right">
          {user.role === 'registrar' && (
            <button class="btn btn-success" onClick={() => setShowCreateModal(true)}>
              新建投诉工单
            </button>
          )}
          <button class="btn" onClick={loadTickets}>
            刷新
          </button>
        </div>
      </div>

      <div class="search-bar">
        <input
          type="text"
          placeholder="搜索工单号、乘客姓名、投诉内容..."
          value={keyword}
          onInput={(e) => setKeyword(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && (setPage(1), loadTickets())}
        />
        <select
          value={warningLevel}
          onChange={(e) => (setWarningLevel(e.target.value), setPage(1))}
        >
          {WARNING_LEVELS.map((opt) => (
            <option value={opt.value}>{opt.label}</option>
          ))}
        </select>
        <button class="btn btn-primary" onClick={() => (setPage(1), loadTickets())}>
          搜索
        </button>
      </div>

      {viewMode === 'list' ? (
        <div class="card">
          <div class="card-title">投诉工单列表</div>
          {loading ? (
            <div style={{ textAlign: 'center', padding: 40 }}>加载中...</div>
          ) : (
            <>
              <table>
                <thead>
                  <tr>
                    <th style={{ width: 40 }}>
                      <input
                        type="checkbox"
                        checked={selectedIds.length === tickets.length && tickets.length > 0}
                        onChange={toggleSelectAll}
                      />
                    </th>
                    <th>工单号</th>
                    <th>乘客姓名</th>
                    <th>线路</th>
                    <th>投诉类型</th>
                    <th>投诉内容</th>
                    <th>责任人</th>
                    <th>截止时间</th>
                    <th>预警等级</th>
                    <th>状态</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTickets.length === 0 ? (
                    <tr>
                      <td colSpan={11} style={{ textAlign: 'center', padding: 40, color: '#999' }}>
                        暂无投诉工单数据
                      </td>
                    </tr>
                  ) : (
                    filteredTickets.map((ticket) => (
                      <tr key={ticket.id}>
                        <td>
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(ticket.id)}
                            onChange={() => toggleSelect(ticket.id)}
                          />
                        </td>
                        <td>
                          <a href="#" onClick={(e) => { e.preventDefault(); goToDetail(ticket.id) }}>
                            {ticket.ticket_no}
                          </a>
                        </td>
                        <td>{ticket.passenger_name}</td>
                        <td>{ticket.bus_line}</td>
                        <td>{ticket.complaint_type_label}</td>
                        <td style={{ maxWidth: 200 }}>
                          <span title={ticket.complaint_content}>
                            {ticket.complaint_content.length > 30
                              ? ticket.complaint_content.slice(0, 30) + '...'
                              : ticket.complaint_content}
                          </span>
                        </td>
                        <td>{ticket.responsible_person || '-'}</td>
                        <td>{ticket.deadline || '-'}</td>
                        <td>
                          <span class={`warning-${ticket.warning_level}`}>
                            {ticket.warning_level_label}
                          </span>
                        </td>
                        <td>
                          <span class={`status-tag status-${ticket.status}`}>
                            {ticket.status_label}
                          </span>
                        </td>
                        <td>
                          <button
                            class="btn btn-sm"
                            onClick={() => goToDetail(ticket.id)}
                          >
                            详情
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>

              <div class="pagination">
                <span class="page-info">共 {total} 条</span>
                <button
                  onClick={() => setPage(Math.max(1, page - 1))}
                  disabled={page <= 1}
                >
                  上一页
                </button>
                <span class="page-info">
                  {page} / {totalPages || 1}
                </span>
                <button
                  onClick={() => setPage(Math.min(totalPages, page + 1))}
                  disabled={page >= totalPages}
                >
                  下一页
                </button>
              </div>
            </>
          )}
        </div>
      ) : (
        <div class="card month-end-queue">
          <div class="card-title">月底队列 - 按预警等级排序</div>
          <table>
            <thead>
              <tr>
                <th>工单号</th>
                <th>乘客</th>
                <th>线路</th>
                <th>投诉类型</th>
                <th>责任人</th>
                <th>截止时间</th>
                <th>预警等级</th>
                <th>投诉工单状态</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {monthEndQueue.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: 'center', padding: 40, color: '#999' }}>
                    月底队列为空
                  </td>
                </tr>
              ) : (
                monthEndQueue.map((ticket) => (
                  <tr key={ticket.id} class={ticket.warning_level === 'urgent' ? 'urgent' : ''}>
                    <td>
                      <a href="#" onClick={(e) => { e.preventDefault(); goToDetail(ticket.id) }}>
                        {ticket.ticket_no}
                      </a>
                    </td>
                    <td>{ticket.passenger_name}</td>
                    <td>{ticket.bus_line}</td>
                    <td>{ticket.complaint_type_label}</td>
                    <td>{ticket.responsible_person || '-'}</td>
                    <td>{ticket.deadline || '-'}</td>
                    <td>
                      <span class={`warning-${ticket.warning_level}`}>
                        ⚠ {ticket.warning_level_label}
                      </span>
                    </td>
                    <td>
                      <span class={`status-tag status-${ticket.status}`}>
                        {ticket.status_label}
                      </span>
                    </td>
                    <td>
                      <button class="btn btn-sm" onClick={() => goToDetail(ticket.id)}>
                        处理
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {showCreateModal && (
        <CreateTicketModal
          onClose={() => setShowCreateModal(false)}
          onSuccess={() => {
            setShowCreateModal(false)
            loadTickets()
            loadStatistics()
          }}
        />
      )}

      {showReturnModal && (
        <div class="modal-mask" onClick={() => setShowReturnModal(false)}>
          <div class="modal" onClick={(e) => e.stopPropagation()}>
            <div class="modal-title">批量退回投诉工单</div>
            <div class="form-group">
              <label>退回原因 <span class="required">*</span></label>
              <textarea
                value={returnReason}
                onInput={(e) => setReturnReason(e.target.value)}
                placeholder="请输入退回原因..."
                rows={4}
              />
            </div>
            <div class="modal-footer">
              <button class="btn" onClick={() => setShowReturnModal(false)}>
                取消
              </button>
              <button class="btn btn-warning" onClick={confirmBatchReturn}>
                确认退回
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function CreateTicketModal({ onClose, onSuccess }) {
  const [formData, setFormData] = useState({
    passenger_name: '',
    passenger_phone: '',
    bus_line: '',
    complaint_type: 'service',
    complaint_content: '',
    responsible_person: '',
    deadline: '',
    warning_level: 'normal',
  })
  const [loading, setLoading] = useState(false)

  const handleChange = (field, value) => {
    setFormData({ ...formData, [field]: value })
  }

  const handleSubmit = async () => {
    if (!formData.passenger_name || !formData.passenger_phone || !formData.bus_line || !formData.complaint_content) {
      alert('请填写必填项')
      return
    }
    setLoading(true)
    try {
      await ticketApi.create(formData)
      onSuccess()
    } catch (err) {
      alert(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div class="modal-mask" onClick={onClose}>
      <div class="modal" style={{ width: 600 }} onClick={(e) => e.stopPropagation()}>
        <div class="modal-title">新建投诉工单</div>

        <div class="form-row">
          <div class="form-group">
            <label>乘客姓名 <span class="required">*</span></label>
            <input
              type="text"
              value={formData.passenger_name}
              onInput={(e) => handleChange('passenger_name', e.target.value)}
            />
          </div>
          <div class="form-group">
            <label>乘客电话 <span class="required">*</span></label>
            <input
              type="text"
              value={formData.passenger_phone}
              onInput={(e) => handleChange('passenger_phone', e.target.value)}
            />
          </div>
        </div>

        <div class="form-row">
          <div class="form-group">
            <label>公交线路 <span class="required">*</span></label>
            <input
              type="text"
              value={formData.bus_line}
              onInput={(e) => handleChange('bus_line', e.target.value)}
            />
          </div>
          <div class="form-group">
            <label>投诉类型 <span class="required">*</span></label>
            <select
              value={formData.complaint_type}
              onChange={(e) => handleChange('complaint_type', e.target.value)}
            >
              {COMPLAINT_TYPES.filter((t) => t.value).map((opt) => (
                <option value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>
        </div>

        <div class="form-group">
          <label>投诉内容 <span class="required">*</span></label>
          <textarea
            value={formData.complaint_content}
            onInput={(e) => handleChange('complaint_content', e.target.value)}
            rows={3}
          />
        </div>

        <div class="form-row">
          <div class="form-group">
            <label>责任人</label>
            <input
              type="text"
              value={formData.responsible_person}
              onInput={(e) => handleChange('responsible_person', e.target.value)}
            />
          </div>
          <div class="form-group">
            <label>截止时间</label>
            <input
              type="date"
              value={formData.deadline}
              onInput={(e) => handleChange('deadline', e.target.value)}
            />
          </div>
        </div>

        <div class="form-group">
          <label>预警等级</label>
          <select
            value={formData.warning_level}
            onChange={(e) => handleChange('warning_level', e.target.value)}
          >
            {WARNING_LEVELS.filter((t) => t.value).map((opt) => (
              <option value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </div>

        <div class="modal-footer">
          <button class="btn" onClick={onClose}>
            取消
          </button>
          <button class="btn btn-primary" onClick={handleSubmit} disabled={loading}>
            {loading ? '创建中...' : '创建投诉工单'}
          </button>
        </div>
      </div>
    </div>
  )
}

export default TicketList
