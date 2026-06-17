import { useState, useCallback, useMemo } from 'react';
import {
  Upload, FileSpreadsheet, CheckCircle, XCircle,
  AlertTriangle, Copy, FileUp, Loader2, ArrowRight,
  Database, CheckCheck
} from 'lucide-react';

interface ImportRow {
  id: string;
  batchId: string;
  complaintNo: string;
  complaintId: string | null;
  customerName: string | null;
  rawBatch: string | null;
  rawData: string;
  status: 'success' | 'failed' | 'duplicate' | 'diff' | 'imported';
  errorMessage: string | null;
  reason: string | null;
  interceptTime: string | null;
  diffDetail: string | null;
  isDuplicate: boolean;
}

interface StatusCounts {
  totalRows: number;
  pendingCount: number;
  importedCount: number;
  duplicateCount: number;
  diffCount: number;
  failedCount: number;
}

type ValidationSummary = StatusCounts;

interface ConfirmResult {
  imported: number;
  skipped: number;
  duplicates: number;
  importedCount: number;
  duplicatesCount: number;
  duplicateNos: string[];
  rows: ImportRow[];
  batch: ValidationSummary & { id: string; batchNo: string };
}

export default function BatchImport() {
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [importRows, setImportRows] = useState<ImportRow[]>([]);
  const [validationSummary, setValidationSummary] = useState<ValidationSummary | null>(null);
  const [batchId, setBatchId] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [confirmResult, setConfirmResult] = useState<ConfirmResult | null>(null);
  const [confirming, setConfirming] = useState(false);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const droppedFile = e.dataTransfer.files[0];
    if (droppedFile && /\.(xlsx|xls|csv)$/i.test(droppedFile.name)) {
      setFile(droppedFile);
      setConfirmResult(null);
    } else {
      alert('仅支持 .xlsx / .xls / .csv 文件');
    }
  }, []);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (selected) {
      setFile(selected);
      setConfirmResult(null);
    }
  };

  const getAuthHeaders = (): Record<string, string> => {
    const token = localStorage.getItem('token');
    if (token) return { 'Authorization': `Bearer ${token}` };
    return {};
  };

  const cardCounts = useMemo(() => {
    const counts: StatusCounts = {
      totalRows: importRows.length,
      pendingCount: 0,
      importedCount: 0,
      duplicateCount: 0,
      diffCount: 0,
      failedCount: 0,
    };
    for (const r of importRows) {
      switch (r.status) {
        case 'success':
          counts.pendingCount++;
          break;
        case 'imported':
          counts.importedCount++;
          break;
        case 'duplicate':
          counts.duplicateCount++;
          break;
        case 'diff':
          counts.diffCount++;
          break;
        case 'failed':
          counts.failedCount++;
          break;
      }
    }
    return counts;
  }, [importRows]);

  const displaySummary = validationSummary && validationSummary.totalRows === cardCounts.totalRows ? validationSummary : cardCounts;

  const renderDiffDetail = (row: ImportRow) => {
    if (!row.diffDetail) return <span className="text-gray-300">-</span>;
    let parsed: any = null;
    try {
      parsed = JSON.parse(row.diffDetail);
    } catch {}
    if (parsed && typeof parsed === 'object') {
      const keys = Object.keys(parsed);
      return (
        <span className="text-xs text-yellow-700 bg-yellow-50 px-2 py-1 rounded">
          {keys.length} 处字段差异
        </span>
      );
    }
    if (/^[0-9a-f-]{30,}$/.test(row.diffDetail)) {
      return <span className="text-gray-300">-</span>;
    }
    return (
      <span className="text-xs text-yellow-700 bg-yellow-50 px-2 py-1 rounded">
        {row.diffDetail}
      </span>
    );
  };

  const handleUpload = async () => {
    if (!file) return;
    setUploading(true);
    setUploadProgress(0);
    setConfirmResult(null);

    const formData = new FormData();
    formData.append('file', file);

    try {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/import/upload');
      const token = localStorage.getItem('token');
      if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);

      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) {
          setUploadProgress(Math.round((e.loaded / e.total) * 100));
        }
      };

      const batch = await new Promise<any>((resolve, reject) => {
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(JSON.parse(xhr.responseText));
          } else {
            reject(new Error('上传失败'));
          }
        };
        xhr.onerror = () => reject(new Error('上传失败'));
        xhr.send(formData);
      });

      const resolvedBatchId = batch.batchId || batch.id;
      setBatchId(resolvedBatchId);
      setValidationSummary({
        totalRows: batch.totalRows ?? batch.rows?.length ?? 0,
        pendingCount: batch.pendingCount ?? batch.successCount ?? 0,
        importedCount: batch.importedCount ?? 0,
        failedCount: batch.failedCount ?? batch.failCount ?? 0,
        diffCount: batch.diffCount ?? 0,
        duplicateCount: batch.duplicateCount ?? 0,
      });

      if (batch.rows && batch.rows.length > 0) {
        setImportRows(batch.rows);
      } else {
        const previewRes = await fetch(`/api/import/${resolvedBatchId}/preview`, {
          headers: { ...getAuthHeaders() },
        });
        if (previewRes.ok) {
          const previewData = await previewRes.json();
          setImportRows(previewData.rows || []);
        }
      }
    } catch (e: any) {
      alert(e.message || '上传失败');
    } finally {
      setUploading(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!batchId) return;
    setConfirming(true);
    try {
      const res = await fetch(`/api/import/${batchId}/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      });
      if (!res.ok) throw new Error('确认导入失败');
      const result: ConfirmResult = await res.json();
      setConfirmResult(result);

      if (result.rows && result.rows.length > 0) {
        setImportRows(result.rows);
      }
      setValidationSummary({
        totalRows: result.totalRows ?? result.rows?.length ?? (displaySummary.totalRows),
        pendingCount: result.pendingCount ?? 0,
        importedCount: result.importedCount ?? result.imported ?? 0,
        failedCount: result.failedCount ?? 0,
        diffCount: result.diffCount ?? 0,
        duplicateCount: result.duplicateCount ?? result.duplicatesCount ?? 0,
      });

      let msg = `导入完成：成功入库 ${result.importedCount ?? result.imported} 条`;
      if (result.duplicatesCount > 0 || result.duplicateNos?.length > 0) {
        msg += `，重复拦截 ${result.duplicatesCount ?? result.duplicates} 条`;
      }
      if (result.skipped > 0) {
        msg += `，跳过 ${result.skipped} 条`;
      }
      if (result.duplicateNos && result.duplicateNos.length > 0) {
        msg += `\n重复单号：${result.duplicateNos.join('、')}\n可在台账管理中查看详情。`;
      }
      alert(msg);
    } catch (e: any) {
      alert(e.message || '确认导入失败');
    } finally {
      setConfirming(false);
    }
  };

  const handleReset = () => {
    setFile(null);
    setImportRows([]);
    setValidationSummary(null);
    setBatchId(null);
    setConfirmResult(null);
  };

  const statusIcon = (status: string) => {
    switch (status) {
      case 'success':
        return <CheckCircle className="w-4 h-4 text-green-500" />;
      case 'imported':
        return <CheckCheck className="w-4 h-4 text-emerald-600" />;
      case 'failed':
        return <XCircle className="w-4 h-4 text-red-500" />;
      case 'diff':
        return <AlertTriangle className="w-4 h-4 text-yellow-500" />;
      case 'duplicate':
        return <Copy className="w-4 h-4 text-orange-500" />;
      default:
        return null;
    }
  };

  const statusLabel = (status: string) => {
    const map: Record<string, string> = {
      success: '待入库',
      imported: '已入库',
      failed: '失败',
      diff: '差异',
      duplicate: '重复',
    };
    return map[status] || status;
  };

  const statusClass = (status: string) => {
    const map: Record<string, string> = {
      success: 'text-green-600',
      imported: 'text-emerald-700',
      failed: 'text-red-600',
      diff: 'text-yellow-600',
      duplicate: 'text-orange-600',
    };
    return map[status] || 'text-gray-600';
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-gray-900">批量导入</h2>
        <a href="/ledger" className="inline-flex items-center gap-1 text-sm text-primary-600 hover:text-primary-800">
          台账管理
          <ArrowRight className="w-4 h-4" />
        </a>
      </div>

      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`card p-8 border-2 border-dashed transition-colors ${
          isDragOver ? 'border-primary-400 bg-primary-50' : 'border-gray-300'
        }`}
      >
        <div className="flex flex-col items-center justify-center">
          <FileSpreadsheet className={`w-12 h-12 mb-3 ${isDragOver ? 'text-primary-500' : 'text-gray-300'}`} />
          <p className="text-sm text-gray-600 mb-1">拖拽文件到此处，或点击选择文件</p>
          <p className="text-xs text-gray-400">支持 .xlsx / .xls / .csv 格式</p>
          <input
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleFileSelect}
            className="mt-3 text-sm text-gray-500 file:mr-2 file:py-1.5 file:px-4 file:rounded-[6px] file:border-0 file:text-sm file:bg-primary-50 file:text-primary-700 hover:file:bg-primary-100"
          />
        </div>
      </div>

      {file && !validationSummary && (
        <div className="card p-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <FileUp className="w-5 h-5 text-primary-600" />
            <div>
              <p className="text-sm font-medium text-gray-900">{file.name}</p>
              <p className="text-xs text-gray-400">{(file.size / 1024).toFixed(1)} KB</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleReset}
              className="btn-outline text-sm"
              disabled={uploading}
            >
              取消
            </button>
            <button
              onClick={handleUpload}
              disabled={uploading}
              className="btn-primary flex items-center gap-1.5 disabled:opacity-60"
            >
              {uploading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
              {uploading ? '上传中...' : '开始上传'}
            </button>
          </div>
        </div>
      )}

      {uploading && (
        <div className="card p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm text-gray-600">上传进度</span>
            <span className="text-sm font-medium text-primary-700">{uploadProgress}%</span>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-2">
            <div
              className="bg-primary-600 h-2 rounded-full transition-all duration-300"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
        </div>
      )}

      {validationSummary && (
        <div>
          <div className="grid grid-cols-5 gap-3">
            <div className="card p-3 text-center border-l-4 border-emerald-500">
              <CheckCheck className="w-5 h-5 text-emerald-500 mx-auto mb-1" />
              <p className="text-xl font-bold text-gray-900">{displaySummary.importedCount ?? 0}</p>
              <p className="text-xs text-gray-500">已入库</p>
            </div>
            <div className="card p-3 text-center border-l-4 border-green-500">
              <CheckCircle className="w-5 h-5 text-green-500 mx-auto mb-1" />
              <p className="text-xl font-bold text-gray-900">{displaySummary.pendingCount ?? displaySummary.successCount ?? 0}</p>
              <p className="text-xs text-gray-500">待入库</p>
            </div>
            <div className="card p-3 text-center border-l-4 border-red-500">
              <XCircle className="w-5 h-5 text-red-500 mx-auto mb-1" />
              <p className="text-xl font-bold text-gray-900">{displaySummary.failedCount}</p>
              <p className="text-xs text-gray-500">失败</p>
            </div>
            <div className="card p-3 text-center border-l-4 border-yellow-500">
              <AlertTriangle className="w-5 h-5 text-yellow-500 mx-auto mb-1" />
              <p className="text-xl font-bold text-gray-900">{displaySummary.diffCount}</p>
              <p className="text-xs text-gray-500">差异</p>
            </div>
            <div className="card p-3 text-center border-l-4 border-orange-500">
              <Copy className="w-5 h-5 text-orange-500 mx-auto mb-1" />
              <p className="text-xl font-bold text-gray-900">{displaySummary.duplicateCount}</p>
              <p className="text-xs text-gray-500">重复</p>
            </div>
          </div>

          {confirmResult && (
            <div className={`mt-4 card p-4 border ${
              confirmResult.duplicatesCount > 0 || confirmResult.duplicates > 0
                ? 'bg-yellow-50 border-yellow-200'
                : 'bg-green-50 border-green-200'
            }`}>
              <div className="flex items-center gap-2">
                {confirmResult.duplicatesCount > 0 || confirmResult.duplicates > 0 ? (
                  <AlertTriangle className="w-5 h-5 text-yellow-600" />
                ) : (
                  <CheckCircle className="w-5 h-5 text-green-600" />
                )}
                <span className={`text-sm font-medium ${
                  confirmResult.duplicatesCount > 0 || confirmResult.duplicates > 0
                    ? 'text-yellow-800'
                    : 'text-green-800'
                }`}>
                  导入完成：成功入库 {confirmResult.importedCount ?? confirmResult.imported} 条
                  {(confirmResult.duplicatesCount > 0 || confirmResult.duplicates > 0) && (
                    <>，重复拦截 {confirmResult.duplicatesCount ?? confirmResult.duplicates} 条</>
                  )}
                  {confirmResult.skipped > 0 && <>，跳过 {confirmResult.skipped} 条</>}
                </span>
              </div>
              {confirmResult.duplicateNos && confirmResult.duplicateNos.length > 0 && (
                <div className="mt-2 text-xs text-yellow-700">
                  重复单号：{confirmResult.duplicateNos.join('、')}
                  <br />
                  可在<span className="font-medium">台账管理</span>中查看详情。
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {importRows.length > 0 && (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200">
                  <th className="px-4 py-3 text-left text-gray-600 font-medium">投诉单号</th>
                  <th className="px-4 py-3 text-left text-gray-600 font-medium">客户姓名</th>
                  <th className="px-4 py-3 text-left text-gray-600 font-medium">原始批次</th>
                  <th className="px-4 py-3 text-left text-gray-600 font-medium">状态</th>
                  <th className="px-4 py-3 text-left text-gray-600 font-medium">拦截/入库时间</th>
                  <th className="px-4 py-3 text-left text-gray-600 font-medium">关联投诉单</th>
                  <th className="px-4 py-3 text-left text-gray-600 font-medium">原因</th>
                  <th className="px-4 py-3 text-left text-gray-600 font-medium">差异详情</th>
                </tr>
              </thead>
              <tbody>
                {importRows.map((row) => (
                  <tr key={row.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="px-4 py-3 font-mono text-gray-600">{row.complaintNo}</td>
                    <td className="px-4 py-3 text-gray-800">{row.customerName || '-'}</td>
                    <td className="px-4 py-3 font-mono text-primary-700 text-xs">{row.rawBatch || '-'}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center gap-1.5 font-medium ${statusClass(row.status)}`}>
                        {statusIcon(row.status)}
                        {statusLabel(row.status)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-500 text-xs">
                      {row.status === 'imported' || row.status === 'duplicate' || row.status === 'diff'
                        ? (row.interceptTime || '-')
                        : '-'}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {row.status === 'imported' && row.complaintId ? (
                        <a
                          href={`/complaint/${row.complaintId}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-primary-700 hover:text-primary-900 font-mono"
                        >
                          <Database className="w-3.5 h-3.5" />
                          查看详情
                        </a>
                      ) : row.status === 'duplicate' || row.status === 'diff' ? (
                        <span className="text-gray-400">已存在</span>
                      ) : (
                        <span className="text-gray-300">-</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {row.status === 'failed' ? (
                        <span className="text-red-600">{row.errorMessage || row.reason || '-'}</span>
                      ) : row.status === 'duplicate' || row.status === 'diff' ? (
                        <span className="text-orange-600">{row.reason || row.errorMessage || '-'}</span>
                      ) : row.status === 'imported' ? (
                        <span className="text-emerald-600">已成功入库</span>
                      ) : (
                        <span className="text-gray-400">-</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {renderDiffDetail(row)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="p-4 flex justify-between items-center border-t border-gray-100">
            <button onClick={handleReset} className="btn-outline">
              重新上传
            </button>
            <button
              onClick={handleConfirmImport}
              disabled={confirming || displaySummary.pendingCount === 0}
              className="btn-primary flex items-center gap-1.5 disabled:opacity-50"
            >
              {confirming ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle className="w-4 h-4" />
              )}
              确认导入（{displaySummary.pendingCount || 0} 条）
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
