import React from 'react';
import { useApp } from '../AppContext';
import { decorationApi, type DecorationOrder } from '../api';

interface WorkStagesProps {
  orders: DecorationOrder[];
  loading: boolean;
  onOpenDetail: (order: DecorationOrder) => void;
  onRefresh: () => void;
  showToast: (type: 'success' | 'error' | 'info', message: string) => void;
}

const STAGE_CONFIG = [
  {
    stage: 'registration' as const,
    title: '📝 装修施工单登记',
    subtitle: '企业客服负责：创建、补正材料',
    className: 'stage-registration',
    allowedRoles: ['customer_service'],
  },
  {
    stage: 'verification' as const,
    title: '🔍 过程核验',
    subtitle: '工程主管负责：核验、接单、提交复核，可查看上一环节材料',
    className: 'stage-verification',
    allowedRoles: ['engineering_supervisor'],
  },
  {
    stage: 'review' as const,
    title: '✅ 复核归档',
    subtitle: '园区经理负责：最终复核、归档',
    className: 'stage-review',
    allowedRoles: ['park_manager'],
  },
];

function getStatusBadge(status: string, statusName: string) {
  const map: Record<string, string> = {
    pending_accept: 'badge-pending',
    accepted: 'badge-accepted',
    passed: 'badge-passed',
    archived: 'badge-archived',
    supplement_needed: 'badge-supplement',
    under_review: 'badge-accepted',
    inspecting: 'badge-accepted',
    rejected: 'badge-failed',
  };
  return <span className={`badge ${map[status] || 'badge-pending'}`}>{statusName}</span>;
}

function OrderCard({
  order,
  onOpenDetail,
  canOperate,
  onRefresh,
  showToast,
  stage,
}: {
  order: DecorationOrder;
  onOpenDetail: () => void;
  canOperate: boolean;
  onRefresh: () => void;
  showToast: WorkStagesProps['showToast'];
  stage: string;
}) {
  const { currentUser } = useApp();
  const [loadingAction, setLoadingAction] = React.useState<string | null>(null);

  const handleAction = async (action: 'accept' | 'submit' | 'pass') => {
    if (!currentUser) return;
    setLoadingAction(action);
    try {
      let res;
      if (action === 'accept') {
        res = await decorationApi.acceptOrder(order.id);
      } else if (action === 'submit') {
        res = await decorationApi.submitReview(order.id);
      } else {
        res = await decorationApi.finalPass(order.id);
      }
      if (res.code === 200) {
        showToast('success', res.message || '操作成功');
        onRefresh();
      }
    } catch (err: any) {
      showToast('error', err.response?.data?.message || '操作失败');
    } finally {
      setLoadingAction(null);
    }
  };

  const showAcceptBtn = stage === 'verification' && canOperate && order.status === 'pending_accept';
  const showSubmitBtn = stage === 'verification' && canOperate && ['accepted', 'under_review', 'inspecting', 'supplement_needed'].includes(order.status);
  const showPassBtn = stage === 'review' && canOperate && order.status === 'passed';

  return (
    <div
      style={{
        padding: 12,
        border: '1px solid var(--border)',
        borderRadius: 8,
        marginBottom: 10,
        background: 'white',
        cursor: 'pointer',
        transition: 'all 0.2s',
      }}
      onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'var(--primary)'; e.currentTarget.style.boxShadow = '0 2px 8px rgba(37,99,235,0.1)'; }}
      onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border)'; e.currentTarget.style.boxShadow = 'none'; }}
      onClick={onOpenDetail}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
        <div style={{ fontWeight: 600, color: 'var(--primary)', fontSize: 13 }}>{order.order_no}</div>
        {getStatusBadge(order.status, order.status_name)}
      </div>
      <div style={{ fontSize: 13, fontWeight: 500, marginBottom: 6 }}>{order.enterprise_name}</div>
      <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>
        📍 {order.park_name} {order.building_no || ''} {order.floor_no || ''} {order.room_no || ''}
      </div>
      <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>
        🏗 {order.construction_type} {order.decoration_area ? `· ${order.decoration_area}㎡` : ''}
      </div>
      {order.applicant_name && (
        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8 }}>
          👤 {order.applicant_name} {order.applicant_phone || ''}
        </div>
      )}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <button
          className="btn btn-sm"
          onClick={(e) => { e.stopPropagation(); onOpenDetail(); }}
        >
          查看详情
        </button>
        {showAcceptBtn && (
          <button
            className="btn btn-sm btn-primary"
            onClick={(e) => { e.stopPropagation(); handleAction('accept'); }}
            disabled={loadingAction === 'accept'}
          >
            {loadingAction === 'accept' ? '处理中...' : '接单核验'}
          </button>
        )}
        {showSubmitBtn && (
          <button
            className="btn btn-sm btn-success"
            onClick={(e) => { e.stopPropagation(); handleAction('submit'); }}
            disabled={loadingAction === 'submit'}
          >
            {loadingAction === 'submit' ? '提交中...' : '提交复核'}
          </button>
        )}
        {showPassBtn && (
          <button
            className="btn btn-sm btn-success"
            onClick={(e) => { e.stopPropagation(); handleAction('pass'); }}
            disabled={loadingAction === 'pass'}
          >
            {loadingAction === 'pass' ? '归档中...' : '复核归档'}
          </button>
        )}
      </div>
    </div>
  );
}

export default function WorkStages({ orders, loading, onOpenDetail, onRefresh, showToast }: WorkStagesProps) {
  const { currentUser } = useApp();

  return (
    <div className="stages-container">
      {STAGE_CONFIG.map(cfg => {
        const stageOrders = orders.filter(o => o.current_stage === cfg.stage);
        const canOperate = currentUser ? cfg.allowedRoles.includes(currentUser.role) : false;

        return (
          <div key={cfg.stage} className={`stage-card ${cfg.className}`}>
            <div className="stage-header">
              <div style={{ flex: 1 }}>
                <div>{cfg.title} <span className="badge" style={{ marginLeft: 8, background: 'rgba(255,255,255,0.7)' }}>{stageOrders.length} 单</span></div>
                <div style={{ fontSize: 11, fontWeight: 400, marginTop: 2, opacity: 0.85 }}>{cfg.subtitle}</div>
              </div>
              {!canOperate && currentUser && (
                <span style={{ fontSize: 11, opacity: 0.7 }}>🔒 非当前岗位</span>
              )}
            </div>
            <div style={{ padding: 12, maxHeight: 'calc(100vh - 380px)', overflowY: 'auto' }}>
              {loading ? (
                <div className="empty-state">
                  <div className="empty-state-icon">⏳</div>
                  <div>加载中...</div>
                </div>
              ) : stageOrders.length === 0 ? (
                <div className="empty-state">
                  <div className="empty-state-icon">📭</div>
                  <div>当前环节暂无装修施工单</div>
                </div>
              ) : (
                stageOrders.map(order => (
                  <OrderCard
                    key={order.id}
                    order={order}
                    onOpenDetail={() => onOpenDetail(order)}
                    canOperate={canOperate}
                    onRefresh={onRefresh}
                    showToast={showToast}
                    stage={cfg.stage}
                  />
                ))
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
