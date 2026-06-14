'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import {
  ScheduleRecord,
  STATUS_LABELS,
  URGENCY_LABELS,
  URGENCY_COLORS,
  ModuleStatistics,
} from '@/lib/types';
import { useUser } from '../UserContext';

const STATUS_OPTIONS = [
  { value: '', label: '全部状态' },
  { value: 'draft', label: '草稿' },
  { value: 'pending_confirm', label: '待确认' },
  { value: 'pending_review', label: '待审核' },
  { value: 'exception', label: '异常' },
  { value: 'rechecked', label: '已复查' },
  { value: 'archived', label: '已归档' },
];

type BusinessModule = 'shift' | 'attendance' | 'register';
type RecordGroup = 'missing' | 'pending' | 'completed';

const MODULES: { key: BusinessModule; label: string; desc: string }[] = [
  { key: 'shift', label: '班次排班', desc: '月度班次排班登记管理' },
  { key: 'attendance', label: '考勤确认', desc: '月度考勤数据确认管理' },
  { key: 'register', label: '排班记录登记', desc: '排班记录登记补正归档' },
];

const GROUP_LABELS: Record<RecordGroup, { label: string; color: string; icon: string }> = {
  missing: { label: '缺材料', color: '#faad14', icon: '⚠' },
  pending: { label: '待办', color: '#1890ff', icon: '📋' },
  completed: { label: '已完成', color: '#52c41a', icon: '✅' },
};

