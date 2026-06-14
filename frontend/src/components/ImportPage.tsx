import { useState } from 'react';
import {
  Upload,
  FileText,
  AlertTriangle,
  CheckCircle,
  XCircle,
  RefreshCw,
  Download,
  Info,
  ChevronDown,
  ChevronUp,
  Copy,
  ClipboardPaste,
  AlertCircle,
  RotateCcw,
  Edit2
} from 'lucide-react';
import { apiClient } from '../api/client';
import { useAuthStore } from '../store/authStore';
import type { DishOrder, Priority, BatchResultItem, ImportResult as ApiImportResult } from '../types';
import { STATUS_LABELS, PRIORITY_LABELS } from '../types';

interface ImportPreviewItem {
  rowNumber: number;
  data: Partial<DishOrder>;
  errors: string[];
  warnings: string[];
  isDuplicate: boolean;
  existingOrder?: DishOrder;
  diffFields: string[];
}

type ImportResult = ApiImportResult;

const FAIL_REASON_LABEL: Record<string, { label: string; color: string; bg: string }> = {
  DUPLICATE_BATCH: { label: '批次冲突', color: 'text-purple-700', bg: 'bg-purple-100 border-purple-300' },
  DUPLICATE_ORDER: { label: '单据重复', color: 'text-orange-700', bg: 'bg-orange-100 border-orange-300' },
  CREATE_ERROR: { label: '创建失败', color: 'text-red-700', bg: 'bg-red-100 border-red-300' },
};

