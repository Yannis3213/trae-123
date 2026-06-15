import { useState, useEffect } from 'react';
import { 
  ChevronDown, 
  ChevronUp, 
  Edit3, 
  Check, 
  X, 
  Play,
  Clock,
  User,
  Calendar,
  FileText,
  AlertTriangle,
  History,
  Paperclip,
  RefreshCw
} from 'lucide-react';
import { apiClient } from '../api/client';
import { useAuthStore, canSubmit, canVerify, canReview, canReject } from '../store/authStore';
import { StatusBadge, PriorityBadge, formatDate } from './StatusBadge';
import type { DishOrder, ProcessRecord, Attachment, ExceptionReason, OrderStatus } from '../types';
import { STATUS_LABELS, STATUS_COLORS, ROLE_LABELS } from '../types';

interface ParsedConflictDetail {
  summary: string[];
  details: Array<{
    originalIndex?: number;
    orderNo?: string;
    title?: string;
    existingOrderId?: string;
    existingOrderNo?: string;
    dupField?: string;
    diffFields?: string[];
    error?: string;
    failReason?: string;
  }>;
}

const parseConflictDetails = (raw: string | undefined | null): ParsedConflictDetail | null => {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && 'summary' in parsed && 'details' in parsed) {
      return {
        summary: Array.isArray(parsed.summary) ? parsed.summary : [String(parsed.summary)],
        details: Array.isArray(parsed.details) ? parsed.details : [],
      };
    }
    if (Array.isArray(parsed)) {
      return {
        summary: parsed.map(String),
        details: [],
      };
    }
    return { summary: [String(parsed)], details: [] };
  } catch {
    return { summary: [raw], details: [] };
  }
};

interface OrderDetailProps {
  orderId: string;
}

interface SectionProps {
  title: string;
  icon: any;
  color: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
}

function Section({ title, icon: Icon, color, children, defaultOpen = true }: SectionProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  
  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="w-full px-6 py-4 flex items-center justify-between hover:bg-gray-50 transition-colors"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg flex items-center justify-center" style={{ backgroundColor: `${color}20` }}>
            <Icon size={20} style={{ color }} />
          </div>
          <span className="font-semibold text-gray-800">{title}</span>
        </div>
        {isOpen ? <ChevronUp size={20} className="text-gray-400" /> : <ChevronDown size={20} className="text-gray-400" />}
      </button>
      {isOpen && (
        <div className="px-6 pb-6 border-t border-gray-100">
          {children}
        </div>
      )}
    </div>
  );
}

interface EditableFieldProps {
  label: string;
  value: string | number | undefined;
  editable: boolean;
  type?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
}

