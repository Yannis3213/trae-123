import { useState } from 'react'
import { api } from '../lib/api'
import type { PartItem } from '../lib/types'

interface CreateOrderModalProps {
  onClose: () => void
  onCreated: () => void
}

const emptyPart = (): PartItem => ({
  part_name: '',
  part_no: '',
  quantity: 1,
  unit_price: 0,
  remark: '',
})

export function CreateOrderModal({ onClose, onCreated }: CreateOrderModalProps) {
  const [customerName, setCustomerName] = useState('')
  const [vehicleModel, setVehicleModel] = useState('')
  const [plateNumber, setPlateNumber] = useState('')
  const [vin, setVin] = useState('')
  const [deadline, setDeadline] = useState('')
  const [remark, setRemark] = useState('')
  const [parts, setParts] = useState<PartItem[]>([emptyPart()])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const updatePart = (idx: number, field: keyof PartItem, value: string | number) => {
    setParts((prev) => {
      const updated = [...prev]
      updated[idx] = { ...updated[idx], [field]: value }
      return updated
    })
  }

  const addPart = () => setParts((prev) => [...prev, emptyPart()])
  const removePart = (idx: number) => {
    if (parts.length <= 1) return
    setParts((prev) => prev.filter((_, i) => i !== idx))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (!customerName || !vehicleModel || !plateNumber) {
      setError('请填写客户姓名、车型和车牌号')
      return
    }
    const validParts = parts.filter((p) => p.part_name && p.part_no)
    if (validParts.length === 0) {
      setError('请至少添加一个备件')
      return
    }
    setLoading(true)
    try {
      await api.post('/api/orders', {
        customer_name: customerName,
        vehicle_model: vehicleModel,
        plate_number: plateNumber,
        vin: vin || undefined,
        deadline: deadline || undefined,
        remark: remark || undefined,
        parts_list: validParts,
      })
      onCreated()
    } catch (err: any) {
      setError(err?.message ?? '创建失败')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative bg-white rounded-lg shadow-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-gray-900">新建备件订单</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">✕</button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">客户姓名 <span className="text-red-500">*</span></label>
              <input type="text" value={customerName} onChange={(e) => setCustomerName(e.target.value)}
                className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" required />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">车型 <span className="text-red-500">*</span></label>
              <input type="text" value={vehicleModel} onChange={(e) => setVehicleModel(e.target.value)}
                className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" required />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">车牌号 <span className="text-red-500">*</span></label>
              <input type="text" value={plateNumber} onChange={(e) => setPlateNumber(e.target.value)}
                className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" required />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">车架号</label>
              <input type="text" value={vin} onChange={(e) => setVin(e.target.value)}
                className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">截止日期</label>
            <input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)}
              className="border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-sm font-medium text-gray-700">备件清单</label>
              <button type="button" onClick={addPart} className="text-sm text-blue-600 hover:text-blue-700">+ 添加备件</button>
            </div>
            <div className="space-y-2">
              {parts.map((part, idx) => (
                <div key={idx} className="flex items-center gap-2 p-2 bg-gray-50 rounded-md">
                  <input type="text" value={part.part_name} onChange={(e) => updatePart(idx, 'part_name', e.target.value)}
                    placeholder="备件名称" className="flex-1 border border-gray-300 rounded px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500" />
                  <input type="text" value={part.part_no} onChange={(e) => updatePart(idx, 'part_no', e.target.value)}
                    placeholder="备件编号" className="w-28 border border-gray-300 rounded px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500" />
                  <input type="number" value={part.quantity} onChange={(e) => updatePart(idx, 'quantity', Number(e.target.value))}
                    min={1} className="w-20 border border-gray-300 rounded px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500" />
                  <input type="number" value={part.unit_price} onChange={(e) => updatePart(idx, 'unit_price', Number(e.target.value))}
                    min={0} step={0.01} className="w-24 border border-gray-300 rounded px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500" />
                  <span className="w-20 text-sm text-gray-600 text-right">¥{(part.quantity * part.unit_price).toFixed(2)}</span>
                  <input type="text" value={part.remark ?? ''} onChange={(e) => updatePart(idx, 'remark', e.target.value)}
                    placeholder="备注" className="w-24 border border-gray-300 rounded px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500" />
                  <button type="button" onClick={() => removePart(idx)} className="text-red-400 hover:text-red-600 text-sm">✕</button>
                </div>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">备注</label>
            <textarea value={remark} onChange={(e) => setRemark(e.target.value)} rows={3}
              className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
          {error && <div className="text-red-600 text-sm bg-red-50 p-3 rounded-md">{error}</div>}
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={onClose} className="px-4 py-2 border border-gray-300 rounded-md text-sm text-gray-600 hover:bg-gray-50">取消</button>
            <button type="submit" disabled={loading} className="px-4 py-2 bg-blue-600 text-white rounded-md text-sm hover:bg-blue-700 disabled:opacity-50">
              {loading ? '提交中...' : '提交订单'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
