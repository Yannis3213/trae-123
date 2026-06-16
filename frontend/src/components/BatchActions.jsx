import { useState } from 'preact/hooks'
import { api } from '../services/api.js'

export default function BatchActions({ selectedIds, onComplete, onClear, userRole }) {
  const [loading, setLoading] = useState(false)
  const [remark, setRemark] = useState('')

  const handleBatch = async (action) => {
    if (selectedIds.length === 0) return

    setLoading(true)
    const res = await api.batchHandle({
      ids: selectedIds,
      action,
      remark: remark || undefined,
    })
    setLoading(false)

    if (res.code === 0) {
      const { success_ids, failed_ids } = res.data
      if (failed_ids.length > 0) {
        const failedMsgs = failed_ids.map(f => `ID${f.id}: ${f.reason}`).join('\n')
        alert(`批量操作完成\n成功: ${success_ids.length} 条\n失败: ${failed_ids.length} 条\n\n失败详情:\n${failedMsgs}`)
      } else {
        alert(`批量操作成功，共 ${success_ids.length} 条`)
      }
      onClear()
      onComplete()
    } else {
      alert(`操作失败: ${res.message}`)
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

  const actions = getAvailableActions()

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
            disabled={loading}
          >
            {loading ? '处理中...' : action.label}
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
