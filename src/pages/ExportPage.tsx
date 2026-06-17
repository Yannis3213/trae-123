import { useState } from 'react';
import { Download, FileDown, Eye } from 'lucide-react';
import { api } from '@/utils/api';
import {
  STATUS_MAP,
  COMPLAINT_TYPE_MAP,
} from '@/utils/constants';

const STATUS_OPTIONS = [
  { value: '', label: '全部状态' },
  ...Object.entries(STATUS_MAP).map(([k, v]) => ({ value: k, label: v })),
];

const TYPE_OPTIONS = [
  { value: '', label: '全部类型' },
  ...Object.entries(COMPLAINT_TYPE_MAP).map(([k, v]) => ({ value: k, label: v })),
];

export default function ExportPage() {
  const [status, setStatus] = useState('');
  const [complaintType, setComplaintType] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [previewCount, setPreviewCount] = useState<number | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  const buildQuery = () => {
    const params = new URLSearchParams();
    if (status) params.set('status', status);
    if (complaintType) params.set('complaint_type', complaintType);
    if (startDate) params.set('start_date', startDate);
    if (endDate) params.set('end_date', endDate);
    return params.toString();
  };

  const handlePreview = async () => {
    setPreviewLoading(true);
    setPreviewCount(null);
    try {
      const qs = buildQuery();
      const res = await api.get<{ count: number }>(`/export/preview${qs ? `?${qs}` : ''}`);
      setPreviewCount(res.count);
    } catch {
      setPreviewCount(null);
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const qs = buildQuery();
      const token = localStorage.getItem('token');
      const headers: Record<string, string> = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch(`/api/export${qs ? `?${qs}` : ''}`, { headers });
      if (!res.ok) throw new Error('导出失败');

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `complaints_export_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (e) {
      alert(e instanceof Error ? e.message : '导出失败');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-50 p-6">
      <div className="mx-auto max-w-4xl">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-zinc-900">数据导出</h1>
          <p className="mt-1 text-sm text-zinc-500">按条件筛选并导出投诉数据为 CSV 文件</p>
        </div>

        <div className="card p-6 mb-6">
          <h2 className="text-base font-semibold text-zinc-800 mb-4 flex items-center gap-2">
            <FileDown className="h-5 w-5 text-scenic-700" />
            筛选条件
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-zinc-700 mb-1">投诉状态</label>
              <select className="input-field" value={status} onChange={(e) => { setStatus(e.target.value); setPreviewCount(null); }}>
                {STATUS_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-zinc-700 mb-1">投诉类型</label>
              <select className="input-field" value={complaintType} onChange={(e) => { setComplaintType(e.target.value); setPreviewCount(null); }}>
                {TYPE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-zinc-700 mb-1">开始日期</label>
              <input
                type="date"
                className="input-field"
                value={startDate}
                onChange={(e) => { setStartDate(e.target.value); setPreviewCount(null); }}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-zinc-700 mb-1">结束日期</label>
              <input
                type="date"
                className="input-field"
                value={endDate}
                onChange={(e) => { setEndDate(e.target.value); setPreviewCount(null); }}
              />
            </div>
          </div>
        </div>

        <div className="card p-6 mb-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <button
                className="btn-secondary flex items-center gap-1.5"
                disabled={previewLoading}
                onClick={handlePreview}
              >
                <Eye className="h-4 w-4" />
                {previewLoading ? '查询中...' : '预览数量'}
              </button>
              {previewCount !== null && (
                <div className="text-sm text-zinc-700">
                  匹配 <span className="font-bold text-scenic-700 text-lg">{previewCount}</span> 条记录
                </div>
              )}
            </div>
            <button
              className="btn-primary flex items-center gap-1.5"
              disabled={exporting}
              onClick={handleExport}
            >
              <Download className="h-4 w-4" />
              {exporting ? '导出中...' : '导出 CSV'}
            </button>
          </div>
        </div>

        <div className="card p-5 bg-zinc-50 border-zinc-200">
          <h3 className="text-sm font-semibold text-zinc-700 mb-2">导出说明</h3>
          <ul className="text-xs text-zinc-500 space-y-1 list-disc list-inside">
            <li>导出格式为 CSV 文件，可使用 Excel 或 WPS 打开</li>
            <li>可按状态、类型、日期范围进行筛选</li>
            <li>日期范围筛选的是投诉创建时间</li>
            <li>不设置筛选条件时将导出全部数据</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