function formatDate(dateStr: string | null) {
  if (!dateStr) return '-';
  const date = new Date(dateStr);
  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getStatusTagClass(status: string) {
  const map: Record<string, string> = {
    draft: 'tag-gray', pending_confirm: 'tag-blue', pending_review: 'tag-purple',
    exception: 'tag-red', rechecked: 'tag-orange', archived: 'tag-green',
  };
  return map[status] || 'tag-gray';
}

export default function RecordsListPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { currentUser } = useUser();

  const activeModule = (searchParams.get('module') as BusinessModule) || 'register';
  const activeGroup = (searchParams.get('group') as RecordGroup) || '';

  const [records, setRecords] = useState<ScheduleRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showBatchModal, setShowBatchModal] = useState<string | null>(null);
  const [batchOpinion, setBatchOpinion] = useState('');
  const [batchLoading, setBatchLoading] = useState(false);
  const [moduleStats, setModuleStats] = useState<ModuleStatistics[]>([]);

  const [filters, setFilters] = useState({
    status: searchParams.get('status') || '',
    urgency: searchParams.get('urgency') || '',
    store_name: searchParams.get('store_name') || '',
    schedule_month: searchParams.get('schedule_month') || '',
    page: parseInt(searchParams.get('page') || '1'),
    page_size: parseInt(searchParams.get('page_size') || '20'),
  });

  const loadRecords = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await api.listRecords({
        ...filters,
        module: activeModule,
        group: activeGroup || undefined,
      });
      setRecords(data.items);
      setTotal(data.total);
      setSelectedIds(new Set());
    } catch (err: any) {
      setError(err.message || '加载失败');
    } finally {
      setLoading(false);
    }
  }, [filters, activeModule, activeGroup, currentUser]);

  const loadModuleStats = useCallback(async () => {
    try {
      const stats = await api.getModuleStatistics();
      setModuleStats(stats);
    } catch {
      // ignore
    }
  }, [currentUser]);

  useEffect(() => {
    loadRecords();
    loadModuleStats();
  }, [loadRecords, loadModuleStats]);

  const updateFilters = (updates: Partial<typeof filters>) => {
    const newFilters = { ...filters, ...updates, page: 1 };
    setFilters(newFilters);
    const params = new URLSearchParams();
    Object.entries(newFilters).forEach(([k, v]) => {
      if (v !== '' && v !== undefined && v !== null) {
        params.set(k, String(v));
      }
    });
    params.set('module', activeModule);
    if (activeGroup) params.set('group', activeGroup);
    router.push(`/records?${params.toString()}`);
  };

  const switchModule = (module: BusinessModule) => {
    const params = new URLSearchParams();
    params.set('module', module);
    router.push(`/records?${params.toString()}`);
    setFilters({ status: '', urgency: '', store_name: '', schedule_month: '', page: 1, page_size: 20 });
  };

  const switchGroup = (group: RecordGroup | '') => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('module', activeModule);
    if (group) {
      params.set('group', group);
    } else {
      params.delete('group');
    }
    params.delete('page');
    router.push(`/records?${params.toString()}`);
  };

  const currentModuleStat = moduleStats.find(m => m.module === activeModule);

  const toggleSelect = (id: number) => {
    const newSelected = new Set(selectedIds);
    if (newSelected.has(id)) newSelected.delete(id);
    else newSelected.add(id);
    setSelectedIds(newSelected);
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === records.length && records.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(records.map(r => r.id)));
    }
  };

  const handleBatchAction = (action: string) => {
    setShowBatchModal(action);
    setBatchOpinion('');
  };

  const executeBatchAction = async () => {
    if (selectedIds.size === 0) return;
    try {
      setBatchLoading(true);
      const results = await api.batchAction({
        record_ids: Array.from(selectedIds),
        action: showBatchModal || '',
        opinion: batchOpinion,
      });
      const resultParam = encodeURIComponent(JSON.stringify(results));
      router.push(`/batch-result?results=${resultParam}&action=${showBatchModal}&module=${activeModule}&group=${activeGroup}`);
    } catch (err: any) {
      alert(err.message || '批量操作失败');
    } finally {
      setBatchLoading(false);
      setShowBatchModal(null);
      loadRecords();
      loadModuleStats();
    }
  };

  const totalPages = Math.ceil(total / filters.page_size);
  const canCreate = currentUser?.role === 'store_manager' || currentUser?.role === 'registrar';

  const isShiftMissing = (r: ScheduleRecord) => !r.shift_count || !r.shift_evidence;
  const isAttendanceMissing = (r: ScheduleRecord) => !r.attendance_count || !r.attendance_evidence;

  const buildDetailLink = (id: number) =>
    `/records/${id}?module=${activeModule}${activeGroup ? '&group=' + activeGroup : ''}`;

  const groupedRecords: Record<RecordGroup, ScheduleRecord[]> = {
    missing: [],
    pending: [],
    completed: [],
  };
  if (!activeGroup) {
    records.forEach(r => {
      const g = (r.group_name || 'pending') as RecordGroup;
      if (groupedRecords[g]) groupedRecords[g].push(r);
    });
  }

  const renderRecordRow = (record: ScheduleRecord) => {
    const shiftMissing = isShiftMissing(record);
    const attendanceMissing = isAttendanceMissing(record);
    return (
      <tr key={record.id}>
        <td className="checkbox-cell">
          <input type="checkbox" checked={selectedIds.has(record.id)} onChange={() => toggleSelect(record.id)} />
        </td>
        <td><Link href={buildDetailLink(record.id)}>{record.record_no}</Link></td>
        <td>{record.store_name}</td>
        <td>{record.schedule_month}</td>
        {activeModule !== 'attendance' && (
          <td>
            <div>{record.shift_count || 0} 个班次{shiftMissing && <span className="text-danger" style={{ marginLeft: '6px', fontSize: '12px' }}>⚠️缺材料</span>}</div>
            <div className="text-muted" style={{ fontSize: '12px' }}>{record.shift_evidence || '无排班证据'}</div>
          </td>
        )}
        {activeModule !== 'shift' && (
          <td>
            <div>{record.attendance_count || 0} 条考勤{attendanceMissing && <span className="text-danger" style={{ marginLeft: '6px', fontSize: '12px' }}>⚠️缺材料</span>}</div>
            <div className="text-muted" style={{ fontSize: '12px' }}>{record.attendance_evidence || '无考勤证据'}</div>
          </td>
        )}
        <td><span className={`tag ${getStatusTagClass(record.status)}`}>{STATUS_LABELS[record.status] || record.status}</span></td>
        <td><span style={{ color: URGENCY_COLORS[record.urgency_level] }}>{URGENCY_LABELS[record.urgency_level]}</span></td>
        <td>{record.current_handler_name || '-'}</td>
        <td>{formatDate(record.deadline)}</td>
        <td><Link href={buildDetailLink(record.id)}>查看</Link></td>
      </tr>
    );
  };

  const renderRecordTable = (items: ScheduleRecord[], colSpan: number) => (
    <table>
      <thead>
        <tr>
          <th className="checkbox-cell"><input type="checkbox" checked={items.length > 0 && selectedIds.size === items.length} onChange={toggleSelectAll} /></th>
          <th>记录编号</th><th>门店名称</th><th>排班月份</th>
          {activeModule !== 'attendance' && <th>班次排班</th>}
          {activeModule !== 'shift' && <th>考勤确认</th>}
          <th>状态</th><th>紧急度</th><th>处理人</th><th>截止时间</th><th>操作</th>
        </tr>
      </thead>
      <tbody>
        {items.length === 0 ? <tr><td colSpan={colSpan} className="empty">暂无数据</td></tr> : items.map(renderRecordRow)}
      </tbody>
    </table>
  );

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">排班记录工作台</h1>
        <div style={{ display: 'flex', gap: '8px' }}>
          {canCreate && <button className="btn btn-primary" onClick={() => setShowCreateModal(true)}>+ 新建记录</button>}
        </div>
      </div>

      <div className="card" style={{ padding: '0', marginBottom: '16px' }}>
        <div className="tabs" style={{ padding: '0 20px', margin: 0 }}>
          {MODULES.map(m => {
            const stat = moduleStats.find(s => s.module === m.key);
            return (
              <div key={m.key} className={`tab ${activeModule === m.key ? 'active' : ''}`} onClick={() => switchModule(m.key)}>
                {m.label}
                {stat && <span className="text-muted" style={{ marginLeft: '6px', fontSize: '12px' }}>({stat.total})</span>}
              </div>
            );
          })}
        </div>
        <div style={{ padding: '16px 20px', background: '#fafafa', borderBottom: '1px solid #f0f0f0' }}>
          <div className="text-muted" style={{ fontSize: '13px', marginBottom: '12px' }}>
            {MODULES.find(m => m.key === activeModule)?.desc}
            {currentUser && <span style={{ marginLeft: '8px' }}>· 当前角色：{currentUser.real_name}</span>}
          </div>
          {currentModuleStat && (
            <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
              <button
                onClick={() => switchGroup('missing')}
                style={{
                  background: activeGroup === 'missing' ? '#fffbe6' : 'transparent',
                  border: activeGroup === 'missing' ? '1px solid #faad14' : '1px solid transparent',
                  borderRadius: '4px', padding: '6px 12px', cursor: 'pointer',
                }}
              >
                <span style={{ fontSize: '12px', color: '#faad14' }}>⚠️ 缺材料</span>
                <span style={{ fontWeight: 600, marginLeft: '4px', color: '#faad14' }}>{currentModuleStat.missing}</span>
              </button>
              <button
                onClick={() => switchGroup('pending')}
                style={{
                  background: activeGroup === 'pending' ? '#e6f7ff' : 'transparent',
                  border: activeGroup === 'pending' ? '1px solid #1890ff' : '1px solid transparent',
                  borderRadius: '4px', padding: '6px 12px', cursor: 'pointer',
                }}
              >
                <span style={{ fontSize: '12px', color: '#1890ff' }}>📋 我的待办</span>
                <span style={{ fontWeight: 600, marginLeft: '4px', color: '#1890ff' }}>{currentModuleStat.my_pending}</span>
              </button>
              <button
                onClick={() => switchGroup('completed')}
                style={{
                  background: activeGroup === 'completed' ? '#f6ffed' : 'transparent',
                  border: activeGroup === 'completed' ? '1px solid #52c41a' : '1px solid transparent',
                  borderRadius: '4px', padding: '6px 12px', cursor: 'pointer',
                }}
              >
                <span style={{ fontSize: '12px', color: '#52c41a' }}>✅ 已完成</span>
                <span style={{ fontWeight: 600, marginLeft: '4px', color: '#52c41a' }}>{currentModuleStat.completed}</span>
              </button>
              <button
                onClick={() => switchGroup('')}
                style={{
                  background: !activeGroup ? '#f0f0f0' : 'transparent',
                  border: !activeGroup ? '1px solid #999' : '1px solid transparent',
                  borderRadius: '4px', padding: '6px 12px', cursor: 'pointer',
                }}
              >
                <span style={{ fontSize: '12px' }}>全部</span>
                <span style={{ fontWeight: 600, marginLeft: '4px' }}>{currentModuleStat.total}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <div className="filter-bar">
          <div className="filter-item">
            <span className="filter-label">状态:</span>
            <select className="filter-select" value={filters.status} onChange={e => updateFilters({ status: e.target.value })}>
              {STATUS_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
            </select>
          </div>
          <div className="filter-item">
            <span className="filter-label">门店:</span>
            <input type="text" className="filter-input" placeholder="门店名称" value={filters.store_name} onChange={e => updateFilters({ store_name: e.target.value })} />
          </div>
          <div className="filter-item">
            <span className="filter-label">月份:</span>
            <input type="text" className="filter-input" placeholder="如 2026-06" value={filters.schedule_month} onChange={e => updateFilters({ schedule_month: e.target.value })} />
          </div>
          <button className="btn btn-sm" onClick={() => {
            setFilters({ status: '', urgency: '', store_name: '', schedule_month: '', page: 1, page_size: 20 });
            router.push(`/records?module=${activeModule}${activeGroup ? '&group=' + activeGroup : ''}`);
          }}>重置</button>
        </div>

        {selectedIds.size > 0 && (
          <div className="actions-bar">
            <span className="text-muted" style={{ marginRight: '8px' }}>已选 {selectedIds.size} 项</span>
            {currentUser?.role === 'registrar' && <button className="btn btn-sm btn-primary" onClick={() => handleBatchAction('submit')}>批量提交</button>}
            {(currentUser?.role === 'supervisor' || currentUser?.role === 'reviewer') && <button className="btn btn-sm btn-danger" onClick={() => handleBatchAction('return')}>批量退回</button>}
            {(currentUser?.role === 'reviewer' || currentUser?.role === 'headquarters_ops') && <button className="btn btn-sm btn-success" onClick={() => handleBatchAction('archive')}>批量归档</button>}
            {(currentUser?.role === 'operations_supervisor' || currentUser?.role === 'headquarters_ops') && <button className="btn btn-sm btn-warning" onClick={() => handleBatchAction('overdue_process')}>逾期批量推进</button>}
            <button className="btn btn-sm" onClick={() => setSelectedIds(new Set())}>取消选择</button>
          </div>
        )}

        {error && <div className="alert alert-error">{error}</div>}

        {loading ? (
          <p>加载中...</p>
        ) : activeGroup ? (
          <>
            {renderRecordTable(records, activeModule === 'register' ? 10 : 9)}
            <div className="pagination">
              <button className="page-btn" disabled={filters.page <= 1} onClick={() => updateFilters({ page: filters.page - 1 })}>上一页</button>
              {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                const p = i + 1;
                return <button key={p} className={`page-btn ${p === filters.page ? 'active' : ''}`} onClick={() => updateFilters({ page: p })}>{p}</button>;
              })}
              <button className="page-btn" disabled={filters.page >= totalPages} onClick={() => updateFilters({ page: filters.page + 1 })}>下一页</button>
              <span className="text-muted" style={{ marginLeft: '12px' }}>共 {total} 条</span>
            </div>
          </>
        ) : (
          (['missing', 'pending', 'completed'] as RecordGroup[]).map(group => {
            const items = groupedRecords[group];
            const gInfo = GROUP_LABELS[group];
            return (
              <div key={group} style={{ marginBottom: '20px' }}>
                <div style={{
                  display: 'flex', alignItems: 'center', gap: '8px',
                  padding: '10px 16px', background: '#fafafa',
                  borderBottom: items.length > 0 ? '2px solid ' + gInfo.color : '1px solid #f0f0f0',
                  cursor: 'pointer',
                }} onClick={() => switchGroup(group)}>
                  <span style={{ fontSize: '16px' }}>{gInfo.icon}</span>
                  <span style={{ fontWeight: 600, color: gInfo.color }}>{gInfo.label}</span>
                  <span style={{ fontSize: '13px', color: '#999' }}>({items.length} 条)</span>
                  <span style={{ marginLeft: 'auto', fontSize: '12px', color: '#999' }}>点击筛选 →</span>
                </div>
                {items.length > 0 ? renderRecordTable(items, activeModule === 'register' ? 10 : 9) : (
                  <div style={{ padding: '12px 16px', color: '#999', fontSize: '13px' }}>暂无{gInfo.label}记录</div>
                )}
              </div>
            );
          })
        )}
      </div>

      {showCreateModal && (
        <CreateRecordModal
          activeModule={activeModule}
          onClose={() => setShowCreateModal(false)}
          onSuccess={() => { setShowCreateModal(false); loadRecords(); loadModuleStats(); }}
        />
      )}

      {showBatchModal && (
        <div className="modal-overlay" onClick={() => !batchLoading && setShowBatchModal(null)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">批量{showBatchModal === 'submit' ? '提交' : showBatchModal === 'return' ? '退回' : showBatchModal === 'archive' ? '归档' : '处理'}</div>
              <button className="modal-close" onClick={() => !batchLoading && setShowBatchModal(null)}>×</button>
            </div>
            <div className="modal-body">
              <p>确定要对选中的 {selectedIds.size} 条记录执行批量操作吗？</p>
              <div className="form-item mt-md">
                <label className="form-label">意见备注</label>
                <textarea className="form-textarea" placeholder="请输入意见" value={batchOpinion} onChange={e => setBatchOpinion(e.target.value)} rows={3} />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn" onClick={() => setShowBatchModal(null)} disabled={batchLoading}>取消</button>
              <button className="btn btn-primary" onClick={executeBatchAction} disabled={batchLoading}>{batchLoading ? '处理中...' : '确认'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function CreateRecordModal({ activeModule, onClose, onSuccess }: { activeModule: BusinessModule; onClose: () => void; onSuccess: () => void }) {
  const [formData, setFormData] = useState({ store_name: '', schedule_month: '', shift_count: 0, shift_evidence: '', attendance_count: 0, attendance_evidence: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.store_name || !formData.schedule_month) { setError('请填写门店名称和排班月份'); return; }
    try { setLoading(true); setError(null); await api.createRecord(formData); onSuccess(); }
    catch (err: any) { setError(err.message || '创建失败'); }
    finally { setLoading(false); }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header"><div className="modal-title">新建排班记录</div><button className="modal-close" onClick={onClose}>×</button></div>
        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            {error && <div className="alert alert-error">{error}</div>}
            <div className="form-item"><label className="form-label">门店名称 *</label><input type="text" className="form-input" value={formData.store_name} onChange={e => setFormData({ ...formData, store_name: e.target.value })} placeholder="请输入门店名称" /></div>
            <div className="form-item"><label className="form-label">排班月份 *</label><input type="text" className="form-input" value={formData.schedule_month} onChange={e => setFormData({ ...formData, schedule_month: e.target.value })} placeholder="如 2026-06" /></div>
            {activeModule !== 'attendance' && (<>
              <div className="form-item"><label className="form-label">班次数量</label><input type="number" className="form-input" value={formData.shift_count} onChange={e => setFormData({ ...formData, shift_count: parseInt(e.target.value) || 0 })} min="0" /></div>
              <div className="form-item"><label className="form-label">班次排班证据</label><input type="text" className="form-input" value={formData.shift_evidence} onChange={e => setFormData({ ...formData, shift_evidence: e.target.value })} placeholder="排班表文件名等" /></div>
            </>)}
            {activeModule !== 'shift' && (<>
              <div className="form-item"><label className="form-label">考勤数量</label><input type="number" className="form-input" value={formData.attendance_count} onChange={e => setFormData({ ...formData, attendance_count: parseInt(e.target.value) || 0 })} min="0" /></div>
              <div className="form-item"><label className="form-label">考勤确认证据</label><input type="text" className="form-input" value={formData.attendance_evidence} onChange={e => setFormData({ ...formData, attendance_evidence: e.target.value })} placeholder="考勤确认单文件名等" /></div>
            </>)}
          </div>
          <div className="modal-footer">
            <button type="button" className="btn" onClick={onClose} disabled={loading}>取消</button>
            <button type="submit" className="btn btn-primary" disabled={loading}>{loading ? '创建中...' : '创建'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
