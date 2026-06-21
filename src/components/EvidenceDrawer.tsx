import { X, FileText, ShoppingCart, ClipboardCheck } from 'lucide-react'
import type { EvidenceSummary } from '@/types'

interface EvidenceDrawerProps {
  open: boolean
  onClose: () => void
  evidences: EvidenceSummary[]
  loading?: boolean
}

const EVIDENCE_CONFIG = {
  supplier_quote: { label: '供应商报价', icon: FileText, color: 'text-emerald-400' },
  purchase_order: { label: '采购下单', icon: ShoppingCart, color: 'text-blue-400' },
  arrival_inspection: { label: '到货验收', icon: ClipboardCheck, color: 'text-amber-400' },
} as const

export default function EvidenceDrawer({ open, onClose, evidences, loading }: EvidenceDrawerProps) {
  const grouped = {
    supplier_quote: evidences.filter(e => e.evidence_type === 'supplier_quote'),
    purchase_order: evidences.filter(e => e.evidence_type === 'purchase_order'),
    arrival_inspection: evidences.filter(e => e.evidence_type === 'arrival_inspection'),
  }

  return (
    <>
      {open && (
        <div className="fixed inset-0 bg-black/50 z-40" onClick={onClose} />
      )}
      <div
        className={`fixed top-0 right-0 h-full w-96 bg-gray-800 border-l border-gray-700 z-50 transform transition-transform duration-300 ease-in-out ${
          open ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between p-4 border-b border-gray-700">
          <h2 className="text-lg font-semibold text-white">证据摘要</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-white transition-colors">
            <X size={20} />
          </button>
        </div>
        <div className="p-4 overflow-y-auto h-[calc(100%-60px)]">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <div className="animate-spin h-8 w-8 border-2 border-emerald-500 border-t-transparent rounded-full" />
            </div>
          ) : (
            <div className="space-y-4">
              {(Object.keys(EVIDENCE_CONFIG) as Array<keyof typeof EVIDENCE_CONFIG>).map((type) => {
                const config = EVIDENCE_CONFIG[type]
                const items = grouped[type]
                const Icon = config.icon
                return (
                  <div key={type} className="bg-gray-900 rounded-lg p-4">
                    <div className="flex items-center gap-2 mb-3">
                      <Icon size={18} className={config.color} />
                      <h3 className="font-medium text-white">{config.label}</h3>
                      {items.length > 0 && (
                        <span className="ml-auto text-xs text-gray-400 bg-gray-700 px-2 py-0.5 rounded-full">
                          {items.length} 条
                        </span>
                      )}
                    </div>
                    {items.length === 0 ? (
                      <p className="text-sm text-gray-500">暂无数据</p>
                    ) : (
                      <div className="space-y-2">
                        {items.map((item) => (
                          <div key={item.id} className="text-sm text-gray-300 bg-gray-800 rounded p-3">
                            <p>{item.summary}</p>
                            {item.attachment_ids.length > 0 && (
                              <p className="text-xs text-gray-500 mt-1">
                                📎 {item.attachment_ids.length} 个附件
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </>
  )
}
