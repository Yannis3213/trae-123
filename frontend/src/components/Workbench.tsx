import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { visaApi } from '../api';
import { statusLabels, stageLabels, type VisaApplication, type VisaStage, type VisaStatus } from '../types';
import { useAuthStore } from '../store/auth';
import VisaDetail from './VisaDetail';

interface StageColumnProps {
  stage: VisaStage;
  title: string;
  tagClass: string;
  visas: VisaApplication[];
  selectedId: string | null;
  onSelect: (visa: VisaApplication) => void;
  onRefresh?: () => void;
  isLoading: boolean;
}

function StageColumn({ stage, title, tagClass, visas, selectedId, onSelect, isLoading }: StageColumnProps) {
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

  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div className="card-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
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
                onClick={() => onSelect(visa)}
                style={{
                  padding: '12px',
                  border: selectedId === visa.id ? '2px solid #1890ff' : '1px solid #f0f0f0',
                  borderRadius: '6px',
                  background: selectedId === visa.id ? '#e6f7ff' : 'white',
                  cursor: 'pointer',
                  transition: 'all 0.2s',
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
                  <span style={{ fontSize: '11px', color: '#bbb' }}>
                    证据 {visa.evidence_count || 0}
                  </span>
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
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Workbench() {
  const { role } = useAuthStore();
  const queryClient = useQueryClient();
  const [selectedVisa, setSelectedVisa] = useState<VisaApplication | null>(null);
  const [filters, setFilters] = useState({
    keyword: '',
    project_name: '',
    visa_type: '',
  });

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

  const handleSelectVisa = (visa: VisaApplication) => {
    setSelectedVisa(visa);
  };

  const handleCloseDetail = () => {
    setSelectedVisa(null);
    refreshAll();
  };

  const visaTypes = ['工程量签证', '工期签证', '设计变更签证', '材料价差签证', '其他'];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', height: 'calc(100vh - 180px)' }}>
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
        </div>
      </div>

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
          onSelect={handleSelectVisa}
          isLoading={engLoading}
        />
        <StageColumn
          stage="site_verification"
          title="现场确认"
          tagClass="tag-site"
          visas={siteVisas?.items || []}
          selectedId={selectedVisa?.id || null}
          onSelect={handleSelectVisa}
          isLoading={siteLoading}
        />
        <StageColumn
          stage="cost_review"
          title="造价复核"
          tagClass="tag-cost"
          visas={costVisas?.items || []}
          selectedId={selectedVisa?.id || null}
          onSelect={handleSelectVisa}
          isLoading={costLoading}
        />
      </div>

      {selectedVisa && (
        <VisaDetail
          visa={selectedVisa}
          onClose={handleCloseDetail}
          onUpdate={() => refreshAll()}
        />
      )}
    </div>
  );
}

export default Workbench;
