import React, { useState, useEffect, forwardRef, useImperativeHandle } from 'react';
import { apiRequest } from '../utils/api';
import type { ActivityForm, User, FormDetail } from '../types';
import { STATUS_LABELS, STATUS_COLORS, ERROR_TYPE_LABELS } from '../types';
import FormDetailView from './FormDetailView';
import BatchImportModal from './BatchImportModal';
import CreateFormModal from './CreateFormModal';

interface Props {
  user: User;
}

export interface ActivityFormsPanelRef {
  refresh: () => void;
}

const ActivityFormsPanel = forwardRef<ActivityFormsPanelRef, Props>(({ user }, ref) => {
  const [forms, setForms] = useState<ActivityForm[]>([]);
  const [selectedForm, setSelectedForm] = useState<FormDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showDetail, setShowDetail] = useState(false);

  const canCreate = user.role === 'registrar';
  const canBatchImport = user.role === 'registrar';

  useImperativeHandle(ref, () => ({
    refresh: () => {
      loadForms();
    },
  }));

  useEffect(() => {
    loadForms();
  }, [statusFilter, sourceFilter]);

  const loadForms = async () => {
    setLoading(true);
    try {
      let url = '/activity-forms';
      const params = new URLSearchParams();
      if (statusFilter) params.append('status', statusFilter);
      if (sourceFilter) params.append('source', sourceFilter);
      if (params.toString()) url += `?${params.toString()}`;

      const data = await apiRequest<ActivityForm[]>(url);
      setForms(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const loadFormDetail = async (formId: number) => {
    try {
      const data = await apiRequest<FormDetail>(`/activity-forms/${formId}`);
      setSelectedForm(data);
      setShowDetail(true);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleBatchComplete = () => {
    loadForms();
    setShowBatchModal(false);
  };

  const handleCreateSuccess = (form: ActivityForm) => {
    loadForms();
    setShowCreateModal(false);
    setTimeout(() => {
      loadFormDetail(form.id);
    }, 100);
  };

  const getStats = () => {
    const total = forms.length;
    const pending = forms.filter(f => f.form_status === 'pending_review').length;
    const reviewing = forms.filter(f => f.form_status === 'reviewing').length;
    const correction = forms.filter(f => f.form_status === 'correction_needed').length;
    const archived = forms.filter(f => f.form_status === 'archived').length;
    return { total, pending, reviewing, correction, archived };
  };

  const stats = getStats();

  if (showDetail && selectedForm) {
    return (
      <FormDetailView
        form={selectedForm}
        user={user}
        onBack={() => {
          setShowDetail(false);
          setSelectedForm(null);
          loadForms();
        }}
        onRefresh={() => loadFormDetail(selectedForm.id)}
      />
    );
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <h2 style={{ fontSize: '20px', fontWeight: 600 }}>读者活动单登记</h2>
        <div style={{ display: 'flex', gap: '10px' }}>
          {canBatchImport && (
            <button className="btn btn-secondary" onClick={() => setShowBatchModal(true)}>
              📥 批量导入
            </button>
          )}
          {canCreate && (
            <button className="btn btn-primary" onClick={() => setShowCreateModal(true)}>
              + 新建活动单
            </button>
          )}
        </div>
      </div>

      {error && <div className="error-message">{error}</div>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '16px', marginBottom: '20px' }}>
        <div className="card" style={{ textAlign: 'center', padding: '16px' }}>
          <div style={{ fontSize: '28px', fontWeight: 700, color: '#3b82f6' }}>{stats.total}</div>
          <div style={{ fontSize: '13px', color: '#6b7280', marginTop: '4px' }}>全部</div>
        </div>
        <div className="card" style={{ textAlign: 'center', padding: '16px' }}>
          <div style={{ fontSize: '28px', fontWeight: 700, color: '#f59e0b' }}>{stats.pending}</div>
          <div style={{ fontSize: '13px', color: '#6b7280', marginTop: '4px' }}>待审核</div>
        </div>
        <div className="card" style={{ textAlign: 'center', padding: '16px' }}>
          <div style={{ fontSize: '28px', fontWeight: 700, color: '#3b82f6' }}>{stats.reviewing}</div>
          <div style={{ fontSize: '13px', color: '#6b7280', marginTop: '4px' }}>复核中</div>
        </div>
        <div className="card" style={{ textAlign: 'center', padding: '16px' }}>
          <div style={{ fontSize: '28px', fontWeight: 700, color: '#ef4444' }}>{stats.correction}</div>
          <div style={{ fontSize: '13px', color: '#6b7280', marginTop: '4px' }}>待补正</div>
        </div>
        <div className="card" style={{ textAlign: 'center', padding: '16px' }}>
          <div style={{ fontSize: '28px', fontWeight: 700, color: '#10b981' }}>{stats.archived}</div>
          <div style={{ fontSize: '13px', color: '#6b7280', marginTop: '4px' }}>已归档</div>
        </div>
      </div>

      <div className="card">
        <div style={{ display: 'flex', gap: '16px', marginBottom: '16px', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <label style={{ fontSize: '13px', color: '#6b7280' }}>状态：</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              style={{ padding: '6px 10px', border: '1px solid #d1d5db', borderRadius: '6px', fontSize: '13px' }}
            >
              <option value="">全部状态</option>
              {Object.entries(STATUS_LABELS).map(([key, label]) => (
                <option key={key} value={key}>{label}</option>
              ))}
            </select>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <label style={{ fontSize: '13px', color: '#6b7280' }}>来源：</label>
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              style={{ padding: '6px 10px', border: '1px solid #d1d5db', borderRadius: '6px', fontSize: '13px' }}
            >
              <option value="">全部来源</option>
              <option value="online">线上登记</option>
              <option value="import">批量导入</option>
              <option value="offline">线下登记</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="loading">加载中...</div>
        ) : forms.length === 0 ? (
          <div className="empty-state">暂无读者活动单</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>活动单编号</th>
                <th>读者姓名</th>
                <th>读者证号</th>
                <th>活动名称</th>
                <th>来源</th>
                <th>状态</th>
                <th>办理时限</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {forms.map((form) => (
                <tr key={form.id}>
                  <td style={{ fontFamily: 'monospace', fontSize: '12px' }}>{form.form_no}</td>
                  <td>{form.reader_name}</td>
                  <td style={{ fontSize: '12px' }}>{form.reader_card_no}</td>
                  <td style={{ fontSize: '13px' }}>{form.activity_title || '-'}</td>
                  <td>
                    <span className={form.source === 'import' ? 'tag tag-warning' : 'tag'}>
                      {form.source === 'import' ? '批量导入' : form.source === 'offline' ? '线下登记' : '线上登记'}
                    </span>
                  </td>
                  <td>
                    <span
                      className="status-badge"
                      style={{ backgroundColor: STATUS_COLORS[form.form_status] || '#6b7280' }}
                    >
                      {STATUS_LABELS[form.form_status] || form.form_status}
                    </span>
                    {form.has_discrepancy && (
                      <span className="tag tag-danger" style={{ marginLeft: '4px' }}>有差异</span>
                    )}
                  </td>
                  <td style={{ fontSize: '12px', color: '#6b7280' }}>
                    {form.deadline ? new Date(form.deadline).toLocaleDateString('zh-CN') : '-'}
                  </td>
                  <td>
                    <button
                      className="btn btn-sm btn-secondary"
                      onClick={() => loadFormDetail(form.id)}
                    >
                      查看详情
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {showBatchModal && (
        <BatchImportModal
          onClose={() => setShowBatchModal(false)}
          onComplete={handleBatchComplete}
        />
      )}

      {showCreateModal && (
        <CreateFormModal
          isOpen={showCreateModal}
          onClose={() => setShowCreateModal(false)}
          onSuccess={handleCreateSuccess}
        />
      )}
    </div>
  );
});

ActivityFormsPanel.displayName = 'ActivityFormsPanel';

export default ActivityFormsPanel;