export default function ImportPage() {
  const { user } = useAuthStore();
  const [batchNo, setBatchNo] = useState('');
  const [source, setSource] = useState('OFFLINE');
  const [pasteData, setPasteData] = useState('');
  const [previewItems, setPreviewItems] = useState<ImportPreviewItem[]>([]);
  const [showPreview, setShowPreview] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expandedRows, setExpandedRows] = useState<Set<number>>(new Set());
  const [showResultDetails, setShowResultDetails] = useState(false);
  const [lastValidRawData, setLastValidRawData] = useState<Partial<DishOrder>[]>([]);

  const generateBatchNo = () => {
    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '');
    const random = Math.random().toString(36).substring(2, 6).toUpperCase();
    setBatchNo(`IMP-${dateStr}-${random}`);
  };

  const parsePasteData = (text: string): Partial<DishOrder>[] => {
    const lines = text.trim().split('\n');
    if (lines.length < 2) return [];

    const headers = lines[0].split('\t').map(h => h.trim());
    const data: Partial<DishOrder>[] = [];

    for (let i = 1; i < lines.length; i++) {
      const values = lines[i].split('\t').map(v => v.trim());
      const row: any = {};

      headers.forEach((header, index) => {
        const value = values[index] || '';
        switch (header.toLowerCase()) {
          case '标题':
          case 'title':
            row.title = value;
            break;
          case '菜品名称':
          case 'dish_name':
            row.dish_name = value;
            break;
          case '菜品分类':
          case 'dish_category':
            row.dish_category = value;
            break;
          case '配方说明':
          case 'recipe':
            row.recipe = value;
            break;
          case '成本价':
          case 'cost_price':
            row.cost_price = value ? parseFloat(value) : undefined;
            break;
          case '售价':
          case 'sale_price':
            row.sale_price = value ? parseFloat(value) : undefined;
            break;
          case '毛利率':
          case 'gross_margin':
            row.gross_margin = value ? parseFloat(value) : undefined;
            break;
          case '促销策略':
          case 'promotion_strategy':
            row.promotion_strategy = value;
            break;
          case '门店范围':
          case 'store_scope':
            row.store_scope = value;
            break;
          case '上架日期':
          case 'launch_date':
            row.launch_date = value;
            break;
          case '售卖周期':
          case 'sale_period':
            row.sale_period = value;
            break;
          case '优先级':
          case 'priority':
            const p = value.toUpperCase();
            if (['LOW', 'MEDIUM', 'HIGH', 'URGENT'].includes(p)) {
              row.priority = p as Priority;
            }
            break;
          case '截止时间':
          case 'deadline':
            row.deadline = value;
            break;
        }
      });

      if (row.title || row.dish_name) {
        data.push(row);
      }
    }

    return data;
  };

  const validateRow = (row: Partial<DishOrder>, index: number, existingOrders: DishOrder[]): ImportPreviewItem => {
    const errors: string[] = [];
    const warnings: string[] = [];
    const diffFields: string[] = [];

    if (!row.title?.trim()) {
      errors.push('标题不能为空');
    }
    if (!row.dish_name?.trim()) {
      errors.push('菜品名称不能为空');
    }
    if (!row.dish_category?.trim()) {
      errors.push('菜品分类不能为空');
    }

    const existing = existingOrders.find(o => 
      o.dish_name === row.dish_name || o.title === row.title
    );

    if (existing) {
      warnings.push('检测到可能重复的数据');
      Object.keys(row).forEach(key => {
        const k = key as keyof DishOrder;
        if (row[k] !== undefined && row[k] !== existing[k]) {
          diffFields.push(key);
        }
      });
    }

    if (row.cost_price !== undefined && row.sale_price !== undefined) {
      if (row.sale_price <= row.cost_price) {
        warnings.push('售价低于或等于成本价');
      }
      const expectedMargin = row.sale_price > 0 
        ? ((row.sale_price - row.cost_price) / row.sale_price * 100).toFixed(2)
        : '0';
      if (row.gross_margin && Math.abs(row.gross_margin - parseFloat(expectedMargin)) > 1) {
        warnings.push(`毛利率与计算值不符，期望约 ${expectedMargin}%`);
      }
    }

    return {
      rowNumber: index + 1,
      data: row,
      errors,
      warnings,
      isDuplicate: !!existing,
      existingOrder: existing,
      diffFields,
    };
  };

  const handlePreview = async () => {
    setError(null);
    if (!batchNo.trim()) {
      setError('请输入批次号');
      return;
    }
    if (!pasteData.trim()) {
      setError('请粘贴要导入的数据');
      return;
    }

    try {
      const parsedData = parsePasteData(pasteData);
      if (parsedData.length === 0) {
        setError('未解析到有效数据，请检查数据格式');
        return;
      }

      const ordersResponse = await apiClient.getOrders();
      const existingOrders = ordersResponse.data || [];

      const preview = parsedData.map((row, index) => 
        validateRow(row, index, existingOrders)
      );

      setPreviewItems(preview);
      setShowPreview(true);
      setImportResult(null);
    } catch (err: any) {
      setError(err.message || '预览失败');
    }
  };

  const handleImport = async () => {
    setImporting(true);
    setError(null);

    try {
      const validItems = previewItems.filter(item => item.errors.length === 0);
      if (validItems.length === 0) {
        setError('没有可导入的有效数据');
        setImporting(false);
        return;
      }

      const ordersToImport = validItems.map(item => ({
        ...item.data,
        priority: item.data.priority || 'MEDIUM',
      }));
      setLastValidRawData(ordersToImport);

      const response = await apiClient.importBatch(batchNo, source, ordersToImport);

      if (response.success && response.data) {
        const resultData = response.data;
        setImportResult({
          batchId: response.data.batchId,
          batchNo,
          totalCount: response.data.totalCount || validItems.length,
          successCount: response.data.successCount || response.data.results?.filter((r: any) => r.success).length || 0,
          failCount: response.data.failCount || response.data.results?.filter((r: any) => !r.success).length || 0,
          results: response.data.results || [],
          conflictDetails: response.data.conflictDetails,
          existingBatch: response.data.existingBatch,
        });
        setShowResultDetails(true);
      } else {
        setError(response.error?.message || '导入失败');
      }
    } catch (err: any) {
      setError(err.message || '导入失败');
    } finally {
      setImporting(false);
    }
  };

  const toggleRow = (rowNumber: number) => {
    const newExpanded = new Set(expandedRows);
    if (newExpanded.has(rowNumber)) {
      newExpanded.delete(rowNumber);
    } else {
      newExpanded.add(rowNumber);
    }
    setExpandedRows(newExpanded);
  };

  const buildTabTextFromData = (rows: Partial<DishOrder>[]): string => {
    const headers = ['标题', '菜品名称', '菜品分类', '配方说明', '成本价', '售价', '毛利率', '促销策略', '门店范围', '上架日期', '售卖周期', '优先级', '截止时间'];
    const fieldMap: Record<string, keyof DishOrder> = {
      '标题': 'title',
      '菜品名称': 'dish_name',
      '菜品分类': 'dish_category',
      '配方说明': 'recipe',
      '成本价': 'cost_price',
      '售价': 'sale_price',
      '毛利率': 'gross_margin',
      '促销策略': 'promotion_strategy',
      '门店范围': 'store_scope',
      '上架日期': 'launch_date',
      '售卖周期': 'sale_period',
      '优先级': 'priority',
      '截止时间': 'deadline',
    };
    const lines = [headers.join('\t')];
    for (const d of rows) {
      const line = headers.map(h => String((d as any)[fieldMap[h]] ?? '')).join('\t');
      lines.push(line);
    }
    return lines.join('\n');
  };

  const retryFailedRows = async () => {
    if (!importResult || lastValidRawData.length === 0) return;
    const failedIndexes = new Set(
      importResult.results.filter(r => !r.success && typeof r.originalIndex === 'number').map(r => r.originalIndex!)
    );
    const failedRows = lastValidRawData.filter((_, i) => failedIndexes.has(i));
    if (failedRows.length === 0) {
      setError('没有可重试的失败行');
      return;
    }
    const newTabText = buildTabTextFromData(failedRows);
    setPasteData(newTabText);
    generateBatchNo();
    setShowPreview(false);
    setImportResult(null);
    setError(null);

    setTimeout(() => {
      const preview = validateData(failedRows);
      setPreviewItems(preview);
      setShowPreview(true);
    }, 50);
  };

  const backfillFailedToEditor = () => {
    if (!importResult || lastValidRawData.length === 0) return;
    const failedIndexes = new Set(
      importResult.results.filter(r => !r.success && typeof r.originalIndex === 'number').map(r => r.originalIndex!)
    );
    const failedRows = lastValidRawData.filter((_, i) => failedIndexes.has(i));
    if (failedRows.length === 0) {
      setError('没有可回填的失败行');
      return;
    }
    setPasteData(buildTabTextFromData(failedRows));
    setShowPreview(false);
    setImportResult(null);
  };

  const validateData = (rows: Partial<DishOrder>[]): ImportPreviewItem[] => {
    return rows.map((data, idx) => {
      const errors: string[] = [];
      const warnings: string[] = [];
      let isDuplicate = false;
      const diffFields: string[] = [];

      if (!data.title) errors.push('标题不能为空');
      if (!data.dish_name) errors.push('菜品名称不能为空');
      if (!data.dish_category) errors.push('菜品分类不能为空');
      if (data.cost_price !== undefined && Number(data.cost_price) < 0) errors.push('成本价不能为负');
      if (data.sale_price !== undefined && Number(data.sale_price) <= 0) errors.push('售价必须大于0');
      if (!data.deadline) warnings.push('建议设置截止时间');

      return {
        rowNumber: idx + 1,
        data,
        errors,
        warnings,
        isDuplicate,
        diffFields,
      };
    });
  };

  const copyTemplate = () => {
    const template = '标题\t菜品名称\t菜品分类\t配方说明\t成本价\t售价\t毛利率\t促销策略\t门店范围\t上架日期\t售卖周期\t优先级\t截止时间\n夏季新品-麻辣小龙虾\t麻辣小龙虾\t热菜\t精选鲜活小龙虾，秘制麻辣酱料\t38.00\t88.00\t56.82\t开业首周8折\t全部门店\t2024-06-01\t2024-06-01至2024-08-31\tHIGH\t2024-05-25\n夏季新品-蒜蓉生蚝\t蒜蓉生蚝\t海鲜\t鲜活生蚝，蒜蓉蒸制\t25.00\t58.00\t56.90\t会员专享价48元\t华东区域门店\t2024-06-01\t长期供应\tMEDIUM\t2024-05-25';
    navigator.clipboard.writeText(template);
  };

  const loadSampleData = () => {
    const sample = `标题\t菜品名称\t菜品分类\t配方说明\t成本价\t售价\t毛利率\t促销策略\t门店范围\t上架日期\t售卖周期\t优先级\t截止时间
2024夏季新品-麻辣小龙虾\t麻辣小龙虾\t招牌热菜\t精选湖北清水小龙虾，每只7-9钱，配以32味中草药秘制麻辣酱料，猛火爆炒入味。\t38.50\t88.00\t56.25\t开业首周立减10元，第二份半价\t全部门店\t2024-06-01\t2024-06-01至2024-08-31\tURGENT\t2024-05-20
2024夏季新品-蒜蓉烤生蚝\t蒜蓉烤生蚝\t海鲜烧烤\t精选乳山鲜活生蚝，每只4两以上，配以自制蒜蓉酱烤制。\t22.00\t58.00\t62.07\t会员专享价48元/打（12只）\t华东区域门店\t2024-06-01\t长期供应\tHIGH\t2024-05-25
2024夏季新品-冰镇杨梅汤\t冰镇杨梅汤\t饮品\t精选福建浮宫杨梅，冰糖慢炖，冷藏饮用。\t8.00\t22.00\t63.64\t到店消费送一杯\t全部门店\t2024-06-01\t2024-06-01至2024-09-30\tMEDIUM\t2024-05-30
2024夏季新品-凉拌黄瓜\t凉拌黄瓜\t凉菜\t本地新鲜黄瓜，配以蒜泥、香醋、香油凉拌。\t5.00\t16.00\t68.75\t扫码点单享9.9元特价\t全部门店\t2024-06-01\t长期供应\tLOW\t2024-05-30`;
    setPasteData(sample);
  };

  const hasErrors = previewItems.some(item => item.errors.length > 0);
  const hasWarnings = previewItems.some(item => item.warnings.length > 0);
  const hasConflicts = previewItems.some(item => item.isDuplicate);

  return (
    <div className="max-w-7xl mx-auto p-6">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">批量导入菜品上新单</h1>
          <p className="text-gray-500 mt-1">导入离线台账数据，支持冲突检测和差异核对</p>
        </div>
      </div>

      {error && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3">
          <AlertCircle size={20} className="text-red-500 flex-shrink-0 mt-0.5" />
          <span className="text-red-700">{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
            <h3 className="font-semibold text-gray-800 mb-4 flex items-center gap-2">
              <FileText size={18} className="text-blue-500" />
              导入基本信息
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  批次号 <span className="text-red-500">*</span>
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={batchNo}
                    onChange={(e) => setBatchNo(e.target.value)}
                    placeholder="如：IMP-20240520-A1B2"
                    className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <button
                    onClick={generateBatchNo}
                    className="px-3 py-2 bg-gray-100 text-gray-600 rounded-lg hover:bg-gray-200 transition-colors"
                    title="自动生成批次号"
                  >
                    <RefreshCw size={18} />
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  数据来源
                </label>
                <select
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="OFFLINE">离线台账</option>
                  <option value="EXCEL">Excel导入</option>
                  <option value="MANUAL">手工录入</option>
                  <option value="OTHER">其他来源</option>
                </select>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold text-gray-800 flex items-center gap-2">
                <ClipboardPaste size={18} className="text-green-500" />
                粘贴数据
              </h3>
              <div className="flex gap-2">
                <button
                  onClick={copyTemplate}
                  className="px-3 py-1.5 text-sm text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors flex items-center gap-1"
                >
                  <Copy size={14} />
                  复制模板
                </button>
                <button
                  onClick={loadSampleData}
                  className="px-3 py-1.5 text-sm text-blue-600 bg-blue-50 rounded-lg hover:bg-blue-100 transition-colors flex items-center gap-1"
                >
                  <Download size={14} />
                  加载示例
                </button>
              </div>
            </div>
            <p className="text-sm text-gray-500 mb-2">
              从Excel复制数据粘贴到下方，第一行为表头。支持字段：标题、菜品名称、菜品分类、配方说明、成本价、售价、毛利率、促销策略、门店范围、上架日期、售卖周期、优先级、截止时间
            </p>
            <textarea
              value={pasteData}
              onChange={(e) => setPasteData(e.target.value)}
              placeholder="标题	菜品名称	菜品分类	...
夏季新品-麻辣小龙虾	麻辣小龙虾	热菜	..."
              rows={12}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono text-sm"
            />
            <div className="mt-4 flex gap-3">
              <button
                onClick={handlePreview}
                className="px-6 py-2 text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-2"
              >
                <FileText size={18} />
                预览数据
              </button>
              <button
                onClick={() => { setPreviewItems([]); setShowPreview(false); setImportResult(null); }}
                className="px-4 py-2 text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
              >
                清空
              </button>
            </div>
          </div>

          {showPreview && previewItems.length > 0 && (
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-semibold text-gray-800 flex items-center gap-2">
                  <Info size={18} className="text-purple-500" />
                  数据预览
                  <span className="text-sm font-normal text-gray-500">
                    共 {previewItems.length} 条数据
                  </span>
                </h3>
                <div className="flex gap-3 text-sm">
                  {hasErrors && (
                    <span className="flex items-center gap-1 text-red-600">
                      <XCircle size={14} />
                      {previewItems.filter(i => i.errors.length > 0).length} 条错误
                    </span>
                  )}
                  {hasWarnings && (
                    <span className="flex items-center gap-1 text-yellow-600">
                      <AlertTriangle size={14} />
                      {previewItems.filter(i => i.warnings.length > 0).length} 条警告
                    </span>
                  )}
                  {hasConflicts && (
                    <span className="flex items-center gap-1 text-orange-600">
                      <AlertTriangle size={14} />
                      {previewItems.filter(i => i.isDuplicate).length} 条冲突
                    </span>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-200">
                      <th className="px-3 py-2 text-left text-gray-600 font-medium w-12">#</th>
                      <th className="px-3 py-2 text-left text-gray-600 font-medium">标题/菜品</th>
                      <th className="px-3 py-2 text-left text-gray-600 font-medium">分类</th>
                      <th className="px-3 py-2 text-left text-gray-600 font-medium">售价</th>
                      <th className="px-3 py-2 text-left text-gray-600 font-medium">优先级</th>
                      <th className="px-3 py-2 text-left text-gray-600 font-medium">状态</th>
                      <th className="px-3 py-2 text-left text-gray-600 font-medium w-12"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {previewItems.map((item) => (
                      <>
                        <tr 
                          key={item.rowNumber}
                          className={`border-b border-gray-100 hover:bg-gray-50 cursor-pointer ${
                            item.errors.length > 0 ? 'bg-red-50' : 
                            item.warnings.length > 0 ? 'bg-yellow-50' : ''
                          }`}
                          onClick={() => toggleRow(item.rowNumber)}
                        >
                          <td className="px-3 py-3 text-gray-500">{item.rowNumber}</td>
                          <td className="px-3 py-3">
                            <div className="font-medium text-gray-800">{item.data.title || '-'}</div>
                            <div className="text-xs text-gray-500">{item.data.dish_name}</div>
                          </td>
                          <td className="px-3 py-3 text-gray-600">{item.data.dish_category || '-'}</td>
                          <td className="px-3 py-3 text-gray-600">
                            {item.data.sale_price ? `¥${item.data.sale_price.toFixed(2)}` : '-'}
                          </td>
                          <td className="px-3 py-3">
                            <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                              item.data.priority === 'URGENT' ? 'bg-red-100 text-red-700' :
                              item.data.priority === 'HIGH' ? 'bg-orange-100 text-orange-700' :
                              item.data.priority === 'LOW' ? 'bg-gray-100 text-gray-700' :
                              'bg-blue-100 text-blue-700'
                            }`}>
                              {item.data.priority ? PRIORITY_LABELS[item.data.priority] : '中'}
                            </span>
                          </td>
                          <td className="px-3 py-3">
                            {item.errors.length > 0 ? (
                              <span className="flex items-center gap-1 text-red-600 text-xs">
                                <XCircle size={14} />
                                错误 {item.errors.length}
                              </span>
                            ) : item.isDuplicate ? (
                              <span className="flex items-center gap-1 text-orange-600 text-xs">
                                <AlertTriangle size={14} />
                                冲突
                              </span>
                            ) : item.warnings.length > 0 ? (
                              <span className="flex items-center gap-1 text-yellow-600 text-xs">
                                <AlertTriangle size={14} />
                                警告 {item.warnings.length}
                              </span>
                            ) : (
                              <span className="flex items-center gap-1 text-green-600 text-xs">
                                <CheckCircle size={14} />
                                正常
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-3">
                            {expandedRows.has(item.rowNumber) ? 
                              <ChevronUp size={16} className="text-gray-400" /> : 
                              <ChevronDown size={16} className="text-gray-400" />
                            }
                          </td>
                        </tr>
                        {expandedRows.has(item.rowNumber) && (
                          <tr className="bg-gray-50">
                            <td colSpan={7} className="px-6 py-4">
                              {(item.errors.length > 0 || item.warnings.length > 0) && (
                                <div className="mb-3 space-y-2">
                                  {item.errors.map((err, i) => (
                                    <div key={i} className="flex items-start gap-2 text-red-600 text-sm">
                                      <XCircle size={14} className="mt-0.5 flex-shrink-0" />
                                      <span>{err}</span>
                                    </div>
                                  ))}
                                  {item.warnings.map((warn, i) => (
                                    <div key={i} className="flex items-start gap-2 text-yellow-600 text-sm">
                                      <AlertTriangle size={14} className="mt-0.5 flex-shrink-0" />
                                      <span>{warn}</span>
                                    </div>
                                  ))}
                                </div>
                              )}
                              {item.isDuplicate && item.existingOrder && (
                                <div className="p-3 bg-orange-50 border border-orange-200 rounded-lg">
                                  <div className="font-medium text-orange-800 text-sm mb-2">
                                    检测到重复数据，与现有单据「{item.existingOrder.order_no}」存在以下差异：
                                  </div>
                                  <div className="grid grid-cols-2 gap-2 text-xs">
                                    {item.diffFields.map(field => (
                                      <div key={field} className="flex gap-2">
                                        <span className="text-gray-500">{field}:</span>
                                        <span className="text-red-600 line-through">
                                          {String((item.existingOrder as any)[field] ?? '-')}
                                        </span>
                                        <span>→</span>
                                        <span className="text-green-600">
                                          {String((item.data as any)[field] ?? '-')}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                              <div className="mt-3 grid grid-cols-3 md:grid-cols-6 gap-2 text-xs">
                                <div>
                                  <span className="text-gray-500">成本价:</span>
                                  <span className="ml-1 text-gray-700">{item.data.cost_price ?? '-'}</span>
                                </div>
                                <div>
                                  <span className="text-gray-500">毛利率:</span>
                                  <span className="ml-1 text-gray-700">{item.data.gross_margin ?? '-'}%</span>
                                </div>
                                <div>
                                  <span className="text-gray-500">门店范围:</span>
                                  <span className="ml-1 text-gray-700">{item.data.store_scope ?? '-'}</span>
                                </div>
                                <div>
                                  <span className="text-gray-500">上架日期:</span>
                                  <span className="ml-1 text-gray-700">{item.data.launch_date ?? '-'}</span>
                                </div>
                                <div>
                                  <span className="text-gray-500">售卖周期:</span>
                                  <span className="ml-1 text-gray-700">{item.data.sale_period ?? '-'}</span>
                                </div>
                                <div>
                                  <span className="text-gray-500">截止时间:</span>
                                  <span className="ml-1 text-gray-700">{item.data.deadline ?? '-'}</span>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mt-6 pt-4 border-t border-gray-200 flex justify-end gap-3">
                <button
                  onClick={() => setShowPreview(false)}
                  className="px-4 py-2 text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
                >
                  返回修改
                </button>
                <button
                  onClick={handleImport}
                  disabled={importing || hasErrors}
                  className="px-6 py-2 text-white bg-green-600 rounded-lg hover:bg-green-700 transition-colors flex items-center gap-2 disabled:opacity-50"
                >
                  <Upload size={18} />
                  {importing ? '导入中...' : `确认导入 (${previewItems.filter(i => i.errors.length === 0).length}条)`}
                </button>
              </div>
            </div>
          )}

          {importResult && (
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-semibold text-gray-800 flex items-center gap-2">
                  {importResult.failCount === 0 ? (
                    <CheckCircle size={18} className="text-green-500" />
                  ) : importResult.successCount === 0 ? (
                    <XCircle size={18} className="text-red-500" />
                  ) : (
                    <AlertTriangle size={18} className="text-yellow-500" />
                  )}
                  导入结果
                  {importResult.existingBatch && (
                    <span className="ml-2 px-2 py-0.5 text-xs font-medium bg-purple-100 text-purple-700 border border-purple-300 rounded-full">
                      批次冲突 · 使用现有批次
                    </span>
                  )}
                </h3>
                <span className="text-sm text-gray-500">
                  批次号: {importResult.batchNo}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-4 mb-6">
                <div className="p-4 bg-gray-50 rounded-lg text-center">
                  <div className="text-2xl font-bold text-gray-800">{importResult.totalCount}</div>
                  <div className="text-sm text-gray-500">总条数</div>
                </div>
                <div className="p-4 bg-green-50 rounded-lg text-center">
                  <div className="text-2xl font-bold text-green-600">{importResult.successCount}</div>
                  <div className="text-sm text-green-600">成功</div>
                </div>
                <div className="p-4 bg-red-50 rounded-lg text-center">
                  <div className="text-2xl font-bold text-red-600">{importResult.failCount}</div>
                  <div className="text-sm text-red-600">失败</div>
                </div>
              </div>

              {importResult.existingBatch && (
                <div className="mb-4 p-4 bg-purple-50 border border-purple-200 rounded-lg">
                  <div className="text-sm text-purple-800 flex items-start gap-2 mb-2">
                    <AlertTriangle size={16} className="mt-0.5 flex-shrink-0" />
                    <span>
                      <b>批次号已存在冲突提示：</b>批次 {importResult.existingBatch.batchNo} 已于 {new Date(importResult.existingBatch.created_at).toLocaleString()} 由 {importResult.existingBatch.imported_by} 导入（来源: {importResult.existingBatch.source}），共 {importResult.existingBatch.total_count} 条（成功 {importResult.existingBatch.success_count} / 失败 {importResult.existingBatch.fail_count}）。本次不新建批次，将直接沿用原批次 ID 返回失败结果。
                    </span>
                  </div>
                  {importResult.existingBatch.conflict_details && (
                    <div className="mt-3 pt-3 border-t border-purple-200">
                      <div className="text-xs text-purple-700 font-medium mb-1">原批次冲突摘要：</div>
                      <div className="text-xs text-purple-600 space-y-1">
                        {Array.isArray(importResult.existingBatch.conflict_details.summary)
                          ? importResult.existingBatch.conflict_details.summary.map((d: string, i: number) => (
                              <div key={i} className="flex items-start gap-1">
                                <span>·</span><span>{d}</span>
                              </div>
                            ))
                          : (Array.isArray(importResult.existingBatch.conflict_details)
                              ? importResult.existingBatch.conflict_details.map((d: string, i: number) => (
                                  <div key={i} className="flex items-start gap-1">
                                    <span>·</span><span>{d}</span>
                                  </div>
                                ))
                              : <div>{String(importResult.existingBatch.conflict_details)}</div>)}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {importResult.conflictDetails && !importResult.existingBatch && (
                <div className="mb-4 p-3 bg-orange-50 border border-orange-200 rounded-lg">
                  <div className="text-sm text-orange-800 whitespace-pre-line">
                    <AlertTriangle size={14} className="inline mr-1" />
                    {importResult.conflictDetails}
                  </div>
                </div>
              )}

              {showResultDetails && importResult.results.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="font-medium text-gray-700">详细结果</h4>
                    {importResult.failCount > 0 && (
                      <div className="flex items-center gap-2">
                        <button
                          onClick={backfillFailedToEditor}
                          className="px-3 py-1.5 text-xs font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors flex items-center gap-1"
                        >
                          <Edit2 size={14} />
                          回填失败行到编辑区
                        </button>
                        <button
                          onClick={retryFailedRows}
                          className="px-3 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-1"
                        >
                          <RotateCcw size={14} />
                          只重试失败行（新批次）
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto space-y-2">
                    {importResult.results.map((result, index) => {
                      const fr = FAIL_REASON_LABEL[result.failReason || ''] || {
                        label: '其他错误', color: 'text-gray-700', bg: 'bg-gray-100 border-gray-300',
                      };
                      return (
                        <div 
                          key={index}
                          className={`p-3 rounded-lg flex items-start gap-3 ${
                            result.success ? 'bg-green-50 border border-green-200' : 'bg-red-50 border border-red-200'
                          }`}
                        >
                          {result.success ? (
                            <CheckCircle size={16} className="text-green-500 mt-0.5 flex-shrink-0" />
                          ) : (
                            <XCircle size={16} className="text-red-500 mt-0.5 flex-shrink-0" />
                          )}
                          <div className="flex-1 min-w-0">
                            <div className={`text-sm font-medium ${result.success ? 'text-green-800' : 'text-red-800'} flex items-center gap-2 flex-wrap`}>
                              <span>{result.orderNo}</span>
                              {!result.success && result.failReason && (
                                <span className={`px-2 py-0.5 text-xs font-medium rounded-full border ${fr.bg} ${fr.color}`}>
                                  {fr.label}
                                </span>
                              )}
                              {typeof result.originalIndex === 'number' && (
                                <span className="text-xs text-gray-500">#{result.originalIndex + 1}</span>
                              )}
                            </div>
                            <div className={`text-xs mt-0.5 ${result.success ? 'text-green-600' : 'text-red-600'} break-words`}>
                              {result.message}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="mt-6 pt-4 border-t border-gray-200 flex justify-end gap-3">
                <button
                  onClick={() => {
                    setShowPreview(false);
                    setImportResult(null);
                    setPreviewItems([]);
                    setPasteData('');
                    setLastValidRawData([]);
                  }}
                  className="px-4 py-2 text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
                >
                  继续导入
                </button>
                <button
                  onClick={() => window.location.href = '/orders'}
                  className="px-6 py-2 text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors"
                >
                  返回列表
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="space-y-6">
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
            <h3 className="font-semibold text-gray-800 mb-4 flex items-center gap-2">
              <Info size={18} className="text-blue-500" />
              导入说明
            </h3>
            <div className="space-y-3 text-sm text-gray-600">
              <div className="flex items-start gap-2">
                <CheckCircle size={14} className="text-green-500 mt-0.5 flex-shrink-0" />
                <span>支持从Excel直接复制粘贴，以Tab分隔列</span>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle size={14} className="text-green-500 mt-0.5 flex-shrink-0" />
                <span>系统自动检测重复数据和字段差异</span>
              </div>
              <div className="flex items-start gap-2">
                <AlertTriangle size={14} className="text-yellow-500 mt-0.5 flex-shrink-0" />
                <span>线上线下冲突的数据不会静默覆盖</span>
              </div>
              <div className="flex items-start gap-2">
                <AlertTriangle size={14} className="text-yellow-500 mt-0.5 flex-shrink-0" />
                <span>重复回填会被拦截并记录异常原因</span>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle size={14} className="text-green-500 mt-0.5 flex-shrink-0" />
                <span>支持部分成功，失败数据可重试导入</span>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
            <h3 className="font-semibold text-gray-800 mb-4">模板字段说明</h3>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-gray-500">标题</span>
                <span className="text-red-500">必填</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">菜品名称</span>
                <span className="text-red-500">必填</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">菜品分类</span>
                <span className="text-red-500">必填</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">配方说明</span>
                <span className="text-gray-400">可选</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">成本价/售价</span>
                <span className="text-gray-400">可选</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">毛利率</span>
                <span className="text-gray-400">自动计算</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">优先级</span>
                <span className="text-gray-400">LOW/MEDIUM/HIGH/URGENT</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">截止时间</span>
                <span className="text-gray-400">YYYY-MM-DD</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
