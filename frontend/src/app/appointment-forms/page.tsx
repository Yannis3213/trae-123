'use client';

import { Suspense, useState, useEffect, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';
import {
  AppointmentForm,
  ListResponse,
  BatchResponse,
  AppointmentStatus,
  Priority,
  ExpiryStatus,
  User,
  STATUS_LABELS,
  PRIORITY_LABELS,
  EXPIRY_STATUS_LABELS,
  ROLE_LABELS,
  computeExpiryStatus,
  parseJSONField,
} from '@/lib/types';
import AuthLayout from '@/components/AuthLayout';
import StatusBadge from '@/components/StatusBadge';
import ExpiryBadge from '@/components/ExpiryBadge';
import ConfirmDialog from '@/components/ConfirmDialog';

const priorityColors: Record<Priority, string> = {
  high: 'bg-red-100 text-red-800',
  medium: 'bg-yellow-100 text-yellow-800',
  low: 'bg-green-100 text-green-800',
};

const batchActionConfig: Record<string, { label: string; btnClass: string; requiredRole: string }> = {
  batch_sign: {
    label: '批量签收',
    btnClass: 'bg-blue-600 hover:bg-blue-700',
    requiredRole: 'approval_officer',
  },
  batch_return: {
    label: '批量退回',
    btnClass: 'bg-yellow-500 hover:bg-yellow-600',
    requiredRole: 'approval_officer',
  },
  batch_confirm: {
    label: '批量确认',
    btnClass: 'bg-green-600 hover:bg-green-700',
    requiredRole: 'hall_manager',
  },
};

function AppointmentFormsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [forms, setForms] = useState<AppointmentForm[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [user, setUser] = useState<User | null>(null);
  const [batchReturnRemarks, setBatchReturnRemarks] = useState('');
  const [batchError, setBatchError] = useState('');

  const [filterStatus, setFilterStatus] = useState<AppointmentStatus | ''>(
    (searchParams.get('status') as AppointmentStatus) || ''
  );
  const [filterPriority, setFilterPriority] = useState<Priority | ''>('');
  const [filterResponsible, setFilterResponsible] = useState('');
  const [filterExceptionTag, setFilterExceptionTag] = useState('');
  const [filterExpiry, setFilterExpiry] = useState<ExpiryStatus | ''>(
    (searchParams.get('expiry_status') as ExpiryStatus) || ''
  );
  const [keyword, setKeyword] = useState('');

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState<'batch_sign' | 'batch_return' | 'batch_confirm' | null>(null);

  useEffect(() => {
    const userStr = localStorage.getItem('user');
    if (userStr) setUser(JSON.parse(userStr));
  }, []);

  const loadForms = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filterStatus) params.set('status', filterStatus);
      if (filterPriority) params.set('priority', filterPriority);
      if (filterResponsible) params.set('responsible_person', filterResponsible);
      if (filterExceptionTag) params.set('exception_tags', filterExceptionTag);
      if (filterExpiry) params.set('expiry_status', filterExpiry);
      if (keyword) params.set('keyword', keyword);
      const res = await api.get<ListResponse>(
        `/api/appointment-forms?${params.toString()}`
      );
      setForms(res.data || []);
    } catch {
      // handle error
    } finally {
      setLoading(false);
    }
  }, [filterStatus, filterPriority, filterResponsible, filterExceptionTag, filterExpiry, keyword]);

  useEffect(() => {
    loadForms();
  }, [loadForms]);

  const toggleSelect = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  };

  const toggleAll = () => {
    if (selected.size === forms.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(forms.map((f) => f.id)));
    }
  };

  const canUseBatchAction = (action: string) => {
    if (!user) return false;
    const config = batchActionConfig[action];
    return config && config.requiredRole === user.role;
  };

  const handleBatchAction = async () => {
    if (!confirmAction || selected.size === 0) return;
    setBatchError('');

    if (confirmAction === 'batch_return' && !batchReturnRemarks.trim()) {
      setBatchError('批量退回必须填写退回原因');
      return;
    }

    try {
      const ids = Array.from(selected);
      const res = await api.post<BatchResponse>('/api/appointment-forms/batch', {
        action: confirmAction,
        ids,
        remarks: batchReturnRemarks,
      });
      sessionStorage.setItem('batchResult', JSON.stringify(res));
      setConfirmOpen(false);
      setConfirmAction(null);
      setBatchReturnRemarks('');
      router.push('/appointment-forms/batch-result');
    } catch (err) {
      setBatchError(err instanceof Error ? err.message : '操作失败');
    }
  };

  const openConfirm = (action: 'batch_sign' | 'batch_return' | 'batch_confirm') => {
    setConfirmAction(action);
    setConfirmOpen(true);
    setBatchError('');
  };

  const actionLabels: Record<string, string> = {
    batch_sign: '批量签收',
    batch_return: '批量退回',
    batch_confirm: '批量确认',
  };

  return (
    <>
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <h2 className="text-xl font-semibold text-gray-900">预约办理单</h2>
            {user && (
              <span className="text-xs text-gray-500">
                当前角色：<span className="text-[#1a365d] font-medium">{ROLE_LABELS[user.role]}</span>
              </span>
            )}
          </div>
          {user?.role === 'window_clerk' && (
            <Link
              href="/appointment-forms/new"
              className="px-4 py-2 text-sm bg-[#1a365d] text-white rounded-lg hover:bg-[#2b6cb0] transition-colors"
            >
              新建办理单
            </Link>
          )}
        </div>

        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as AppointmentStatus | '')}
              className="px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2b6cb0]"
            >
              <option value="">全部状态</option>
              {Object.entries(STATUS_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
            <select
              value={filterPriority}
              onChange={(e) => setFilterPriority(e.target.value as Priority | '')}
              className="px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2b6cb0]"
            >
              <option value="">全部优先级</option>
              {Object.entries(PRIORITY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
            <input
              type="text"
              placeholder="责任人"
              value={filterResponsible}
              onChange={(e) => setFilterResponsible(e.target.value)}
              className="px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2b6cb0]"
            />
            <input
              type="text"
              placeholder="异常标签"
              value={filterExceptionTag}
              onChange={(e) => setFilterExceptionTag(e.target.value)}
              className="px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2b6cb0]"
            />
            <select
              value={filterExpiry}
              onChange={(e) => setFilterExpiry(e.target.value as ExpiryStatus | '')}
              className="px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2b6cb0]"
            >
              <option value="">全部到期状态</option>
              {Object.entries(EXPIRY_STATUS_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="关键词搜索"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                className="flex-1 px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2b6cb0]"
              />
              <button
                onClick={loadForms}
                className="px-3 py-2 text-sm bg-[#1a365d] text-white rounded-lg hover:bg-[#2b6cb0] transition-colors"
              >
                搜索
              </button>
            </div>
          </div>
        </div>

        {selected.size > 0 && (
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-sm text-blue-700">
                已选择 <strong>{selected.size}</strong> 条
              </span>
              {(Object.keys(batchActionConfig) as ('batch_sign' | 'batch_return' | 'batch_confirm')[]).map((action) => (
                canUseBatchAction(action) && (
                  <button
                    key={action}
                    onClick={() => openConfirm(action)}
                    className={`px-3 py-1.5 text-xs text-white rounded transition-colors ${batchActionConfig[action].btnClass}`}
                  >
                    {batchActionConfig[action].label}
                  </button>
                )
              ))}
              <button
                onClick={() => setSelected(new Set())}
                className="px-3 py-1.5 text-xs text-gray-600 hover:text-gray-800 transition-colors"
              >
                取消选择
              </button>
            </div>
          </div>
        )}

        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          {loading ? (
            <div className="p-12 text-center text-gray-500">加载中...</div>
          ) : forms.length === 0 ? (
            <div className="p-12 text-center text-gray-500">暂无数据</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200">
                    <th className="px-4 py-3 text-left">
                      <input
                        type="checkbox"
                        checked={selected.size === forms.length && forms.length > 0}
                        onChange={toggleAll}
                        className="rounded border-gray-300"
                      />
                    </th>
                    <th className="px-4 py-3 text-left font-medium text-gray-700">取号</th>
                    <th className="px-4 py-3 text-left font-medium text-gray-700">责任人</th>
                    <th className="px-4 py-3 text-left font-medium text-gray-700">优先级</th>
                    <th className="px-4 py-3 text-left font-medium text-gray-700">截止时间</th>
                    <th className="px-4 py-3 text-left font-medium text-gray-700">当前处理人</th>
                    <th className="px-4 py-3 text-left font-medium text-gray-700">处理角色</th>
                    <th className="px-4 py-3 text-left font-medium text-gray-700">状态</th>
                    <th className="px-4 py-3 text-left font-medium text-gray-700">异常标签</th>
                    <th className="px-4 py-3 text-left font-medium text-gray-700">到期状态</th>
                  </tr>
                </thead>
                <tbody>
                  {forms.map((form) => {
                    const expiry = computeExpiryStatus(form.deadline);
                    const tags = parseJSONField<string[]>(form.exception_tags, []);
                    return (
                      <tr
                        key={form.id}
                        className="border-b border-gray-100 hover:bg-gray-50 cursor-pointer"
                        onClick={() => router.push(`/appointment-forms/${form.id}`)}
                      >
                        <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={selected.has(form.id)}
                            onChange={() => toggleSelect(form.id)}
                            className="rounded border-gray-300"
                          />
                        </td>
                        <td className="px-4 py-3 font-mono text-[#1a365d]">{form.ticket_number}</td>
                        <td className="px-4 py-3">{form.responsible_person}</td>
                        <td className="px-4 py-3">
                          <span className={`inline-block px-2 py-0.5 text-xs font-medium rounded ${priorityColors[form.priority]}`}>
                            {PRIORITY_LABELS[form.priority]}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-gray-600">
                          {new Date(form.deadline).toLocaleString('zh-CN')}
                        </td>
                        <td className="px-4 py-3">
                          {form.current_handler.includes('办理池') ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200 rounded">
                              <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
                              {form.current_handler}
                            </span>
                          ) : (
                            <span>{form.current_handler}</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-block px-2 py-0.5 text-xs bg-gray-100 text-gray-700 rounded">
                            {ROLE_LABELS[form.current_handler_role as keyof typeof ROLE_LABELS] || form.current_handler_role}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge status={form.status} />
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex gap-1 flex-wrap">
                            {tags.map((tag) => (
                              <span
                                key={tag}
                                className="inline-block px-1.5 py-0.5 text-xs bg-orange-100 text-orange-700 rounded"
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <ExpiryBadge status={expiry} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title={confirmAction ? actionLabels[confirmAction] : ''}
        confirmText="确认"
        confirmBtnClass={
          confirmAction === 'batch_return'
            ? 'bg-yellow-500 hover:bg-yellow-600'
            : confirmAction === 'batch_sign'
              ? 'bg-blue-600 hover:bg-blue-700'
              : 'bg-green-600 hover:bg-green-700'
        }
        message={
          confirmAction && confirmAction !== 'batch_return'
            ? `确认${actionLabels[confirmAction]} ${selected.size} 条办理单？`
            : undefined
        }
        children={
          confirmAction === 'batch_return' ? (
            <div className="space-y-3">
              <p className="text-sm text-gray-700">确认{actionLabels[confirmAction]} {selected.size} 条办理单？</p>
              <textarea
                placeholder="请输入退回原因（必填）"
                value={batchReturnRemarks}
                onChange={(e) => setBatchReturnRemarks(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2b6cb0]"
                rows={3}
              />
              {batchError && <p className="text-xs text-red-600">{batchError}</p>}
            </div>
          ) : null
        }
        onConfirm={handleBatchAction}
        onCancel={() => {
          setConfirmOpen(false);
          setConfirmAction(null);
          setBatchReturnRemarks('');
          setBatchError('');
        }}
      />
    </>
  );
}

export default function AppointmentFormsPage() {
  return (
    <AuthLayout>
      <Suspense fallback={<div className="p-12 text-center text-gray-500">加载中...</div>}>
        <AppointmentFormsContent />
      </Suspense>
    </AuthLayout>
  );
}
