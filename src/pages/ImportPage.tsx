import { useState, useRef, useCallback } from 'react';
import { Upload, FileSpreadsheet, CheckCircle, AlertTriangle, XCircle, RefreshCw, Clock } from 'lucide-react';
import { api } from '@/utils/api';

interface ConflictItem {
  id: number;
  row_index: number;
  field: string;
  existing_value: string;
  new_value: string;
  complaint_id?: number;
  resolved?: boolean;
}

interface FailedItem {
  id: number;
  row_index: number;
  reason: string;
  data: string;
}

interface UploadResult {
  importId: number;
  total: number;
  inserted: number;
  updated: number;
  conflicts: ConflictItem[];
  failed: FailedItem[];
}

interface HistoryItem {
  id: number;
  filename: string;
  total: number;
  success: number;
  failed: number;
  status: string;
  created_at: string;
}

const MODE_OPTIONS = [
  { value: 'new_only', label: '仅新增' },
  { value: 'overwrite', label: '覆盖更新' },
  { value: 'mixed', label: '混合模式' },
];

export default function ImportPage() {
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState('new_only');
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState<UploadResult | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [retriedId, setRetriedId] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [conflictResolutions, setConflictResolutions] = useState<Record<number, boolean>>({});
  const inputRef = useRef<HTMLInputElement>(null);

  const fetchHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const res = await api.get<HistoryItem[]>('/import/history');
      setHistory(res);
    } catch {
      setHistory([]);
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  const handleFileSelect = (f: File) => {
    const ext = f.name.split('.').pop()?.toLowerCase();
    if (ext === 'csv' || ext === 'xlsx' || ext === 'xls') {
      setFile(f);
      setResult(null);
    } else {
      alert('仅支持 CSV 或 Excel 文件');
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files[0];
    if (f) handleFileSelect(f);
  };

  const handleUpload = async () => {
    if (!file) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('mode', mode);
      const res = await api.upload<UploadResult>('/import/upload', formData);
      setResult(res);
      const resolutions: Record<number, boolean> = {};
      res.conflicts.forEach((c) => {
        resolutions[c.id] = false;
      });
      setConflictResolutions(resolutions);
      fetchHistory();
    } catch (e) {
      alert(e instanceof Error ? e.message : '上传失败');
    } finally {
      setUploading(false);
    }
  };

  const handleConfirm = async () => {
    if (!result) return;
    setConfirming(true);
    try {
      const conflicts = result.conflicts.map((c) => ({
        conflictId: c.id,
        resolved: conflictResolutions[c.id] ?? false,
      }));
      await api.post('/import/confirm', { importId: result.importId, conflicts });
      setResult(null);
      setFile(null);
      setConflictResolutions({});
      fetchHistory();
    } catch (e) {
      alert(e instanceof Error ? e.message : '确认失败');
    } finally {
      setConfirming(false);
    }
  };

  const handleRetry = async (id: number) => {
    setRetriedId(id);
    try {
      const res = await api.post<{ failed: FailedItem[] }>(`/import/retry/${id}`);
      if (result) {
        setResult({ ...result, failed: res.failed });
      }
      fetchHistory();
    } catch (e) {
      alert(e instanceof Error ? e.message : '重试失败');
    } finally {
      setRetriedId(null);
    }
  };

  const stats = result
    ? [
        { label: '总计', value: result.total, icon: FileSpreadsheet, color: 'bg-scenic-50 text-scenic-700' },
        { label: '新增', value: result.inserted, icon: CheckCircle, color: 'bg-green-50 text-green-700' },
        { label: '更新', value: result.updated, icon: RefreshCw, color: 'bg-blue-50 text-blue-700' },
        { label: '冲突', value: result.conflicts.length, icon: AlertTriangle, color: 'bg-amber-50 text-amber-700' },
        { label: '失败', value: result.failed.length, icon: XCircle, color: 'bg-red-50 text-red-700' },
      ]
    : [];

  return (
    <div className="min-h-screen bg-zinc-50 p-6">
      <div className="mx-auto max-w-5xl">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-zinc-900">批量导入</h1>
          <p className="mt-1 text-sm text-zinc-500">上传 CSV/Excel 文件批量导入游客投诉数据</p>
        </div>

        <div className="card p-6 mb-6">
          <div
            className={`relative border-2 border-dashed rounded-xl p-10 text-center transition-colors cursor-pointer ${
              dragOver ? 'border-scenic-500 bg-scenic-50' : 'border-zinc-300 hover:border-scenic-400 hover:bg-zinc-50'
            }`}
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            onClick={() => inputRef.current?.click()}
          >
            <input
              ref={inputRef}
              type="file"
              accept=".csv,.xlsx,.xls"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFileSelect(f);
              }}
            />
            <Upload className="mx-auto h-10 w-10 text-scenic-600 mb-3" />
            {file ? (
              <div>
                <p className="text-sm font-medium text-zinc-800">{file.name}</p>
                <p className="text-xs text-zinc-500 mt-1">{(file.size / 1024).toFixed(1)} KB</p>
              </div>
            ) : (
              <div>
                <p className="text-sm font-medium text-zinc-700">拖拽文件到此处，或点击选择文件</p>
                <p className="text-xs text-zinc-400 mt-1">支持 CSV、Excel（.xlsx/.xls）格式</p>
              </div>
            )}
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-4">
            <div>
              <label className="block text-sm font-medium text-zinc-700 mb-1">导入模式</label>
              <select
                className="input-field w-40"
                value={mode}
                onChange={(e) => setMode(e.target.value)}
              >
                {MODE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>
            <div className="self-end">
              <button
                className="btn-primary flex items-center gap-1.5"
                disabled={!file || uploading}
                onClick={handleUpload}
              >
                <Upload className="h-4 w-4" />
                {uploading ? '上传中...' : '开始上传'}
              </button>
            </div>
          </div>
        </div>

        {result && (
          <div className="mb-6">
            <div className="grid grid-cols-5 gap-4 mb-6">
              {stats.map((s) => (
                <div key={s.label} className={`card p-4 ${s.color}`}>
                  <div className="flex items-center gap-2 mb-1">
                    <s.icon className="h-4 w-4" />
                    <span className="text-xs font-medium">{s.label}</span>
                  </div>
                  <p className="text-2xl font-bold">{s.value}</p>
                </div>
              ))}
            </div>

            {result.conflicts.length > 0 && (
              <div className="card mb-4 overflow-hidden">
                <div className="px-4 py-3 border-b border-zinc-100 bg-amber-50/60">
                  <h3 className="text-sm font-semibold text-amber-800 flex items-center gap-1.5">
                    <AlertTriangle className="h-4 w-4" />
                    冲突列表（勾选表示接受新值覆盖，否则保留已有值）
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-zinc-100 bg-zinc-50/80">
                        <th className="px-4 py-2.5 text-left font-medium text-zinc-600 w-16">
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              className="accent-scenic-700"
                              checked={result.conflicts.filter((c) => !c.resolved).every((c) => conflictResolutions[c.id])}
                              onChange={(e) => {
                                const allChecked = e.target.checked;
                                const newResolutions: Record<number, boolean> = {};
                                result.conflicts.forEach((c) => {
                                  if (!c.resolved) {
                                    newResolutions[c.id] = allChecked;
                                  }
                                });
                                setConflictResolutions({ ...conflictResolutions, ...newResolutions });
                              }}
                            />
                            全选
                          </label>
                        </th>
                        <th className="px-4 py-2.5 text-left font-medium text-zinc-600">行号</th>
                        <th className="px-4 py-2.5 text-left font-medium text-zinc-600">字段</th>
                        <th className="px-4 py-2.5 text-left font-medium text-zinc-600">已有值</th>
                        <th className="px-4 py-2.5 text-left font-medium text-zinc-600">新值</th>
                        <th className="px-4 py-2.5 text-left font-medium text-zinc-600">状态</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {result.conflicts.map((c) => (
                        <tr key={c.id} className={`hover:bg-zinc-50/60 ${c.resolved ? 'opacity-70' : ''}`}>
                          <td className="px-4 py-2.5">
                            <input
                              type="checkbox"
                              className="accent-scenic-700 h-4 w-4"
                              checked={c.resolved || (conflictResolutions[c.id] ?? false)}
                              disabled={c.resolved}
                              onChange={(e) => {
                                setConflictResolutions((prev) => ({
                                  ...prev,
                                  [c.id]: e.target.checked,
                                }));
                              }}
                            />
                          </td>
                          <td className="px-4 py-2.5 text-zinc-800">{c.row_index}</td>
                          <td className="px-4 py-2.5 text-zinc-800">{c.field}</td>
                          <td className="px-4 py-2.5 text-zinc-600">{c.existing_value}</td>
                          <td className="px-4 py-2.5 text-amber-700 font-medium">{c.new_value}</td>
                          <td className="px-4 py-2.5">
                            {c.resolved ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium bg-green-100 text-green-700">
                                已解决
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium bg-amber-100 text-amber-700">
                                待处理
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {result.failed.length > 0 && (
              <div className="card mb-4 overflow-hidden">
                <div className="px-4 py-3 border-b border-zinc-100 bg-red-50/60">
                  <h3 className="text-sm font-semibold text-red-800 flex items-center gap-1.5">
                    <XCircle className="h-4 w-4" />
                    失败列表
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-zinc-100 bg-zinc-50/80">
                        <th className="px-4 py-2.5 text-left font-medium text-zinc-600">行号</th>
                        <th className="px-4 py-2.5 text-left font-medium text-zinc-600">原因</th>
                        <th className="px-4 py-2.5 text-left font-medium text-zinc-600">数据</th>
                        <th className="px-4 py-2.5 text-left font-medium text-zinc-600">操作</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {result.failed.map((f) => (
                        <tr key={f.id} className="hover:bg-zinc-50/60">
                          <td className="px-4 py-2.5 text-zinc-800">{f.row_index}</td>
                          <td className="px-4 py-2.5 text-red-700">{f.reason}</td>
                          <td className="px-4 py-2.5 text-zinc-600 max-w-[300px] truncate">{f.data}</td>
                          <td className="px-4 py-2.5">
                            <button
                              className="text-xs text-scenic-700 hover:text-scenic-900 font-medium flex items-center gap-1"
                              disabled={retriedId === f.id}
                              onClick={() => handleRetry(f.id)}
                            >
                              <RefreshCw className={`h-3 w-3 ${retriedId === f.id ? 'animate-spin' : ''}`} />
                              重试
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="flex justify-end">
              <button className="btn-primary" disabled={confirming} onClick={handleConfirm}>
                {confirming ? '确认中...' : '确认导入'}
              </button>
            </div>
          </div>
        )}

        <div className="card overflow-hidden">
          <div className="px-4 py-3 border-b border-zinc-100 bg-zinc-50/80">
            <h3 className="text-sm font-semibold text-zinc-800 flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-zinc-500" />
              导入历史
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-zinc-100 bg-zinc-50/80">
                  <th className="px-4 py-2.5 text-left font-medium text-zinc-600">文件名</th>
                  <th className="px-4 py-2.5 text-left font-medium text-zinc-600">总计</th>
                  <th className="px-4 py-2.5 text-left font-medium text-zinc-600">成功</th>
                  <th className="px-4 py-2.5 text-left font-medium text-zinc-600">失败</th>
                  <th className="px-4 py-2.5 text-left font-medium text-zinc-600">状态</th>
                  <th className="px-4 py-2.5 text-left font-medium text-zinc-600">导入时间</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {historyLoading ? (
                  <tr><td colSpan={6} className="px-4 py-8 text-center text-zinc-400">加载中...</td></tr>
                ) : history.length === 0 ? (
                  <tr><td colSpan={6} className="px-4 py-8 text-center text-zinc-400">暂无导入记录</td></tr>
                ) : (
                  history.map((h) => {
                    const statusConfig: Record<string, { label: string; className: string }> = {
                      completed: { label: '已完成', className: 'bg-green-100 text-green-700' },
                      processing: { label: '处理中', className: 'bg-blue-100 text-blue-700' },
                      failed: { label: '失败', className: 'bg-red-100 text-red-700' },
                    };
                    const cfg = statusConfig[h.status] || statusConfig.completed;
                    return (
                      <tr key={h.id} className="hover:bg-zinc-50/60">
                        <td className="px-4 py-2.5 text-zinc-800">{h.filename}</td>
                        <td className="px-4 py-2.5 text-zinc-800">{h.total}</td>
                        <td className="px-4 py-2.5 text-green-700">{h.success}</td>
                        <td className="px-4 py-2.5 text-red-700">{h.failed}</td>
                        <td className="px-4 py-2.5">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-medium ${cfg.className}`}>
                            {cfg.label}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-zinc-500 whitespace-nowrap">{h.created_at}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
