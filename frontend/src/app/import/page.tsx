'use client';

import { useState, useCallback } from 'react';
import { Upload, FileSpreadsheet, AlertCircle, CheckCircle2 } from 'lucide-react';
import Sidebar from '@/components/Sidebar';
import ProtectedRoute from '@/components/ProtectedRoute';
import { api } from '@/lib/api';
import type { ImportValidationResult } from '@/lib/types';

export default function ImportPage() {
  const [file, setFile] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [batchId, setBatchId] = useState<number | null>(null);
  const [uploadResult, setUploadResult] = useState<{ batch_id: number; batch_no: string; total_count: number; passed_count: number; failed_count: number; has_errors: boolean; errors: ImportValidationResult[] } | null>(null);
  const [importResult, setImportResult] = useState<{ success: boolean; batch_id: number; batch_no: string; imported_count: number } | null>(null);
  const [error, setError] = useState('');

  const handleFileDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const droppedFile = e.dataTransfer.files[0];
    if (droppedFile) {
      setFile(droppedFile);
      setBatchId(null);
      setUploadResult(null);
      setImportResult(null);
      setError('');
    }
  }, []);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (selected) {
      setFile(selected);
      setBatchId(null);
      setUploadResult(null);
      setImportResult(null);
      setError('');
    }
  };

  const handleUpload = async () => {
    if (!file) return;
    setUploading(true);
    setError('');
    try {
      const formData = new FormData();
      formData.append('file', file);
      const result = await api.upload<{ batch_id: number; batch_no: string; total_count: number; passed_count: number; failed_count: number; has_errors: boolean; errors: ImportValidationResult[] }>('/api/import/upload', formData);
      setBatchId(result.batch_id);
      setUploadResult(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : '上传失败');
    } finally {
      setUploading(false);
    }
  };

  const handleConfirm = async () => {
    if (!batchId) return;
    setUploading(true);
    setError('');
    try {
      const result = await api.post<{ success: boolean; batch_id: number; batch_no: string; imported_count: number }>('/api/import/confirm', { batch_id: batchId });
      setImportResult(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : '确认失败');
    } finally {
      setUploading(false);
    }
  };

  const hasErrors = uploadResult?.has_errors === true;

  return (
    <ProtectedRoute allowedRoles={['registrar']}>
      <div className="flex min-h-screen">
        <Sidebar />
        <main className="flex-1 ml-60 p-6">
          <h1 className="text-xl font-bold text-gray-800 mb-6">批量导入</h1>

          <div
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleFileDrop}
            className={`border-2 border-dashed rounded-lg p-12 text-center transition-colors ${
              dragOver ? 'border-[#1652f0] bg-blue-50' : 'border-gray-300 bg-white'
            }`}
          >
            <FileSpreadsheet size={48} className="mx-auto text-gray-400 mb-4" />
            <p className="text-gray-600 mb-2">拖放文件到此处，或点击选择文件</p>
            <p className="text-sm text-gray-400 mb-4">支持 .csv, .xlsx, .xls 格式</p>
            <label className="inline-flex items-center gap-2 px-4 py-2 bg-[#1652f0] text-white rounded-md text-sm cursor-pointer hover:bg-[#1244cc]">
              <Upload size={16} />
              选择文件
              <input type="file" accept=".csv,.xlsx,.xls" className="hidden" onChange={handleFileSelect} />
            </label>
          </div>

          {file && (
            <div className="mt-4 bg-white border border-gray-200 rounded-lg shadow-sm p-4">
              <div className="flex items-center gap-3">
                <FileSpreadsheet size={20} className="text-green-600" />
                <span className="text-sm text-gray-800">{file.name}</span>
                <span className="text-xs text-gray-400">({(file.size / 1024).toFixed(1)} KB)</span>
                <button
                  onClick={() => { setFile(null); setBatchId(null); setUploadResult(null); setImportResult(null); }}
                  className="ml-auto text-sm text-gray-500 hover:text-red-500"
                >
                  移除
                </button>
              </div>

              <div className="flex gap-3 mt-4">
                {!batchId && (
                  <button
                    onClick={handleUpload}
                    disabled={uploading}
                    className="px-4 py-2 bg-[#1652f0] text-white rounded-md text-sm hover:bg-[#1244cc] disabled:opacity-50"
                  >
                    {uploading ? '上传中...' : '上传文件'}
                  </button>
                )}
                {batchId && !hasErrors && !importResult && (
                  <button
                    onClick={handleConfirm}
                    disabled={uploading}
                    className="px-4 py-2 bg-[#1652f0] text-white rounded-md text-sm hover:bg-[#1244cc] disabled:opacity-50"
                  >
                    {uploading ? '确认中...' : '确认导入'}
                  </button>
                )}
              </div>
            </div>
          )}

          {error && (
            <div className="mt-4 p-3 rounded-md bg-red-50 border border-red-200 text-red-600 text-sm">
              {error}
            </div>
          )}

          {importResult && (
            <div className="mt-4 p-4 rounded-md bg-green-50 border border-green-200 flex items-center gap-2">
              <CheckCircle2 size={20} className="text-green-600" />
              <div className="text-sm">
                <span className="text-green-800 font-medium">导入成功！</span>
                <span className="text-green-700 ml-2">共导入 {importResult.imported_count} 条</span>
              </div>
            </div>
          )}

          {hasErrors && uploadResult && uploadResult.errors && uploadResult.errors.length > 0 && (
            <div className="mt-4">
              <div className="flex items-center gap-2 mb-2">
                <AlertCircle size={16} className="text-orange-500" />
                <span className="text-sm font-medium text-orange-700">
                  发现 {uploadResult.failed_count} 个问题（通过 {uploadResult.passed_count}/{uploadResult.total_count}），请修正后重新上传
                </span>
              </div>
              <div className="bg-white border border-gray-200 rounded-lg shadow-sm overflow-hidden">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-200">
                      <th className="text-left px-4 py-2 font-medium text-gray-600">行号</th>
                      <th className="text-left px-4 py-2 font-medium text-gray-600">字段</th>
                      <th className="text-left px-4 py-2 font-medium text-gray-600">错误类型</th>
                      <th className="text-left px-4 py-2 font-medium text-gray-600">详情</th>
                    </tr>
                  </thead>
                  <tbody>
                    {uploadResult.errors.map((result, i) => (
                      <tr key={i} className="border-b border-gray-100">
                        <td className="px-4 py-2 text-gray-800">{result.row}</td>
                        <td className="px-4 py-2 text-gray-800">{result.field}</td>
                        <td className="px-4 py-2">
                          <span className="text-xs px-1.5 py-0.5 rounded bg-orange-100 text-orange-700">
                            {result.error_type}
                          </span>
                        </td>
                        <td className="px-4 py-2 text-gray-600">{result.detail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {uploadResult && !hasErrors && !importResult && (
            <div className="mt-4 p-4 rounded-md bg-green-50 border border-green-200 flex items-center gap-2">
              <CheckCircle2 size={20} className="text-green-600" />
              <span className="text-sm text-green-800">数据验证通过（{uploadResult.passed_count} 条），可以导入</span>
            </div>
          )}
        </main>
      </div>
    </ProtectedRoute>
  );
}
