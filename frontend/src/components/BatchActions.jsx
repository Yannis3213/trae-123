import { useState, useMemo } from 'preact/hooks'
import { api } from '../services/api.js'

export default function BatchActions({ selectedIds, selectedOrders = [], onComplete, onClear, userRole }) {
  const [loading, setLoading] = useState(false)
  const [remark, setRemark] = useState('')

  const getActionStats = (action) => {
    const validIds = selectedOrders
      .filter(o => o.allowed_actions && Array.isArray(o.allowed_actions) && o.allowed_actions.includes(action))
      .map(o => o.id)
    const invalid = selectedIds.length - validIds.length
    return { valid: validIds.length, invalid, validIds }
  }

  const handleBatch = async (action) => {
    if (selectedIds.length === 0) return

    const stats = getActionStats(action)
    const actionLabel = action === 'handle' ? '批量办理' : '批量复核通过'

    if (stats.valid === 0) {
      alert(`当前所选订单中没有可执行「${actionLabel}」操作的订单\n\n请选择包含「${actionLabel.replace('批量', '')}」权限的询价单`)
      return
    }

    if (stats.invalid > 0) {
      const ok = confirm(`所选 ${selectedIds.length} 条订单中，${stats.valid} 条包含「${actionLabel.replace('批量', '')}」权限可执行，${stats.invalid} 条无权限将被跳过。是否继续？`)
      if (!ok) return
    }

    setLoading(true)
    const res = await api.batchHandle({
      ids: stats.validIds,
      action,
      remark: remark || undefined,
    })
    setLoading(false)

    if (res.code === 0) {
      const { success_ids, failed_ids } = res.data
      const forbiddenCount = failed_ids.filter(f =>
        f.reason.includes('责任链越权') || f.reason.includes('权限不足')
      ).length

      if (failed_ids.length > 0) {
        const forbiddenMsgs = failed_ids
          .filter(f => f.reason.includes('责任链越权') || f.reason.includes('权限不足'))
          .map(f => `ID${f.id}: ${f.reason}`)
          .join('\n')
        const otherMsgs = failed_ids
          .filter(f => !f.reason.includes('责任链越权') && !f.reason.includes('权限不足'))
          .map(f => `ID${f.id}: ${f.reason}`)
          .join('\n')

        let msg = `批量操作完成\n成功: ${success_ids.length} 条\n失败: ${failed_ids.length} 条`
        if (forbiddenCount > 0) {
          msg += `（其中越权拦截 ${forbiddenCount} 条）`
        }
        if (forbiddenMsgs) msg += `\n\n越权拦截详情:\n${forbiddenMsgs}`
        if (otherMsgs) msg += `\n\n其他失败详情:\n${otherMsgs}`

        alert(msg)
      } else {
        alert(`✅ 批量操作成功，共 ${success_ids.length} 条`)
      }
      onClear()
      onComplete()
    } else if (res.http_status === 403) {
      alert(`🔒 批量操作被权限拦截：${res.message}\n\n已自动刷新列表，请确认您的操作范围`)
      onClear()
      onComplete()
    } else {
      if (!res.http_status || (res.http_status !== 409)) {
        alert(`❌ 操作失败: ${res.message}`)
      }
    }
  }

  const getAvailableActions = () => {
    switch (userRole) {
      case 'inquiry_supervisor':
        return [
          { key: 'handle', label: '批量办理', type: 'primary' },
        ]
      case 'b2b_reviewer':
        return [
          { key: 'review_pass', label: '批量复核通过', type: 'primary' },
        ]
      default:
        return []
    }
  }

  const actions = useMemo(() => {
    return getAvailableActions().map(a => {
      const stats = getActionStats(a.key)
      return { ...a, ...stats }
    })
  }, [selectedIds, selectedOrders, userRole])

  if (actions.length === 0) return null

  return (
    <div className="batch-actions">
      <span className="batch-info">
        已选择 <strong>{selectedIds.length}</strong> 条询价单
      </span>
      <div className="batch-actions-list">
        {actions.map(action => (
          <button
            key={action.key}
            className={`batch-btn batch-${action.type}`}
            onClick={() => handleBatch(action.key)}
            disabled={loading || action.valid === 0}
            title={action.valid === 0 ? `当前无可${action.label.replace('批量', '')}的订单（需包含对应 allowed_actions 权限）` : ''}
          >
            {loading ? '处理中...' : `${action.label} (${action.valid})`}
          </button>
        ))}
        <button className="batch-btn batch-cancel" onClick={onClear}>
          取消选择
        </button>
      </div>
      <input
        type="text"
        className="batch-remark"
        placeholder="批量备注（可选）"
        value={remark}
        onInput={(e) => setRemark(e.target.value)}
      />

      <style jsx>{`
        .batch-actions {
          background: #e6f7ff;
          border: 1px solid #91d5ff;
          border-radius: 8px;
          padding: 12px 16px;
          display: flex;
          align-items: center;
          gap: 16px;
        }
        .batch-info {
          font-size: 13px;
          color: #1890ff;
        }
        .batch-info strong {
          font-size: 15px;
          margin: 0 2px;
        }
        .batch-actions-list {
          display: flex;
          gap: 10px;
        }
        .batch-btn {
          padding: 6px 14px;
          border-radius: 5px;
          font-size: 13px;
          border: 1px solid #d1d5db;
          background: #fff;
          cursor: pointer;
          transition: all 0.2s;
        }
        .batch-btn:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }
        .batch-primary {
          background: #1890ff;
          color: #fff;
          border-color: #1890ff;
        }
        .batch-primary:hover {
          background: #40a9ff;
        }
        .batch-cancel {
          color: #6b7280;
        }
        .batch-cancel:hover {
          color: #1f2937;
        }
        .batch-remark {
          flex: 1;
          padding: 6px 10px;
          border: 1px solid #d1d5db;
          border-radius: 5px;
          font-size: 13px;
          outline: none;
        }
        .batch-remark:focus {
          border-color: #1890ff;
        }
      `}</style>
    </div>
  )
}
