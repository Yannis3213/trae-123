import React, { useState } from 'react';
import { apiRequest } from '../utils/api';
import type { BatchImportResponse } from '../types';
import { STATUS_LABELS, STATUS_COLORS, ERROR_TYPE_LABELS } from '../types';

interface Props {
  onClose: () => void;
  onComplete: () => void;
}

export default function BatchImportModal({ onClose, onComplete }: Props) {
  const [step, setStep] = useState<'upload' | 'result'>('upload');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<BatchImportResponse | null>(null);
  const [textInput, setTextInput] = useState('');

  const handleTextImport = async () => {
    if (!textInput.trim()) {
      setError('请输入批量导入数据');
      return;
    }

    setError('');
    setLoading(true);

    try {
      const lines = textInput.trim().split('\n');
      const items = lines.slice(1).filter(line => line.trim()).map((line, idx) => {
        const parts = line.split(/[,，\t]/).map(s => s.trim());
        return {
          reader_name: parts[0] || '',
          reader_card_no: parts[1] || '',
          reader_phone: parts[2] || '',
          activity_title: parts[3] || '',
          activity_date: parts[4] || '',
        };
      });

      if (items.length === 0) {
        setError('没有有效的导入数据');
        return;
      }

      const response = await apiRequest<BatchImportResponse>('/batch/import', {
        method: 'POST',
        body: JSON.stringify({ items }),
      });

      setResult(response);
      setStep('result');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDemoImport = async () => {
    setError('');
    setLoading(true);

    try {
      const demoItems = [
        { reader_name: '张三', reader_card_no: 'RD20240101', reader_phone: '13900139001', activity_title: '2024年春季读书分享会', activity_date: '2024-03-15' },
        { reader_name: '李四', reader_card_no: 'RD20240102', reader_phone: '13900139002', activity_title: '2024年春季读书分享会', activity_date: '2024-03-15' },
        { reader_name: '王五', reader_card_no: 'INVALID001', reader_phone: '13900139003', activity_title: '少儿绘本阅读工作坊', activity_date: '2024-03-20' },
        { reader_name: '', reader_card_no: 'RD20240104', reader_phone: '', activity_title: '', activity_date: '' },
        { reader_name: '赵六', reader_card_no: 'RD20240105', reader_phone: '13900139005', activity_title: '数字资源使用培训', activity_date: '2024-03-25' },
      ];

      const response = await apiRequest<BatchImportResponse>('/batch/import', {
        method: 'POST',
        body: JSON.stringify({ items: demoItems }),
      });

      setResult(response);
      setStep('result');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: step === 'result' ? '800px' : '500px' }}
      >
        <div className="modal-header">
          <span className="modal-title">
            {step === 'upload' ? '批量导入读者活动单' : '批量导入结果'}
          </span>
          <button className="modal-close" onClick={onClose}>&times;</button>
        </div>

        {error && <div className="error-message">{error}</div>}

        {step === 'upload' && (
          <div>
            <p style={{ fontSize: '13px', color: '#6b7280', marginBottom: '16px' }}>
              支持批量导入读者活动单数据。成功项继续走流程，失败项将单独列出原因。
            </p>

            <div className="form-group">
              <label>粘贴导入数据（CSV格式，首行为表头）</label>
              <textarea
                rows={8}
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder="读者姓名,读者证号,联系电话,活动名称,活动日期&#10;张三,RD20240001,13900139001,读书分享会,2024-03-15"
                style={{ fontFamily: 'monospace', fontSize: '12px' }}
              />
            </div>

            <div style={{ marginBottom: '16px', padding: '12px', background: '#f0f9ff', borderRadius: '6px' }}>
              <div style={{ fontSize: '13px', color: '#0369a1', marginBottom: '8px' }}>失败原因说明：</div>
              <ul style={{ fontSize: '12px', color: '#0369a1', paddingLeft: '20px', lineHeight: 1.8 }}>
                <li><b>缺少证据</b>：读者证号格式不对或缺少必要凭证字段</li>
                <li><b>越权操作</b>：当前角色无权限执行该操作</li>
                <li><b>版本过旧</b>：数据版本与最新版本不一致</li>
                <li><b>状态冲突</b>：该读者已有有效活动单</li>
              </ul>
            </div>

            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                className="btn btn-secondary"
                onClick={handleDemoImport}
                disabled={loading}
                style={{ flex: 1 }}
              >
                📋 导入演示数据
              </button>
              <button
                className="btn btn-primary"
                onClick={handleTextImport}
                disabled={loading}
                style={{ flex: 1 }}
              >
                {loading ? '导入中...' : '确认导入'}
              </button>
            </div>
          </div>
        )}

        {step === 'result' && result && (
          <div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px', marginBottom: '20px' }}>
              <div style={{ textAlign: 'center', padding: '16px', background: '#eff6ff', borderRadius: '8px' }}>
                <div style={{ fontSize: '24px', fontWeight: 700, color: '#3b82f6' }}>{result.total_count}</div>
                <div style={{ fontSize: '12px', color: '#6b7280' }}>总数</div>
              </div>
              <div style={{ textAlign: 'center', padding: '16px', background: '#dcfce7', borderRadius: '8px' }}>
                <div style={{ fontSize: '24px', fontWeight: 700, color: '#16a34a' }}>{result.success_count}</div>
                <div style={{ fontSize: '12px', color: '#6b7280' }}>成功</div>
              </div>
              <div style={{ textAlign: 'center', padding: '16px', background: '#fef2f2', borderRadius: '8px' }}>
                <div style={{ fontSize: '24px', fontWeight: 700, color: '#dc2626' }}>{result.failed_count}</div>
                <div style={{ fontSize: '12px', color: '#6b7280' }}>失败</div>
              </div>
              <div style={{ textAlign: 'center', padding: '16px', background: '#fef3c7', borderRadius: '8px' }}>
                <div style={{ fontSize: '24px', fontWeight: 700, color: '#d97706' }}>{result.batch_id}</div>
                <div style={{ fontSize: '12px', color: '#6b7280' }}>批次号</div>
              </div>
            </div>

            {result.successes.length > 0 && (
              <div style={{ marginBottom: '20px' }}>
                <h4 style={{ fontSize: '14px', fontWeight: 600, marginBottom: '10px', color: '#16a34a' }}>
                  ✅ 成功导入 ({result.successes.length} 条)
                </h4>
                <div style={{ maxHeight: '150px', overflowY: 'auto', border: '1px solid #bbf7d0', borderRadius: '6px' }}>
                  {result.successes.map((form) => (
                    <div
                      key={form.id}
                      style={{
                        padding: '8px 12px',
                        borderBottom: '1px solid #bbf7d0',
                        fontSize: '13px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <span>{form.reader_name} - {form.reader_card_no}</span>
                      <span
                        className="status-badge"
                        style={{ backgroundColor: STATUS_COLORS[form.form_status] || '#6b7280' }}
                      >
                        {STATUS_LABELS[form.form_status] || form.form_status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {result.failures.length > 0 && (
              <div style={{ marginBottom: '20px' }}>
                <h4 style={{ fontSize: '14px', fontWeight: 600, marginBottom: '10px', color: '#dc2626' }}>
                  ❌ 导入失败 ({result.failures.length} 条)
                </h4>
                <div style={{ maxHeight: '200px', overflowY: 'auto', border: '1px solid #fecaca', borderRadius: '6px' }}>
                  {result.failures.map((fail, idx) => (
                    <div
                      key={idx}
                      style={{
                        padding: '10px 12px',
                        borderBottom: '1px solid #fecaca',
                        fontSize: '13px',
                        background: '#fef2f2',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                        <span style={{ fontWeight: 500 }}>
                          第 {fail.row_index + 1} 行：{fail.row_data?.reader_name || '未知'}
                        </span>
                        <span className="tag tag-danger">
                          {ERROR_TYPE_LABELS[fail.error_type] || fail.error_type}
                        </span>
                      </div>
                      <div style={{ fontSize: '12px', color: '#6b7280' }}>{fail.error_message}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                className="btn btn-secondary"
                onClick={() => {
                  setStep('upload');
                  setResult(null);
                  setTextInput('');
                }}
              >
                继续导入
              </button>
              <button className="btn btn-primary" onClick={onComplete}>
                完成
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
