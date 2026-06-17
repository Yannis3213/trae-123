import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { visaApi } from '../../src/api';
import { statusLabels, type VisaApplication, type VisaStage, type VisaStatus } from '../../src/types';
import { useAuthStore } from '../../src/store/auth';

interface StageColumnProps {
  stage: VisaStage;
  title: string;
  tagClass: string;
  visas: VisaApplication[];
  selectedId: string | null;
  onSelect: (visa: VisaApplication) => void;
  isLoading: boolean;
  selectable?: boolean;
  selectedCheckIds?: Set<string>;
  onToggleCheck?: (id: string) => void;
  onToggleSelectAll?: () => void;
}

function StageColumn({
  stage, title, tagClass, visas, selectedId, onSelect, isLoading,
  selectable, selectedCheckIds, onToggleCheck, onToggleSelectAll,
}: StageColumnProps) {
  const navigate = useNavigate();

  const getStatusTag = (status: VisaStatus) => {
    const statusMap: Record<VisaStatus, string> = {
      pending_verification: 'tag-pending',
      verification_failed: 'tag-failed',
      verification_completed: 'tag-completed',
    };
    return (
      <span className={`tag ${statusMap[status]}`}>
        {statusLabels[status]}
      </span>
    );
  };

  const allChecked = visas.length > 0 && visas.every(v => selectedCheckIds?.has(v.id));

  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div className="card-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1 }}>
          {selectable && (
            <input
              type="checkbox"
              checked={allChecked}
              onChange={onToggleSelectAll}
              style={{ cursor: 'pointer' }}
            />
          )}
          <span className={`tag ${tagClass}`}>{title}</span>
          <span className="badge badge-primary">{visas.length}</span>
        </div>
      </div>
      <div style={{ flex: 1, overflow: 'auto', padding: '8px' }}>
        {isLoading ? (
          <div className="empty">加载中...</div>
        ) : visas.length === 0 ? (
          <div className="empty">暂无数据</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {visas.map((visa) => (
              <div
                key={visa.id}
                style={{
                  padding: '12px',
                  border: selectedId === visa.id ? '2px solid #1890ff' : '1px solid #f0f0f0',
                  borderRadius: '6px',
                  background: selectedId === visa.id ? '#e6f7ff' : 'white',
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                }}
              >
                {selectable && (
                  <div style={{ marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <input
                      type="checkbox"
                      checked={selectedCheckIds?.has(visa.id) || false}
                      onChange={(e) => {
                        e.stopPropagation();
                        onToggleCheck?.(visa.id);
                      }}
                      style={{ cursor: 'pointer' }}
                    />
                    <span style={{ fontSize: '12px', color: '#666' }}>选择核验</span>
                  </div>
                )}
                <div
                  onClick={() => {
                    onSelect(visa);
                    navigate({ to: `/visa/$id`, params: { id: visa.id } });
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <span style={{ fontWeight: 500, fontSize: '13px' }}>{visa.visa_no}</span>
                    {getStatusTag(visa.status)}
                  </div>
                  <div style={{ fontSize: '12px', color: '#666', marginBottom: '4px' }}>
                    {visa.project_name}
                  </div>
                  <div style={{ fontSize: '12px', color: '#999', marginBottom: '6px' }}>
                    {visa.visa_type}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ color: '#fa8c16', fontWeight: 500, fontSize: '13px' }}>
                      ¥{visa.amount?.toLocaleString() || '-'}
                    </span>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                      <span style={{ fontSize: '11px', color: '#bbb' }}>
                        证据 {visa.evidence_count || 0}
                      </span>
                      {(visa.correction_count || 0) > 0 && (
                        <span className="badge badge-warning" title="补正次数">
                          🔧 {visa.correction_count}
                        </span>
                      )}
                    </div>
                  </div>
                  {visa.fail_reason && (
                    <div style={{
                      marginTop: '8px',
                      padding: '6px 8px',
                      background: '#fff1f0',
                      borderRadius: '4px',
                      fontSize: '12px',
                      color: '#ff4d4f',
                      borderLeft: '3px solid #ff4d4f',
                    }}>
                      ⚠️ {visa.fail_reason}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function WorkbenchPage() {
  const { role } = useAuthStore();
  const queryClient = useQueryClient();
  const [selectedVisa, setSelectedVisa] = useState<VisaApplication | null>(null);
  const [filters, setFilters] = useState({
    keyword: '',
    project_name: '',
    visa_type: '',
  });
  const [selectedCheckIds, setSelectedCheckIds] = useState<Set<string>>(new Set());
  const [batchResult, setBatchResult] = useState<{
    show: boolean;
    audit_no?: string;
    total: number;
    success_count: number;
    fail_count: number;
    items?: { visa_no: string; fail_reason?: string; success: boolean }[];
  }>({ show: false, total: 0, success_count: 0, fail_count: 0 });
  const [batchVerifyRemark, setBatchVerifyRemark] = useState('');

  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ['visa-stats'],
    queryFn: () => visaApi.getStats(),
  });

  const { data: engVisas, isLoading: engLoading } = useQuery({
    queryKey: ['visas-engineering', filters],
    queryFn: () => visaApi.list({
      stage: 'engineering_visa',
      keyword: filters.keyword || undefined,
      project_name: filters.project_name || undefined,
      visa_type: filters.visa_type || undefined,
      page_size: 50,
    }),
  });

  const { data: siteVisas, isLoading: siteLoading } = useQuery({
    queryKey: ['visas-site', filters],
    queryFn: () => visaApi.list({
      stage: 'site_verification',
      keyword: filters.keyword || undefined,
      project_name: filters.project_name || undefined,
      visa_type: filters.visa_type || undefined,
      page_size: 50,
    }),
  });

  const { data: costVisas, isLoading: costLoading } = useQuery({
    queryKey: ['visas-cost', filters],
    queryFn: () => visaApi.list({
      stage: 'cost_review',
      keyword: filters.keyword || undefined,
      project_name: filters.project_name || undefined,
      visa_type: filters.visa_type || undefined,
      page_size: 50,
    }),
  });

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ['visas-engineering'] });
    queryClient.invalidateQueries({ queryKey: ['visas-site'] });
    queryClient.invalidateQueries({ queryKey: ['visas-cost'] });
    queryClient.invalidateQueries({ queryKey: ['visa-stats'] });
  };

  const siteVisaList = siteVisas?.items || [];

  const handleToggleCheck = (id: string) => {
    setSelectedCheckIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleToggleSelectAll = () => {
    if (selectedCheckIds.size === siteVisaList.length) {
      setSelectedCheckIds(new Set());
    } else {
      setSelectedCheckIds(new Set(siteVisaList.map(v => v.id)));
    }
  };

  const batchSiteVerifyMutation = useMutation({
    mutationFn: () => visaApi.batchSiteVerify(
      Array.from(selectedCheckIds),
      'pass',
      batchVerifyRemark || undefined,
    ),
    onSuccess: (data) => {
      setSelectedCheckIds(new Set());
      setBatchVerifyRemark('');
      refreshAll();
      setBatchResult({
        show: true,
        audit_no: data.audit_no,
        total: data.total,
        success_count: data.success_count,
        fail_count: data.fail_count,
        items: data.items,
      });
    },
  });

  const visaTypes = ['工程量签证', '工期签证', '设计变更签证', '材料价差签证', '其他'];
  const canBatchVerify = role === 'construction_manager' && selectedCheckIds.size > 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', minHeight: 'calc(100vh - 180px)' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px' }}>
        <div className="stat-card">
          <div className="stat-card-title">签证单总数</div>
          <div className="stat-card-value primary">{stats?.total || 0}</div>
        </div>
        <div className="stat-card">
          <div className="stat-card-title">待核验</div>
          <div className="stat-card-value warning">{stats?.pending_verification || 0}</div>
        </div>
        <div className="stat-card">
          <div className="stat-card-title">核验失败</div>
          <div className="stat-card-value danger">{stats?.verification_failed || 0}</div>
        </div>
        <div className="stat-card">
          <div className="stat-card-title">核验完成</div>
          <div className="stat-card-value success">{stats?.verification_completed || 0}</div>
        </div>
      </div>

      <div className="card" style={{ padding: '12px 16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '13px', color: '#666' }}>筛选：</span>
          <input
            type="text"
            placeholder="搜索签证单号/描述..."
            className="form-input"
            style={{ width: '220px' }}
            value={filters.keyword}
            onChange={(e) => setFilters({ ...filters, keyword: e.target.value })}
          />
          <select
            className="form-select"
            style={{ width: '180px' }}
            value={filters.visa_type}
            onChange={(e) => setFilters({ ...filters, visa_type: e.target.value })}
          >
            <option value="">全部类型</option>
            {visaTypes.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          <input
            type="text"
            placeholder="项目名称..."
            className="form-input"
            style={{ width: '200px' }}
            value={filters.project_name}
            onChange={(e) => setFilters({ ...filters, project_name: e.target.value })}
          />
          <button className="btn btn-default btn-sm" onClick={refreshAll}>
            🔄 刷新
          </button>
          <div style={{ flex: 1 }} />
          {role === 'construction_manager' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <input
                type="text"
                placeholder="批量核验备注（可选）"
                className="form-input"
                style={{ width: '220px' }}
                value={batchVerifyRemark}
                onChange={(e) => setBatchVerifyRemark(e.target.value)}
              />
              <button
                className={`btn btn-success ${canBatchVerify ? '' : 'btn-disabled'}`}
                onClick={() => batchSiteVerifyMutation.mutate()}
                disabled={!canBatchVerify || batchSiteVerifyMutation.isPending}
              >
                {batchSiteVerifyMutation.isPending
                  ? '处理中...'
                  : `✅ 批量核验 (${selectedCheckIds.size})`}
              </button>
            </div>
          )}
        </div>
      </div>

      {batchResult.show && (
        <div className="card" style={{
          padding: '16px',
          borderLeft: '4px solid #52c41a',
          background: '#f6ffed',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', gap: '24px', alignItems: 'center' }}>
              <span style={{ fontWeight: 600, fontSize: '14px' }}>
                🎉 批量核验完成
              </span>
              {batchResult.audit_no && (
                <span style={{ fontSize: '12px', color: '#666' }}>
                  审计编号: <span style={{ fontWeight: 500 }}>{batchResult.audit_no}</span>
                </span>
              )}
              <span className="badge badge-success">成功 {batchResult.success_count}</span>
              <span className="badge badge-danger">失败 {batchResult.fail_count}</span>
              <span className="badge badge-primary">总计 {batchResult.total}</span>
            </div>
            <button
              className="btn btn-default btn-sm"
              onClick={() => setBatchResult({ show: false, total: 0, success_count: 0, fail_count: 0 })}
            >
              关闭
            </button>
          </div>
          {batchResult.items && batchResult.items.some(i => !i.success) && (
            <div style={{ marginTop: '12px', paddingTop: '12px', borderTop: '1px solid #e8e8e8' }}>
              <div style={{ fontSize: '13px', fontWeight: 500, marginBottom: '8px', color: '#cf1322' }}>
                ⚠️ 失败明细：
              </div>
              <div style={{ maxHeight: '120px', overflow: 'auto' }}>
                {batchResult.items.filter(i => !i.success).map((item, idx) => (
                  <div key={idx} style={{
                    padding: '6px 10px',
                    background: '#fff1f0',
                    borderRadius: '4px',
                    fontSize: '12px',
                    marginBottom: '4px',
                  }}>
                    <span style={{ fontWeight: 500 }}>{item.visa_no}</span>
                    <span style={{ margin: '0 8px', color: '#999' }}>|</span>
                    <span style={{ color: '#cf1322' }}>{item.fail_reason}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <div style={{
        flex: 1,
        display: 'grid',
        gridTemplateColumns: '1fr 1fr 1fr',
        gap: '16px',
        minHeight: 0,
      }}>
        <StageColumn
          stage="engineering_visa"
          title="工程签证"
          tagClass="tag-eng"
          visas={engVisas?.items || []}
          selectedId={selectedVisa?.id || null}
          onSelect={setSelectedVisa}
          isLoading={engLoading}
        />
        <StageColumn
          stage="site_verification"
          title="现场确认"
          tagClass="tag-site"
          visas={siteVisaList}
          selectedId={selectedVisa?.id || null}
          onSelect={setSelectedVisa}
          isLoading={siteLoading}
          selectable={role === 'construction_manager'}
          selectedCheckIds={selectedCheckIds}
          onToggleCheck={handleToggleCheck}
          onToggleSelectAll={handleToggleSelectAll}
        />
        <StageColumn
          stage="cost_review"
          title="造价复核"
          tagClass="tag-cost"
          visas={costVisas?.items || []}
          selectedId={selectedVisa?.id || null}
          onSelect={setSelectedVisa}
          isLoading={costLoading}
        />
      </div>
    </div>
  );
}

export const Route = createFileRoute('/')({
  component: WorkbenchPage,
});
