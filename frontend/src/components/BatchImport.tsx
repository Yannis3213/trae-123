import { useState, useCallback } from 'react';
import {
  Upload, FileSpreadsheet, CheckCircle, XCircle,
  AlertTriangle, Copy, FileUp, Loader2
} from 'lucide-react';

interface ImportRow {
  id: string;
  batchId: string;
  complaintNo: string;
  rawData: string;
  status: 'success' | 'failed' | 'duplicate' | 'diff';
  errorMessage: string | null;
  diffDetail: string | null;
  isDuplicate: boolean;
}

interface ValidationSummary {
  totalRows: number;
  successCount: number;
  failCount: number;
  diffCount: number;
  duplicateCount: number;
}

export default function BatchImport() {
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [importRows, setImportRows] = useState<ImportRow[]>([]);
  const [validationSummary, setValidationSummary] = useState<ValidationSummary | null>(null);
  const [batchId, setBatchId] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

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
    if (droppedFile && /\.(xlsx|csv)$/i.test(droppedFile.name)) {
      setFile(droppedFile);
    } else {
      alert('仅支持 .xlsx 或 .csv 文件');
    }
  }, []);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (selected) {
      setFile(selected);
    }
  };

  const getAuthHeaders = (): Record<string, string> => {
    const token = localStorage.getItem('token');
    if (token) return { 'Authorization': `Bearer ${token}` };
    return {};
  };

  const handleUpload = async () => {
    if (!file) return;
    setUploading(true);
    setUploadProgress(0);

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

      setBatchId(batch.id);
      setValidationSummary({
        totalRows: batch.totalRows,
        successCount: batch.successCount,
        failCount: batch.failCount,
        diffCount: batch.diffCount,
        duplicateCount: batch.duplicateCount,
      });

      const previewRes = await fetch(`/api/import/${batch.id}/preview`, {
        headers: { ...getAuthHeaders() },
      });
      if (previewRes.ok) {
        const previewData = await previewRes.json();
        setImportRows(previewData.rows || []);
      }
    } catch (e: any) {
      alert(e.message || '上传失败');
    } finally {
      setUploading(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!batchId) return;
    try {
      const res = await fetch(`/api/import/${batchId}/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      });
      if (!res.ok) throw new Error('确认导入失败');
      alert('导入成功');
      setFile(null);
      setImportRows([]);
      setValidationSummary(null);
      setBatchId(null);
    } catch (e: any) {
      alert(e.message || '确认导入失败');
    }
  };

  const statusIcon = (status: string) => {
    switch (status) {
      case 'success':
        return <CheckCircle className="w-4 h-4 text-green-500" />;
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
      success: '成功',
      failed: '失败',
      diff: '差异',
      duplicate: '重复',
    };
    return map[status] || status;
  };

  return (
    <div className="space-y-5">
      <h2 className="text-lg font-semibold text-gray-900">批量导入</h2>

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
          <p className="text-xs text-gray-400">支持 .xlsx / .csv 格式</p>
          <input
            type="file"
            accept=".xlsx,.csv"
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
        <div className="grid grid-cols-4 gap-4">
          <div className="card p-4 text-center">
            <CheckCircle className="w-6 h-6 text-green-500 mx-auto mb-1" />
            <p className="text-2xl font-bold text-gray-900">{validationSummary.successCount}</p>
            <p className="text-xs text-gray-500">成功</p>
          </div>
          <div className="card p-4 text-center">
            <XCircle className="w-6 h-6 text-red-500 mx-auto mb-1" />
            <p className="text-2xl font-bold text-gray-900">{validationSummary.failCount}</p>
            <p className="text-xs text-gray-500">失败</p>
          </div>
          <div className="card p-4 text-center">
            <AlertTriangle className="w-6 h-6 text-yellow-500 mx-auto mb-1" />
            <p className="text-2xl font-bold text-gray-900">{validationSummary.diffCount}</p>
            <p className="text-xs text-gray-500">差异</p>
          </div>
          <div className="card p-4 text-center">
            <Copy className="w-6 h-6 text-orange-500 mx-auto mb-1" />
            <p className="text-2xl font-bold text-gray-900">{validationSummary.duplicateCount}</p>
            <p className="text-xs text-gray-500">重复</p>
          </div>
        </div>
      )}

      {importRows.length > 0 && (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200">
                  <th className="px-4 py-3 text-left text-gray-600 font-medium">投诉单号</th>
                  <th className="px-4 py-3 text-left text-gray-600 font-medium">状态</th>
                  <th className="px-4 py-3 text-left text-gray-600 font-medium">错误信息</th>
                  <th className="px-4 py-3 text-left text-gray-600 font-medium">差异详情</th>
                </tr>
              </thead>
              <tbody>
                {importRows.map((row) => (
                  <tr key={row.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="px-4 py-3 font-mono text-gray-600">{row.complaintNo}</td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1.5">
                        {statusIcon(row.status)}
                        {statusLabel(row.status)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-red-500">{row.errorMessage || '-'}</td>
                    <td className="px-4 py-3">
                      {row.diffDetail ? (
                        <span className="text-xs text-yellow-700">{row.diffDetail}</span>
                      ) : (
                        <span className="text-gray-300">-</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="p-4 flex justify-end border-t border-gray-100">
            <button onClick={handleConfirmImport} className="btn-primary flex items-center gap-1.5">
              <CheckCircle className="w-4 h-4" />
              确认导入
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
