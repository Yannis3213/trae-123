import type { ProcessRecord } from '@/types'
import { User, Wrench, Shield, CheckCircle, XCircle, RefreshCw, FileText } from 'lucide-react'

function getActionIcon(action: string) {
  switch (action) {
    case 'create': return FileText
    case 'approve': return CheckCircle
    case 'return': return XCircle
    case 'sync': return RefreshCw
    case 'resubmit': return RefreshCw
    default: return FileText
  }
}

function getRoleColor(role: string) {
  switch (role) {
    case 'inspector': return 'border-blue-400 bg-blue-50'
    case 'engineer': return 'border-amber-400 bg-amber-50'
    case 'manager': return 'border-emerald-400 bg-emerald-50'
    default: return 'border-slate-400 bg-slate-50'
  }
}

function getRoleIcon(role: string) {
  switch (role) {
    case 'inspector': return User
    case 'engineer': return Wrench
    case 'manager': return Shield
    default: return User
  }
}

const actionLabels: Record<string, string> = {
  create: '创建',
  approve: '审核通过',
  return: '退回',
  sync: '归档同步',
  resubmit: '重新提交',
}

export function Timeline({ records }: { records: ProcessRecord[] }) {
  const sorted = [...records].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  )

  return (
    <div className="relative">
      {sorted.map((record, idx) => {
        const RoleIcon = getRoleIcon(record.role)
        const ActionIcon = getActionIcon(record.action)
        const colorClass = getRoleColor(record.role)
        const isLast = idx === sorted.length - 1

        return (
          <div key={record.id} className="flex gap-4 pb-6">
            <div className="flex flex-col items-center">
              <div className={`w-10 h-10 rounded-full border-2 flex items-center justify-center ${colorClass}`}>
                <RoleIcon size={16} />
              </div>
              {!isLast && <div className="w-0.5 flex-1 bg-slate-200 mt-1" />}
            </div>
            <div className="flex-1 min-w-0 pt-1">
              <div className="flex items-center gap-2 mb-1">
                <span className="font-medium text-slate-800">{record.handler}</span>
                <ActionIcon size={14} className="text-slate-500" />
                <span className="text-sm text-slate-600">{actionLabels[record.action] || record.action}</span>
              </div>
              {record.remark && (
                <p className="text-sm text-slate-500 mb-1">{record.remark}</p>
              )}
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <span>{record.from_status} → {record.to_status}</span>
                <span>|</span>
                <span>v{record.version_from} → v{record.version_to}</span>
                <span>|</span>
                <span>{record.created_at}</span>
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}
