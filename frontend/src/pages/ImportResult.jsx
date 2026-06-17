import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Upload, FileJson, CheckCircle, XCircle,
  AlertTriangle, Download, Copy, Trash2, FileUp, Check
} from 'lucide-react';
import { complaintAPI } from '../services/api';

export default function ImportResult() {
  const navigate = useNavigate();
  const [importMode, setImportMode] = useState('text');
  const [jsonText, setJsonText] = useState('');
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [copied, setCopied] = useState(false);

  const sampleJson = `[
  {
    "complaintNo": "CS-2026-011",
    "productModel": "MCU-STM32F103",
    "complaintType": "虚焊",
    "complaintSource": "客户A-华为终端",
    "problemDescription": "SMT焊接后出现引脚虚焊，不良率3%",
    "preliminaryAnalysis": "初步判断为焊盘氧化导致",
    "batchNo": "B20260611",
    "sourceType": "客户投诉"
  },
  {
    "complaintNo": "CS-2026-012",
    "productModel": "RES-0805-10K",
    "complaintType": "阻值偏差",
    "complaintSource": "客户B-小米",
    "problemDescription": "贴片电阻阻值超出公差范围±5%",
    "preliminaryAnalysis": "待补充8D报告",
    "batchNo": "B20260612",
    "sourceType": "客户投诉"
  }
]`;

  const handleFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedFile(file);
    }
  };

  const readFileAsJson = (file) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const json = JSON.parse(e.target?.result);
          resolve(json);
        } catch (err) {
          reject(new Error('JSON 格式解析失败', { cause: err }));
        }
      };
      reader.onerror = () => reject(new Error('文件读取失败'));
      reader.readAsText(file);
    });
  };

  const parseJsonText = (text) => {
    try {
      const json = JSON.parse(text);
      if (!Array.isArray(json)) {
        throw new Error('JSON 必须是数组格式');
      }
      return json;
    } catch (err) {
      throw new Error('JSON 格式解析失败: ' + err.message, { cause: err });
    }
  };

  const handleImport = async () => {
    try {
      setImporting(true);
      setImportResult(null);

      let records;
      if (importMode === 'text') {
        if (!jsonText.trim()) {
          alert('请输入 JSON 数据');
          return;
        }
        records = parseJsonText(jsonText);
      } else {
        if (!selectedFile) {
          alert('请选择要导入的文件');
          return;
        }
        records = await readFileAsJson(selectedFile);
      }

      const response = await complaintAPI.batchImport(records);
      const result = response.data.data || response.data;
      setImportResult(result);
    } catch (error) {
      console.error('导入失败:', error);
      alert('导入失败: ' + (error.response?.data?.detail || error.message));
    } finally {
      setImporting(false);
    }
  };

  const copySampleJson = async () => {
    try {
      await navigator.clipboard.writeText(sampleJson);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      alert('复制失败，请手动复制');
    }
  };

  const downloadTemplate = () => {
    const blob = new Blob([sampleJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'complaint_import_template.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const clearAll = () => {
    setJsonText('');
    setSelectedFile(null);
    setImportResult(null);
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'success':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
            <CheckCircle size={12} className="mr-1" />
            成功
          </span>
        );
      case 'duplicate':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-800">
            <AlertTriangle size={12} className="mr-1" />
            重复拦截
          </span>
        );
      case 'failed':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">
            <XCircle size={12} className="mr-1" />
            失败
          </span>
        );
      default:
        return null;
    }
  };

  const stats = importResult ? {
    success: importResult.details?.filter(d => d.status === 'success').length || 0,
    failed: importResult.details?.filter(d => d.status === 'failed').length || 0,
    duplicate: importResult.details?.filter(d => d.status === 'duplicate').length || 0,
  } : { success: 0, failed: 0, duplicate: 0 };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-6xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-4">
            <button
              onClick={() => navigate('/complaints')}
              className="btn-secondary flex items-center gap-2"
            >
              <ArrowLeft size={18} />
              返回列表
            </button>
            <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
              <Upload className="text-primary-600" size={28} />
              批量导入
            </h1>
          </div>
        </div>

        {importResult && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
            <div className="card p-6 border-l-4 border-green-500 animate-fadeIn">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-500 mb-1">成功导入</p>
                  <p className="text-3xl font-bold text-green-600">{stats.success}</p>
                </div>
                <CheckCircle size={40} className="text-green-500 opacity-20" />
              </div>
            </div>
            <div className="card p-6 border-l-4 border-red-500 animate-fadeIn" style={{ animationDelay: '0.1s' }}>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-500 mb-1">导入失败</p>
                  <p className="text-3xl font-bold text-red-600">{stats.failed}</p>
                </div>
                <XCircle size={40} className="text-red-500 opacity-20" />
              </div>
            </div>
            <div className="card p-6 border-l-4 border-yellow-500 animate-fadeIn" style={{ animationDelay: '0.2s' }}>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-500 mb-1">重复拦截</p>
                  <p className="text-3xl font-bold text-yellow-600">{stats.duplicate}</p>
                </div>
                <AlertTriangle size={40} className="text-yellow-500 opacity-20" />
              </div>
            </div>
          </div>
        )}

        <div className="card p-6 mb-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex gap-2">
              <button
                onClick={() => setImportMode('text')}
                className={`px-4 py-2 rounded text-sm font-medium transition-colors ${
                  importMode === 'text'
                    ? 'bg-primary-600 text-white'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                <FileJson size={16} className="inline mr-2" />
                JSON 文本
              </button>
              <button
                onClick={() => setImportMode('file')}
                className={`px-4 py-2 rounded text-sm font-medium transition-colors ${
                  importMode === 'file'
                    ? 'bg-primary-600 text-white'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                <FileUp size={16} className="inline mr-2" />
                文件上传
              </button>
            </div>
            <div className="flex gap-2">
              <button
                onClick={copySampleJson}
                className="btn-secondary text-sm flex items-center gap-1"
              >
                {copied ? <Check size={14} /> : <Copy size={14} />}
                {copied ? '已复制' : '复制模板'}
              </button>
              <button
                onClick={downloadTemplate}
                className="btn-secondary text-sm flex items-center gap-1"
              >
                <Download size={14} />
                下载模板
              </button>
              <button
                onClick={clearAll}
                className="btn-secondary text-sm flex items-center gap-1"
              >
                <Trash2 size={14} />
                清空
              </button>
            </div>
          </div>

          {importMode === 'text' ? (
            <div>
              <label className="label">JSON 数据</label>
              <textarea
                className="textarea-field font-mono text-sm"
                rows={12}
                value={jsonText}
                onChange={(e) => setJsonText(e.target.value)}
                placeholder={`请输入 JSON 格式的客诉数据数组，例如：\n${sampleJson}`}
              />
              <div className="mt-2 text-xs text-gray-500">
                <p className="font-medium text-gray-600 mb-1">支持字段（统一口径）：</p>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                  <span>• complaintNo - 客诉编号（必填，去重校验）</span>
                  <span>• productModel - 产品型号（必填）</span>
                  <span>• complaintType - 客诉类型（必填）</span>
                  <span>• complaintSource - 客诉来源</span>
                  <span>• problemDescription - 问题描述</span>
                  <span>• preliminaryAnalysis - 初步分析</span>
                  <span>• batchNo - 批次号</span>
                  <span>• sourceType - 来源类型</span>
                  <span>• difference - 差异内容</span>
                  <span>• originalText - 原文内容</span>
                </div>
              </div>
            </div>
          ) : (
            <div>
              <label className="label">选择 JSON 文件</label>
              <div className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center hover:border-primary-500 transition-colors">
                <input
                  type="file"
                  id="file-upload"
                  accept=".json"
                  onChange={handleFileSelect}
                  className="hidden"
                />
                <label htmlFor="file-upload" className="cursor-pointer">
                  <FileUp size={48} className="mx-auto text-gray-400 mb-3" />
                  {selectedFile ? (
                    <div>
                      <p className="font-medium text-gray-800">{selectedFile.name}</p>
                      <p className="text-sm text-gray-500">
                        {(selectedFile.size / 1024).toFixed(2)} KB
                      </p>
                    </div>
                  ) : (
                    <div>
                      <p className="font-medium text-gray-600 mb-1">点击选择文件或拖拽到此处</p>
                      <p className="text-sm text-gray-400">支持 .json 格式文件</p>
                    </div>
                  )}
                </label>
              </div>
            </div>
          )}

          <div className="mt-6 flex justify-end gap-3">
            <button
              onClick={handleImport}
              disabled={importing}
              className="btn-primary flex items-center gap-2 px-8"
            >
              {importing ? (
                <div className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full"></div>
              ) : (
                <Upload size={16} />
              )}
              {importing ? '导入中...' : '开始导入'}
            </button>
          </div>
        </div>

        {importResult && importResult.details && (
          <div className="card overflow-hidden animate-fadeIn">
            <div className="p-6 border-b border-gray-200 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-800">导入结果明细</h3>
              <div className="flex items-center gap-4 text-sm text-gray-500">
                <span className="flex items-center gap-1">
                  <span className="w-3 h-3 rounded bg-green-100 border border-green-300"></span>
                  成功
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-3 h-3 rounded bg-red-100 border border-red-300"></span>
                  失败
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-3 h-3 rounded bg-yellow-100 border border-yellow-300"></span>
                  重复拦截
                </span>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      行号
                    </th>
                    <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      客诉编号
                    </th>
                    <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      产品型号
                    </th>
                    <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      批次
                    </th>
                    <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      来源类型
                    </th>
                    <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      状态
                    </th>
                    <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      差异
                    </th>
                    <th className="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      失败/重复原因
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {importResult.details.map((item, index) => (
                    <tr
                      key={index}
                      className={`transition-colors ${
                        item.status === 'failed' ? 'bg-red-50 hover:bg-red-100' :
                        item.status === 'duplicate' ? 'bg-yellow-50 hover:bg-yellow-100' :
                        'hover:bg-gray-50'
                      }`}
                    >
                      <td className="px-3 py-3 whitespace-nowrap text-sm text-gray-700">
                        {item.row || item.line_no || index + 1}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-sm font-medium text-gray-800">
                        {item.complaintNo || <span className="text-gray-300">-</span>}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-sm text-gray-700">
                        {item.productModel || <span className="text-gray-300">-</span>}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-sm text-gray-700">
                        <span className="font-mono">
                          {item.batchNo || <span className="text-gray-300">-</span>}
                        </span>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-sm text-gray-700">
                        {item.sourceType || <span className="text-gray-300">-</span>}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        {getStatusBadge(item.status)}
                      </td>
                      <td className="px-3 py-3 text-sm text-gray-700 max-w-xs">
                        {item.difference ? (
                          <span className="text-orange-600">{item.difference}</span>
                        ) : (
                          <span className="text-gray-300">-</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-sm max-w-xs">
                        {item.status === 'duplicate' ? (
                          <span className="text-yellow-700 font-medium">
                            {item.duplicateReason || item.message || '客诉编号重复，已拦截'}
                          </span>
                        ) : item.status === 'failed' ? (
                          <span className="text-red-600 font-medium">
                            {item.duplicateReason || item.message || '导入失败，请检查必填字段'}
                          </span>
                        ) : (
                          <span className="text-green-600">
                            {item.message || '导入成功'}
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
      </div>
    </div>
  );
}
