import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { importApi } from '../api';
import type { ImportBatch } from '../types';

interface ImportHistoryModalProps {
  onClose: () => void;
}

function ImportHistoryModal({ onClose }: ImportHistoryModalProps) {
  const [selectedBatch, setSelectedBatch] = useState<ImportBatch | null>(null);

  const { data: batches, isLoading } = useQuery({
    queryKey: ['import-batches'],
    queryFn: () => importApi.listBatches(),
  });

  const { data: failures } = useQuery({
    queryKey: ['import-failures', selectedBatch?.id],
    queryFn: () => importApi.getFailures(selectedBatch!.id),
    enabled: !!selectedBatch && selectedBatch.fail_count > 0,
  });

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal"
        style={{ minWidth: '800px', maxWidth: '900px' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <span>📋 导入历史 / 失败查询</span>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>

        <div className="modal-body" style={{ padding: 0, maxHeight: '60vh' }}>
          <div style={{ display: 'flex', height: '100%', minHeight: '400px' }}>
            <div style={{
              width: '350px',
              borderRight: '1px solid #f0f0f0',
              overflow: 'auto',
            }}>
              <div style={{
                padding: '12px 16px',
                borderBottom: '1px solid #f0f0f0',
                fontWeight: 600,
                background: '#fafafa',
                position: 'sticky',
                top: 0,
                zIndex: 1,
              }}>
                导入批次列表
              </div>
              {isLoading ? (
                <div className="empty">加载中...</div>
              ) : batches?.length === 0 ? (
                <div className="empty">暂无导入记录</div>
              ) : (
                <div>
                  {batches?.map((batch) => (
                  <div
                    key={batch.id}
                    onClick={() => setSelectedBatch(batch)}
                    style={{
                      padding: '12px 16px',
                      borderBottom: '1px solid #f5f5f5',
                      cursor: 'pointer',
                      background: selectedBatch?.id === batch.id ? '#e6f7ff' : 'white',
                      transition: 'background 0.2s',
                    }}
                  >
                    <div style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '6px',
                    }}>
                      <span style={{ fontWeight: 500, fontSize: '13px' }}>
                        {batch.batch_no}
                      </span>
                      <span className={`badge ${batch.status === 'completed' ? 'badge-success' : 'badge-warning'}`}>
                        {batch.status === 'completed' ? '已完成' : '处理中'}
                      </span>
                    </div>
                    <div style={{
                      display: 'flex',
                      gap: '10px',
                      fontSize: '12px',
                      color: '#666',
                    }}>
                      <span>共 {batch.total_count} 条</span>
                      <span style={{ color: '#52c41a' }}>成功 {batch.success_count}</span>
                      {batch.fail_count > 0 && (
                        <span style={{ color: '#ff4d4f' }}>失败 {batch.fail_count}</span>
                      )}
                    </div>
                    <div style={{ fontSize: '11px', color: '#999', marginTop: '4px' }}>
                      {batch.imported_at}
                    </div>
                  </div>
                ))}
                </div>
              )}
            </div>

            <div style={{ flex: 1, overflow: 'auto' }}>
              {!selectedBatch ? (
                <div className="empty">请选择一个批次查看详情</div>
              ) : (
                <div style={{ padding: '16px' }}>
                  <div style={{ marginBottom: '16px' }}>
                    <div style={{ fontWeight: 600, fontSize: '15px', marginBottom: '8px' }}>
                      {selectedBatch.batch_no}
                    </div>
                    <div style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(3, 1fr)',
                      gap: '10px',
                    }}>
                      <div style={{
                        padding: '12px',
                        background: '#f0f5ff',
                        borderRadius: '4px',
                        textAlign: 'center',
                      }}>
                        <div className="text-sm text-muted">总数</div>
                        <div style={{ fontSize: '20px', fontWeight: 600, color: '#1890ff' }}>
                          {selectedBatch.total_count}
                        </div>
                      </div>
                      <div style={{
                        padding: '12px',
                        background: '#f6ffed',
                        borderRadius: '4px',
                        textAlign: 'center',
                      }}>
                        <div className="text-sm text-muted">成功</div>
                        <div style={{ fontSize: '20px', fontWeight: 600, color: '#52c41a' }}>
                          {selectedBatch.success_count}
                        </div>
                      </div>
                      <div style={{
                        padding: '12px',
                        background: '#fff1f0',
                        borderRadius: '4px',
                        textAlign: 'center',
                      }}>
                        <div className="text-sm text-muted">失败</div>
                        <div style={{ fontSize: '20px', fontWeight: 600, color: '#ff4d4f' }}>
                          {selectedBatch.fail_count}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="divider" />

                  {selectedBatch.fail_count > 0 ? (
                    <div>
                      <div style={{ fontWeight: 500, marginBottom: '10px' }}>
                        ⚠️ 失败明细
                      </div>
                      {!failures ? (
                        <div className="empty">加载中...</div>
                      ) : (
                        <div style={{
                          maxHeight: '300px',
                          overflow: 'auto',
                          border: '1px solid #f0f0f0',
                          borderRadius: '4px',
                        }}>
                          <table className="table" style={{ fontSize: '12px' }}>
                            <thead style={{ position: 'sticky', top: 0 }}>
                              <tr>
                                <th style={{ width: '60px' }}>行号</th>
                                <th>签证单号</th>
                                <th>失败原因</th>
                              </tr>
                            </thead>
                            <tbody>
                              {failures?.map((f) => (
                                <tr key={f.id}>
                                  <td>{f.row_index}</td>
                                  <td>
                                    {f.raw_data ? (
                                    <span title={f.raw_data}>
                                      {JSON.parse(f.raw_data)?.visa_no || '-'}
                                    </span>
                                  ) : '-'}
                                  </td>
                                  <td style={{ color: '#ff4d4f' }}>{f.fail_reason}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div style={{ textAlign: 'center', padding: '30px', color: '#52c41a' }}>
                      ✅ 本批次全部导入成功
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button className="btn btn-default" onClick={onClose}>关闭</button>
        </div>
      </div>
    </div>
  );
}

export default ImportHistoryModal;
