import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { importApi, batchAuditApi } from '../../src/api';
import { roleLabels } from '../../src/types';
import { useAuthStore } from '../../src/store/auth';

type HistoryTab = 'import' | 'audit';

function ImportHistoryPage() {
  const { role } = useAuthStore();
  const [activeTab, setActiveTab] = useState<HistoryTab>('import');
  const [selectedBatchId, setSelectedBatchId] = useState<string | null>(null);
  const [selectedAuditId, setSelectedAuditId] = useState<string | null>(null);

  const { data: batches, isLoading: batchesLoading } = useQuery({
    queryKey: ['import-batches'],
    queryFn: () => importApi.listBatches(),
  });

  const { data: failures, isLoading: failuresLoading } = useQuery({
    queryKey: ['import-failures', selectedBatchId],
    queryFn: () => importApi.getFailures(selectedBatchId!),
    enabled: !!selectedBatchId && activeTab === 'import',
  });

  const { data: audits, isLoading: auditsLoading } = useQuery({
    queryKey: ['batch-audits'],
    queryFn: () => batchAuditApi.list(),
  });

  const { data: auditItems, isLoading: auditItemsLoading } = useQuery({
    queryKey: ['audit-items', selectedAuditId],
    queryFn: () => batchAuditApi.getItems(selectedAuditId!),
    enabled: !!selectedAuditId && activeTab === 'audit',
  });

  const statusColors: Record<string, string> = {
    processing: 'tag-pending',
    completed: 'tag-success',
    failed: 'tag-failed',
  };

  const auditActionLabels: Record<string, string> = {
    batch_site_verify: '批量现场核验',
    batch_cost_review: '批量造价复核',
  };

  const roleLabel = (r: string) => roleLabels[r as keyof typeof roleLabels] || r;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', minHeight: 'calc(100vh - 180px)' }}>
      <div className="card" style={{ padding: 0 }}>
        <div className="tabs" style={{ margin: 0, padding: '0 24px', borderBottom: '1px solid #f0f0f0' }}>
          <div
            className={`tab-item ${activeTab === 'import' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('import');
              setSelectedAuditId(null);
            }}
          >
            📋 导入批次记录 ({batches?.length || 0})
          </div>
          <div
            className={`tab-item ${activeTab === 'audit' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('audit');
              setSelectedBatchId(null);
            }}
          >
            📊 批量审计记录 ({audits?.length || 0})
          </div>
        </div>

        <div style={{ padding: '0' }}>
          {activeTab === 'import' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0', minHeight: '500px' }}>
              <div style={{ borderRight: '1px solid #f0f0f0' }}>
                <div style={{
                  padding: '12px 20px',
                  background: '#fafafa',
                  borderBottom: '1px solid #f0f0f0',
                  fontWeight: 500,
                  fontSize: '14px',
                }}>
                  批次列表
                </div>
                <div style={{ overflow: 'auto', maxHeight: 'calc(100vh - 320px)' }}>
                  {batchesLoading ? (
                    <div className="empty">加载中...</div>
                  ) : batches?.length === 0 ? (
                    <div className="empty">暂无导入批次</div>
                  ) : (
                    batches?.map((batch) => (
                      <div
                        key={batch.id}
                        onClick={() => setSelectedBatchId(batch.id)}
                        style={{
                          padding: '16px 20px',
                          borderBottom: '1px solid #f0f0f0',
                          cursor: 'pointer',
                          background: selectedBatchId === batch.id ? '#e6f7ff' : 'white',
                          borderLeft: selectedBatchId === batch.id ? '3px solid #1890ff' : '3px solid transparent',
                          transition: 'all 0.15s',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                          <span style={{ fontWeight: 600, fontSize: '14px' }}>{batch.batch_no}</span>
                          <span className={`tag ${statusColors[batch.status] || 'tag-pending'}`}>
                            {batch.status}
                          </span>
                        </div>
                        <div style={{ display: 'flex', gap: '12px', marginBottom: '6px' }}>
                          <span className="badge badge-primary">总数 {batch.total_count}</span>
                          <span className="badge badge-success">成功 {batch.success_count}</span>
                          <span className="badge badge-danger">失败 {batch.fail_count}</span>
                        </div>
                        <div className="text-sm text-muted">
                          导入时间: {batch.imported_at}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div>
                <div style={{
                  padding: '12px 20px',
                  background: '#fafafa',
                  borderBottom: '1px solid #f0f0f0',
                  fontWeight: 500,
                  fontSize: '14px',
                }}>
                  失败明细 {failures?.length ? `(${failures.length} 条)` : ''}
                </div>
                <div style={{ padding: '16px 20px', overflow: 'auto', maxHeight: 'calc(100vh - 320px)' }}>
                  {!selectedBatchId ? (
                    <div className="empty">← 请选择左侧导入批次查看失败明细</div>
                  ) : failuresLoading ? (
                    <div className="empty">加载中...</div>
                  ) : failures?.length === 0 ? (
                    <div style={{
                      padding: '40px',
                      textAlign: 'center',
                      background: '#f6ffed',
                      borderRadius: '8px',
                      border: '1px solid #b7eb8f',
                    }}>
                      <div style={{ fontSize: '36px', marginBottom: '12px' }}>🎉</div>
                      <div style={{ color: '#389e0d', fontWeight: 500 }}>
                        该批次全部导入成功！
                      </div>
                      <div className="text-sm text-muted" style={{ marginTop: '6px' }}>
                        无失败记录
                      </div>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {failures?.map((f, idx) => (
                        <div key={f.id} style={{
                          padding: '14px 16px',
                          background: '#fff1f0',
                          borderRadius: '6px',
                          border: '1px solid #ffa39e',
                          borderLeft: '4px solid #ff4d4f',
                        }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                            <span style={{ fontWeight: 500 }}>
                              ❌ 第 {f.row_index} 行 · 索引 #{idx + 1}
                            </span>
                            <span className="text-sm text-muted">{f.created_at}</span>
                          </div>
                          <div style={{ color: '#cf1322', fontSize: '13px', marginBottom: '6px' }}>
                            失败原因: {f.fail_reason}
                          </div>
                          {f.raw_data && (
                            <details style={{ fontSize: '12px', color: '#666' }}>
                              <summary style={{ cursor: 'pointer', color: '#999' }}>
                                查看原始数据
                              </summary>
                              <pre style={{
                                marginTop: '6px',
                                padding: '8px',
                                background: 'white',
                                borderRadius: '4px',
                                overflow: 'auto',
                                fontSize: '11px',
                                border: '1px solid #f0f0f0',
                              }}>
                                {f.raw_data}
                              </pre>
                            </details>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'audit' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0', minHeight: '500px' }}>
              <div style={{ borderRight: '1px solid #f0f0f0' }}>
                <div style={{
                  padding: '12px 20px',
                  background: '#fafafa',
                  borderBottom: '1px solid #f0f0f0',
                  fontWeight: 500,
                  fontSize: '14px',
                }}>
                  批量审计列表
                </div>
                <div style={{ overflow: 'auto', maxHeight: 'calc(100vh - 320px)' }}>
                  {auditsLoading ? (
                    <div className="empty">加载中...</div>
                  ) : audits?.length === 0 ? (
                    <div className="empty">暂无批量审计记录</div>
                  ) : (
                    audits?.map((audit) => (
                      <div
                        key={audit.id}
                        onClick={() => setSelectedAuditId(audit.id)}
                        style={{
                          padding: '16px 20px',
                          borderBottom: '1px solid #f0f0f0',
                          cursor: 'pointer',
                          background: selectedAuditId === audit.id ? '#f9f0ff' : 'white',
                          borderLeft: selectedAuditId === audit.id ? '3px solid #722ed1' : '3px solid transparent',
                          transition: 'all 0.15s',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                          <span style={{ fontWeight: 600, fontSize: '14px' }}>{audit.audit_no}</span>
                          <span className="tag tag-site">
                            {auditActionLabels[audit.action] || audit.action}
                          </span>
                        </div>
                        <div style={{ display: 'flex', gap: '12px', marginBottom: '6px' }}>
                          <span className="badge badge-primary">总数 {audit.total_count}</span>
                          <span className="badge badge-success">成功 {audit.success_count}</span>
                          <span className="badge badge-danger">失败 {audit.fail_count}</span>
                        </div>
                        <div className="text-sm text-muted" style={{ marginBottom: '2px' }}>
                          目标阶段: {audit.target_stage === 'site_verification' ? '现场确认' : '造价复核'}
                        </div>
                        <div className="text-sm text-muted">
                          操作人: {roleLabel(audit.operator_role)} · {audit.operated_at}
                        </div>
                        {audit.remark && (
                          <div className="text-sm" style={{
                            marginTop: '6px',
                            padding: '6px 10px',
                            background: '#fffbe6',
                            borderRadius: '4px',
                            color: '#ad6800',
                          }}>
                            💬 备注: {audit.remark}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div>
                <div style={{
                  padding: '12px 20px',
                  background: '#fafafa',
                  borderBottom: '1px solid #f0f0f0',
                  fontWeight: 500,
                  fontSize: '14px',
                }}>
                  审计明细 {auditItems?.length ? `(${auditItems.length} 条)` : ''}
                </div>
                <div style={{ padding: '16px 20px', overflow: 'auto', maxHeight: 'calc(100vh - 320px)' }}>
                  {!selectedAuditId ? (
                    <div className="empty">← 请选择左侧审计记录查看明细</div>
                  ) : auditItemsLoading ? (
                    <div className="empty">加载中...</div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {auditItems?.map((item) => (
                        <div
                          key={item.id}
                          style={{
                            padding: '12px 16px',
                            borderRadius: '6px',
                            border: `1px solid ${item.result === 'success' ? '#b7eb8f' : '#ffa39e'}`,
                            background: item.result === 'success' ? '#f6ffed' : '#fff1f0',
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                            <span style={{ fontWeight: 500 }}>
                              {item.result === 'success' ? '✅' : '❌'} {item.visa_no}
                            </span>
                            <span className={`tag ${item.result === 'success' ? 'tag-success' : 'tag-failed'}`}>
                              {item.result === 'success' ? '处理成功' : '处理失败'}
                            </span>
                          </div>
                          {item.fail_reason && (
                            <div style={{ color: '#cf1322', fontSize: '13px' }}>
                              原因: {item.fail_reason}
                            </div>
                          )}
                          <div className="text-sm text-muted" style={{ marginTop: '2px' }}>
                            ID: {item.visa_id.slice(0, 12)}...
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export const Route = createFileRoute('/import-history')({
  component: ImportHistoryPage,
});