function EditableField({ label, value, editable, type = 'text', onChange, placeholder }: EditableFieldProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [tempValue, setTempValue] = useState(String(value || ''));

  useEffect(() => {
    setTempValue(String(value || ''));
  }, [value]);

  const handleSave = () => {
    onChange?.(tempValue);
    setIsEditing(false);
  };

  const handleCancel = () => {
    setTempValue(String(value || ''));
    setIsEditing(false);
  };

  return (
    <div>
      <label className="block text-sm font-medium text-gray-600 mb-1">{label}</label>
      {isEditing && editable ? (
        <div className="flex gap-2">
          <input
            type={type}
            value={tempValue}
            onChange={(e) => setTempValue(e.target.value)}
            className="flex-1 px-3 py-2 border border-blue-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder={placeholder}
            autoFocus
          />
          <button
            onClick={handleSave}
            className="px-3 py-2 bg-green-500 text-white rounded-lg hover:bg-green-600 transition-colors"
          >
            <Check size={18} />
          </button>
          <button
            onClick={handleCancel}
            className="px-3 py-2 bg-gray-300 text-gray-700 rounded-lg hover:bg-gray-400 transition-colors"
          >
            <X size={18} />
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <span className={`${value ? 'text-gray-800' : 'text-gray-400'}`}>
            {value || placeholder || '-'}
          </span>
          {editable && (
            <button
              onClick={() => setIsEditing(true)}
              className="text-blue-500 hover:text-blue-600 opacity-0 group-hover:opacity-100 transition-opacity"
            >
              <Edit3 size={14} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default function OrderDetail({ orderId }: OrderDetailProps) {
  const { user } = useAuthStore();
  const [order, setOrder] = useState<DishOrder | null>(null);
  const [records, setRecords] = useState<ProcessRecord[]>([]);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [exceptions, setExceptions] = useState<ExceptionReason[]>([]);
  const [importBatch, setImportBatch] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rejectRemark, setRejectRemark] = useState('');
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [actionRemark, setActionRemark] = useState('');

  useEffect(() => {
    loadDetail();
  }, [orderId]);

  const loadDetail = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await apiClient.getOrderDetail(orderId);
      if (response.success && response.data) {
        setOrder(response.data.order);
        setRecords(response.data.records);
        setAttachments(response.data.attachments);
        setExceptions(response.data.exceptions);
        setImportBatch(response.data.importBatch || null);
      } else {
        setError(response.error?.message || '加载失败');
      }
    } catch (err: any) {
      setError(err.message || '加载失败');
    } finally {
      setLoading(false);
    }
  };

  const handleFieldChange = (field: string, value: string) => {
    if (!order) return;
    
    const updates: any = {};
    if (field === 'dishName') updates.dish_name = value;
    if (field === 'dishCategory') updates.dish_category = value;
    if (field === 'recipe') updates.recipe = value;
    if (field === 'costPrice') updates.cost_price = parseFloat(value) || 0;
    if (field === 'salePrice') updates.sale_price = parseFloat(value) || 0;
    if (field === 'grossMargin') updates.gross_margin = parseFloat(value) || 0;
    if (field === 'promotionStrategy') updates.promotion_strategy = value;
    if (field === 'storeScope') updates.store_scope = value;
    if (field === 'launchDate') updates.launch_date = value;
    if (field === 'salePeriod') updates.sale_period = value;

    apiClient.updateOrder(orderId, { ...updates, version: order.version }).then((response) => {
      if (response.success && response.data) {
        setOrder(response.data);
      } else {
        setError(response.error?.message || '更新失败');
        setTimeout(() => setError(null), 3000);
      }
    });
  };

  const handleAction = async (action: 'SUBMIT' | 'VERIFY' | 'REVIEW' | 'REJECT') => {
    if (!order) return;
    if (action === 'REJECT' && !rejectRemark.trim()) {
      alert('请填写退回原因');
      return;
    }

    setProcessing(true);
    setError(null);

    try {
      let response;
      const remark = action === 'REJECT' ? rejectRemark : actionRemark;

      if (action === 'SUBMIT') {
        response = await apiClient.submitOrder(orderId, order.version, remark);
      } else if (action === 'VERIFY') {
        response = await apiClient.verifyOrder(orderId, order.version, remark);
      } else if (action === 'REVIEW') {
        response = await apiClient.reviewOrder(orderId, order.version, remark);
      } else {
        response = await apiClient.rejectOrder(orderId, order.version, rejectRemark);
      }

      if (response.success && response.data) {
        setOrder(response.data);
        loadDetail();
        setShowRejectModal(false);
        setRejectRemark('');
        setActionRemark('');
      } else {
        setError(response.error?.message || '操作失败');
        setTimeout(() => setError(null), 5000);
      }
    } catch (err: any) {
      setError(err.message || '操作失败');
      setTimeout(() => setError(null), 5000);
    } finally {
      setProcessing(false);
    }
  };

  const canEdit = () => {
    if (!order || !user) return false;
    if (order.status === 'ARCHIVED') return false;
    if (user.role === 'STORE_MANAGER' && ['DRAFT', 'PENDING_SUBMIT', 'REJECTED'].includes(order.status)) {
      return order.current_handler_id === user.userId;
    }
    return false;
  };

  const isHandler = () => {
    return order && user && order.current_handler_id === user.userId;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-pulse text-gray-500">加载中...</div>
      </div>
    );
  }

  if (error && !order) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-4">
        <AlertTriangle className="text-red-500" size={48} />
        <p className="text-gray-600">{error}</p>
        <button
          onClick={loadDetail}
          className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
        >
          重新加载
        </button>
      </div>
    );
  }

  if (!order) return null;

  const editable = canEdit();
  const handler = isHandler();

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
        <div className="flex items-start justify-between mb-6">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <h1 className="text-2xl font-bold text-gray-800">{order.title}</h1>
              <StatusBadge status={order.status} />
              <PriorityBadge priority={order.priority} />
            </div>
            <div className="flex items-center gap-6 text-sm text-gray-500">
              <span className="flex items-center gap-1">
                <FileText size={14} />
                {order.order_no}
              </span>
              <span className="flex items-center gap-1">
                <User size={14} />
                创建人：{order.creator_name}
              </span>
              <span className="flex items-center gap-1">
                <User size={14} />
                当前处理人：{order.current_handler_name}
              </span>
              <span className="flex items-center gap-1">
                <Calendar size={14} />
                截止：{formatDate(order.deadline || '')}
              </span>
              {order.import_batch_id && (
                <span className="flex items-center gap-1 text-purple-600">
                  <FileText size={14} />
                  导入批次：{order.import_batch_id.slice(0, 8)}
                </span>
              )}
            </div>
          </div>
          <button
            onClick={loadDetail}
            className="flex items-center gap-2 px-4 py-2 text-gray-600 hover:text-gray-800 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <RefreshCw size={16} />
            刷新
          </button>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg flex items-center gap-3 text-red-700">
            <AlertTriangle size={20} />
            <span>{error}</span>
          </div>
        )}

        {exceptions.filter(e => !e.resolved).length > 0 && (
          <div className="mb-6 p-4 bg-orange-50 border border-orange-200 rounded-lg">
            <div className="flex items-center gap-2 text-orange-700 font-medium mb-2">
              <AlertTriangle size={18} />
              <span>存在未解决的异常</span>
            </div>
            <ul className="space-y-1">
              {exceptions.filter(e => !e.resolved).map((ex) => (
                <li key={ex.id} className="text-sm text-orange-600">
                  • [{ex.type}] {ex.message}
                  <span className="text-xs text-orange-400 ml-2">({formatDate(ex.created_at)})</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {exceptions.length > 0 && exceptions.some(e => e.resolved) && (
          <div className="mb-6">
            <details className="bg-gray-50 border border-gray-200 rounded-lg">
              <summary className="px-4 py-3 cursor-pointer text-sm font-medium text-gray-700 hover:bg-gray-100 rounded-lg flex items-center justify-between">
                <span className="flex items-center gap-2">
                  <FileText size={16} className="text-gray-500" />
                  完整异常审计（含已解决 · 共 {exceptions.length} 条）
                </span>
              </summary>
              <div className="px-4 pb-4 pt-2 space-y-2 max-h-80 overflow-y-auto border-t border-gray-200 mt-2">
                {exceptions.map((ex) => (
                  <div
                    key={ex.id}
                    className={`p-3 rounded-lg border text-sm ${
                      ex.resolved
                        ? 'bg-green-50 border-green-200'
                        : 'bg-orange-50 border-orange-200'
                    }`}
                  >
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                        ex.resolved
                          ? 'bg-green-100 text-green-700'
                          : 'bg-orange-100 text-orange-700'
                      }`}>
                        {ex.resolved ? '已解决' : '未解决'}
                      </span>
                      <span className="text-xs font-medium text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full">
                        {ex.type}
                      </span>
                      <span className="text-xs text-gray-400">{formatDate(ex.created_at)}</span>
                    </div>
                    <div className={ex.resolved ? 'text-green-700' : 'text-orange-700'}>
                      {ex.message}
                    </div>
                  </div>
                ))}
              </div>
            </details>
          </div>
        )}

        <div className="flex items-center gap-3 flex-wrap">
          {canSubmit(user?.role) && handler && ['DRAFT', 'PENDING_SUBMIT', 'REJECTED'].includes(order.status) && (
            <button
              onClick={() => handleAction('SUBMIT')}
              disabled={processing}
              className="flex items-center gap-2 px-6 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
            >
              <Play size={18} />
              提交审核
            </button>
          )}
          {canVerify(user?.role) && handler && order.status === 'PENDING_VERIFY' && (
            <>
              <button
                onClick={() => handleAction('VERIFY')}
                disabled={processing}
                className="flex items-center gap-2 px-6 py-2.5 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50"
              >
                <Check size={18} />
                核验通过
              </button>
              <button
                onClick={() => setShowRejectModal(true)}
                disabled={processing}
                className="flex items-center gap-2 px-6 py-2.5 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50"
              >
                <X size={18} />
                退回补正
              </button>
            </>
          )}
          {canReview(user?.role) && handler && order.status === 'PENDING_REVIEW' && (
            <>
              <button
                onClick={() => handleAction('REVIEW')}
                disabled={processing}
                className="flex items-center gap-2 px-6 py-2.5 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50"
              >
                <Check size={18} />
                复核通过
              </button>
              <button
                onClick={() => setShowRejectModal(true)}
                disabled={processing}
                className="flex items-center gap-2 px-6 py-2.5 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50"
              >
                <X size={18} />
                退回补正
              </button>
            </>
          )}
          <span className="text-sm text-gray-400 ml-4">
            版本 v{order.version}
          </span>
        </div>
      </div>

      <div className="space-y-4">
        <Section title="菜单上新" icon={FileText} color="#3498db" defaultOpen={true}>
          <div className="pt-4 grid grid-cols-1 md:grid-cols-2 gap-6 group">
            <EditableField
              label="菜品名称"
              value={order.dish_name}
              editable={editable}
              onChange={(v) => handleFieldChange('dishName', v)}
              placeholder="请输入菜品名称"
            />
            <EditableField
              label="菜品分类"
              value={order.dish_category}
              editable={editable}
              onChange={(v) => handleFieldChange('dishCategory', v)}
              placeholder="请输入菜品分类"
            />
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-600 mb-1">配方说明</label>
              {editable ? (
                <textarea
                  value={order.recipe || ''}
                  onChange={(e) => handleFieldChange('recipe', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 min-h-[100px]"
                  placeholder="请输入配方说明"
                />
              ) : (
                <p className="text-gray-800">{order.recipe || '-'}</p>
              )}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-600 mb-1">菜品图片</label>
              {order.dish_image ? (
                <div className="w-32 h-32 rounded-lg overflow-hidden bg-gray-100">
                  <img src={order.dish_image} alt={order.dish_name} className="w-full h-full object-cover" />
                </div>
              ) : (
                <div className="w-32 h-32 rounded-lg bg-gray-100 flex items-center justify-center text-gray-400">
                  暂无图片
                </div>
              )}
            </div>
          </div>
        </Section>

        <Section title="价格审批" icon={FileText} color="#27ae60" defaultOpen={true}>
          <div className="pt-4 grid grid-cols-1 md:grid-cols-3 gap-6 group">
            <EditableField
              label="成本价 (元)"
              value={order.cost_price}
              editable={editable}
              type="number"
              onChange={(v) => handleFieldChange('costPrice', v)}
              placeholder="0.00"
            />
            <EditableField
              label="售价 (元)"
              value={order.sale_price}
              editable={editable}
              type="number"
              onChange={(v) => handleFieldChange('salePrice', v)}
              placeholder="0.00"
            />
            <EditableField
              label="毛利率 (%)"
              value={order.gross_margin}
              editable={editable}
              type="number"
              onChange={(v) => handleFieldChange('grossMargin', v)}
              placeholder="0.00"
            />
            <div className="md:col-span-3">
              <label className="block text-sm font-medium text-gray-600 mb-1">促销策略</label>
              {editable ? (
                <textarea
                  value={order.promotion_strategy || ''}
                  onChange={(e) => handleFieldChange('promotionStrategy', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="请输入促销策略"
                />
              ) : (
                <p className="text-gray-800">{order.promotion_strategy || '-'}</p>
              )}
            </div>
          </div>
        </Section>

        <Section title="门店发布" icon={FileText} color="#9b59b6" defaultOpen={true}>
          <div className="pt-4 grid grid-cols-1 md:grid-cols-2 gap-6 group">
            <div>
              <label className="block text-sm font-medium text-gray-600 mb-1">发布门店范围</label>
              {editable ? (
                <textarea
                  value={order.store_scope || ''}
                  onChange={(e) => handleFieldChange('storeScope', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="如：全部门店、华东区域门店、朝阳店/海淀店"
                  rows={3}
                />
              ) : (
                <p className="text-gray-800">
                  {order.store_scope || '-'}
                </p>
              )}
            </div>
            <EditableField
              label="预计上架日期"
              value={order.launch_date}
              editable={editable}
              type="date"
              onChange={(v) => handleFieldChange('launchDate', v)}
            />
            <div>
              <label className="block text-sm font-medium text-gray-600 mb-1">售卖周期</label>
              {editable ? (
                <input
                  type="text"
                  value={order.sale_period || ''}
                  onChange={(e) => handleFieldChange('salePeriod', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="如：2024年夏季、长期供应"
                />
              ) : (
                <p className="text-gray-800">{order.sale_period || '-'}</p>
              )}
            </div>
          </div>
        </Section>

        <Section title="证据附件" icon={Paperclip} color="#f39c12" defaultOpen={false}>
          <div className="pt-4">
            {attachments.length === 0 ? (
              <p className="text-gray-500">暂无附件</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {attachments.map((att) => (
                  <div key={att.id} className="p-4 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors">
                    <div className="font-medium text-gray-800 truncate">{att.file_name}</div>
                    <div className="text-xs text-gray-500 mt-1">
                      {att.evidence_type} · {(att.file_size / 1024).toFixed(1)} KB
                    </div>
                    <div className="text-xs text-gray-400 mt-1">
                      上传于 {formatDate(att.uploaded_at)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Section>

        {importBatch && (
          <Section title="导入批次信息" icon={FileText} color="#8b5cf6" defaultOpen={false}>
            <div className="pt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-600 mb-1">批次号</label>
                <span className="text-gray-800 font-mono">{importBatch.batch_no}</span>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-600 mb-1">数据来源</label>
                <span className="text-gray-800">{importBatch.source}</span>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-600 mb-1">导入结果</label>
                <span className="text-gray-800">
                  成功 {importBatch.success_count} 条 / 失败 {importBatch.fail_count} 条 / 共 {importBatch.total_count} 条
                </span>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-600 mb-1">导入时间</label>
                <span className="text-gray-800">{formatDate(importBatch.created_at)}</span>
              </div>
              {importBatch.conflict_details && (
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-600 mb-1">冲突差异</label>
                  <div className="p-3 bg-orange-50 border border-orange-200 rounded-lg text-sm text-orange-800">
                    {(() => {
                      try {
                        const details = JSON.parse(importBatch.conflict_details);
                        return details.map((d: string, i: number) => (
                          <div key={i} className="flex items-start gap-2">
                            <AlertTriangle size={14} className="mt-0.5 flex-shrink-0" />
                            <span>{d}</span>
                          </div>
                        ));
                      } catch {
                        return importBatch.conflict_details;
                      }
                    })()}
                  </div>
                </div>
              )}
            </div>
          </Section>
        )}

        <Section title="处理记录" icon={History} color="#1e3a5f" defaultOpen={true}>
          <div className="pt-4">
            {records.length === 0 ? (
              <p className="text-gray-500">暂无处理记录</p>
            ) : (
              <div className="relative">
                <div className="absolute left-4 top-0 bottom-0 w-0.5 bg-gray-200" />
                <div className="space-y-6">
                  {records.map((record) => {
                    const color = STATUS_COLORS[record.to_status as OrderStatus] || '#95a5a6';
                    return (
                      <div key={record.id} className="relative pl-10">
                        <div 
                          className="absolute left-2 w-5 h-5 rounded-full border-2 border-white shadow"
                          style={{ backgroundColor: color }}
                        />
                        <div className="bg-gray-50 rounded-lg p-4">
                          <div className="flex items-center justify-between mb-2">
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-gray-800">{record.operator_name}</span>
                              <span className="text-xs px-2 py-0.5 bg-gray-200 rounded text-gray-600">
                                {ROLE_LABELS[record.operator_role]}
                              </span>
                              <span className="text-gray-600">{record.action}</span>
                            </div>
                            <span className="text-xs text-gray-400">{formatDate(record.created_at)}</span>
                          </div>
                          <div className="flex items-center gap-2 text-sm">
                            <span 
                              className="px-2 py-0.5 rounded text-xs"
                              style={{ backgroundColor: `${STATUS_COLORS[record.from_status as OrderStatus]}20`, color: STATUS_COLORS[record.from_status as OrderStatus] }}
                            >
                              {STATUS_LABELS[record.from_status as OrderStatus]}
                            </span>
                            <span className="text-gray-400">→</span>
                            <span 
                              className="px-2 py-0.5 rounded text-xs"
                              style={{ backgroundColor: `${STATUS_COLORS[record.to_status as OrderStatus]}20`, color: STATUS_COLORS[record.to_status as OrderStatus] }}
                            >
                              {STATUS_LABELS[record.to_status as OrderStatus]}
                            </span>
                          </div>
                          {record.remark && (
                            <p className="mt-2 text-sm text-gray-600 bg-white p-2 rounded border border-gray-200">
                              {record.remark}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </Section>
      </div>

      {showRejectModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md mx-4">
            <div className="p-6 border-b border-gray-100">
              <h3 className="text-lg font-semibold text-gray-800">退回补正</h3>
            </div>
            <div className="p-6">
              <label className="block text-sm font-medium text-gray-700 mb-2">退回原因</label>
              <textarea
                value={rejectRemark}
                onChange={(e) => setRejectRemark(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 min-h-[120px]"
                placeholder="请详细说明退回原因，便于门店店长补正材料..."
              />
            </div>
            <div className="p-6 border-t border-gray-100 flex justify-end gap-3">
              <button
                onClick={() => {
                  setShowRejectModal(false);
                  setRejectRemark('');
                }}
                className="px-4 py-2 border border-gray-300 text-gray-600 rounded-lg hover:bg-gray-50 transition-colors"
              >
                取消
              </button>
              <button
                onClick={() => handleAction('REJECT')}
                disabled={processing || !rejectRemark.trim()}
                className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50"
              >
                {processing ? '处理中...' : '确认退回'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
