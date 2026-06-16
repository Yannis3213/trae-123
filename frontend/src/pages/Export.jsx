import { useState } from 'react'
import { exportCSV } from '../api/client'
import './Export.css'

export default function Export() {
  const [exporting, setExporting] = useState(false)

  async function handleExport() {
    setExporting(true)
    try {
      await exportCSV()
    } catch (err) {
      alert('导出失败: ' + err.message)
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="export-page">
      <h2>数据导出</h2>
      <div className="card export-card">
        <p>导出所有加工单数据为 CSV 文件</p>
        <button className="btn btn-primary" onClick={handleExport} disabled={exporting}>
          {exporting ? '导出中...' : '导出 CSV'}
        </button>
      </div>
    </div>
  )
}
