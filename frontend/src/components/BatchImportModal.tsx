import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { importApi } from '../api';
import type { ImportVisaItem } from '../types';

interface BatchImportModalProps {
  onClose: () => void;
  onSuccess: () => void;
}

function BatchImportModal({ onClose, onSuccess }: BatchImportModalProps) {
  const queryClient = useQueryClient();
  const [step, setStep] = useState<'upload' | 'result'>('upload');
  const [importResult, setImportResult] = useState<{
    batch_id: string;
    batch_no: string;
    total_count: number;
    success_count: number;
    fail_count: number;
    failed_items: { row_index: number; visa_no: string; fail_reason: string }[];
  } | null>(null);

  const sampleData: ImportVisaItem[] = [
    { visa_no: 'IMPORT2024001', project_name: 'XX小区三期工程', visa_type: '工程量签证', description: '测试导入签证单1', amount: 50000 },
    { visa_no: 'IMPORT2024002', project_name: 'XX科技园项目', visa_type: '工期签证', description: '测试导入签证单2', amount: 35000 },
    { visa_no: 'IMPORT2024003', project_name: '', visa_type: '设计变更签证', description: '缺少项目名称（会失败）', amount: 28000 },
    { visa_no: '签证2024001', project_name: 'XX小区三期工程', visa_type: '工程量签证', description: '签证号已存在（会失败）', amount: 125000 },
    { visa_no: 'IMPORT2024005', project_name: 'XX综合体项目', visa_type: '材料价差签证', description: '测试导入签证单5', amount: 78000 },
  ];

  const importMutation = useMutation({
    mutationFn: (items: ImportVisaItem[]) => importApi.batchImport(items),
    onSuccess: (data) => {
      setImportResult(data);
      setStep('result');
      queryClient.invalidateQueries({ queryKey: ['visas-engineering'] });
      queryClient.invalidateQueries({ queryKey: ['visa-stats'] });
      queryClient.invalidateQueries({ queryKey: ['import-batches'] });
    },
  });

  const handleSampleImport = () => {
    importMutation.mutate(sampleData);
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const lines = text.split('\n').filter(line => line.trim());
        
        const items: ImportVisaItem[] = [];
        const headers = lines[0].split(',').map(h => h.trim());
        
        for (let i = 1; i < lines.length; i++) {
          const values = lines[i].split(',').map(v => v.trim());
          const item: ImportVisaItem = {
            visa_no: '',
            project_name: '',
            visa_type: '',
          };
          
          headers.forEach((header, index) => {
            const value = values[index] || '';
            if (header === '签证单号' || header === 'visa_no') item.visa_no = value;
            if (header === '项目名称' || header === 'project_name') item.project_name = value;
            if (header === '签证类型' || header === 'visa_type') item.visa_type = value;
            if (header === '描述' || header === 'description') item.description = value;
            if (header === '金额' || header === 'amount') item.amount = value ? parseFloat(value) : undefined;
          });
          
          items.push(item);
        }
        
        importMutation.mutate(items);
      } catch (err) {
        alert('文件解析失败，请检查 CSV 格式');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal"
        style={{ minWidth: '600px', maxWidth: '700px' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <span>📥 批量导入签证申请单</span>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>

        <div className="modal-body">
          {step === 'upload' && (
            <div>
              <div className="form-item">
                <div className="form-label">导入方式</div>
                <div style={{ display: 'flex', gap: '16px', marginBottom: '20px' }}>
                  <div style={{
                    flex: 1,
                    padding: '20px',
                    border: '2px dashed #d9d9d9',
                    borderRadius: '6px',
                    textAlign: 'center',
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                  }}
                  onClick={handleSampleImport}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = '#1890ff';
                    e.currentTarget.style.background = '#e6f7ff';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = '#d9d9d9';
                    e.currentTarget.style.background = 'transparent';
                  }}
                  >
                    <div style={{ fontSize: '32px', marginBottom: '8px' }}>📋</div>
                    <div style={{ fontWeight: 500, marginBottom: '4px' }}>导入示例数据</div>
                    <div className="text-sm text-muted">快速体验，包含成功和失败案例</div>
                  </div>

                  <label style={{
                    flex: 1,
                    padding: '20px',
                    border: '2px dashed #d9d9d9',
                    borderRadius: '6px',
                    textAlign: 'center',
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = '#1890ff';
                    e.currentTarget.style.background = '#e6f7ff';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = '#d9d9d9';
                    e.currentTarget.style.background = 'transparent';
                  }}
                  >
                    <input
                      type="file"
                      accept=".csv"
                      style={{ display: 'none' }}
                      onChange={handleFileImport}
                    />
                    <div style={{ fontSize: '32px', marginBottom: '8px' }}>📁</div>
                    <div style={{ fontWeight: 500, marginBottom: '4px' }}>上传 CSV 文件</div>
                    <div className="text-sm text-muted">支持 CSV 格式，包含标题行</div>
                  </label>
                </div>
              </div>

              <div className="form-item">
                <div className="form-label">CSV 文件格式说明</div>
                <div style={{
                  padding: '12px',
                  background: '#fafafa',
                  borderRadius: '4px',
                  fontSize: '12px',
                  color: '#666',
                  lineHeight: 1.8,
                }}>
                  <div><strong>必填字段：</strong>签证单号、项目名称</div>
                  <div><strong>可选字段：</strong>签证类型、描述、金额</div>
                  <div><strong>示例：</strong></div>
                  <div style={{
                    background: 'white',
                    padding: '8px',
                    border: '1px solid #e8e8e8',
                    borderRadius: '4px',
                    marginTop: '6px',
                    fontFamily: 'monospace',
                    fontSize: '11px',
                  }}>
                    签证单号,项目名称,签证类型,描述,金额<br />
                    QZ2024001,XX小区三期,工程量签证,基础超挖,125000
                  </div>
                </div>
              </div>

              {importMutation.isPending && (
                <div style={{ textAlign: 'center', padding: '20px' }}>
                  <div>⏳ 正在导入，请稍候...</div>
                </div>
              )}

              {importMutation.isError && (
                <div style={{ color: '#ff4d4f', textAlign: 'center', padding: '12px' }}>
                  导入失败：{importMutation.error.message}
                </div>
              )}
            </div>
          )}

          {step === 'result' && importResult && (
            <div>
              <div style={{ textAlign: 'center', marginBottom: '20px' }}>
                <div style={{ fontSize: '48px', marginBottom: '8px' }}>
                  {importResult.fail_count === 0 ? '✅' : '⚠️'}
                </div>
                <div style={{ fontSize: '16px', fontWeight: 600 }}>
                  导入完成
                </div>
                <div className="text-sm text-muted" style={{ marginTop: '4px' }}>
                  批次号：{importResult.batch_no}
                </div>
              </div>

              <div style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr 1fr',
                gap: '12px',
                marginBottom: '20px',
              }}>
                <div style={{
                  padding: '16px',
                  background: '#f0f5ff',
                  borderRadius: '6px',
                  textAlign: 'center',
                }}>
                  <div className="text-sm text-muted">总数量</div>
                  <div style={{ fontSize: '24px', fontWeight: 600, color: '#1890ff' }}>
                    {importResult.total_count}
                  </div>
                </div>
                <div style={{
                  padding: '16px',
                  background: '#f6ffed',
                  borderRadius: '6px',
                  textAlign: 'center',
                }}>
                  <div className="text-sm text-muted">成功</div>
                  <div style={{ fontSize: '24px', fontWeight: 600, color: '#52c41a' }}>
                    {importResult.success_count}
                  </div>
                </div>
                <div style={{
                  padding: '16px',
                  background: '#fff1f0',
                  borderRadius: '6px',
                  textAlign: 'center',
                }}>
                  <div className="text-sm text-muted">失败</div>
                  <div style={{ fontSize: '24px', fontWeight: 600, color: '#ff4d4f' }}>
                    {importResult.fail_count}
                  </div>
                </div>
              </div>

              {importResult.failed_items.length > 0 && (
                <div>
                  <div style={{ fontWeight: 500, marginBottom: '12px' }}>
                    ⚠️ 失败明细（共 {importResult.failed_items.length} 条）
                  </div>
                  <div style={{
                    maxHeight: '200px',
                    overflow: 'auto',
                    border: '1px solid #ffccc7',
                    borderRadius: '4px',
                  }}>
                    <table className="table" style={{ fontSize: '12px' }}>
                      <thead>
                        <tr>
                          <th style={{ width: '60px' }}>行号</th>
                          <th>签证单号</th>
                          <th>失败原因</th>
                        </tr>
                      </thead>
                      <tbody>
                        {importResult.failed_items.map((item, index) => (
                          <tr key={index}>
                            <td>{item.row_index}</td>
                            <td>{item.visa_no || '-'}</td>
                            <td style={{ color: '#ff4d4f' }}>{item.fail_reason}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div style={{ marginTop: '16px', textAlign: 'center' }}>
                <button
                  className="btn btn-default"
                  onClick={() => setStep('upload')}
                  style={{ marginRight: '10px' }}
                >
                  继续导入
                </button>
                <button className="btn btn-primary" onClick={onSuccess}>
                  完成
                </button>
              </div>
            </div>
          )}
        </div>

        {step === 'upload' && (
          <div className="modal-footer">
            <button className="btn btn-default" onClick={onClose}>取消</button>
          </div>
        )}
      </div>
    </div>
  );
}

export default BatchImportModal;
