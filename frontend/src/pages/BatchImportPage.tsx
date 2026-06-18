import React, { useState } from 'react';
import { batchApi } from '../services/api';
import { StatusBadge, buttonStyle, inputStyle, labelStyle, cardStyle } from '../components/UI';
import type { BatchImportDetail, User } from '../types';

interface BatchImportPageProps {
  user: User;
}

export default function BatchImportPage({ user }: BatchImportPageProps) {
  const [records, setRecords] = useState([
    { enterprise_name: '', service_type: '', description: '', priority: '普通' },
  ]);
  const [source, setSource] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{
    batch_no: string;
    total_count: number;
    success_count: number;
    fail_count: number;
    status: string;
    details: BatchImportDetail[];
  } | null>(null);
  const [error, setError] = useState('');

  const addRecord = () => {
    setRecords([...records, { enterprise_name: '', service_type: '', description: '', priority: '普通' }]);
  };

  const removeRecord = (index: number) => {
    if (records.length <= 1) return;
    setRecords(records.filter((_, i) => i !== index));
  };

  const updateRecord = (index: number, field: string, value: string) => {
    const updated = [...records];
    updated[index] = { ...updated[index], [field]: value };
    setRecords(updated);
  };

  const handleSubmit = async () => {
    setError('');
    setResult(null);
    setLoading(true);
    try {
      const res = await batchApi.import({ source, records });
      setResult(res);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <h2 style={{ fontSize: 20, fontWeight: 600, color: '#303133', marginBottom: 20 }}>
        批量导入企业服务单
      </h2>

      <div style={cardStyle}>
        <div style={{ marginBottom: 16 }}>
          <label style={labelStyle}>来源</label>
          <input
            style={inputStyle}
            value={source}
            onChange={(e) => setSource(e.target.value)}
            placeholder="如：线下台账-2024年Q3"
          />
        </div>

        <div style={{ marginBottom: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <label style={{ ...labelStyle, marginBottom: 0 }}>导入记录</label>
          <button style={{ ...buttonStyle('default'), padding: '4px 10px', fontSize: 12 }} onClick={addRecord}>
            + 添加一行
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {records.map((r, i) => (
            <div
              key={i}
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr 2fr 100px 40px',
                gap: 8,
                alignItems: 'end',
              }}
            >
              <div>
                <label style={{ ...labelStyle, fontSize: 12 }}>企业名称 *</label>
                <input
                  style={inputStyle}
                  value={r.enterprise_name}
                  onChange={(e) => updateRecord(i, 'enterprise_name', e.target.value)}
                  placeholder="企业名称"
                />
              </div>
              <div>
                <label style={{ ...labelStyle, fontSize: 12 }}>服务类型 *</label>
                <input
                  style={inputStyle}
                  value={r.service_type}
                  onChange={(e) => updateRecord(i, 'service_type', e.target.value)}
                  placeholder="服务类型"
                />
              </div>
              <div>
                <label style={{ ...labelStyle, fontSize: 12 }}>描述</label>
                <input
                  style={inputStyle}
                  value={r.description}
                  onChange={(e) => updateRecord(i, 'description', e.target.value)}
                  placeholder="描述"
                />
              </div>
              <div>
                <label style={{ ...labelStyle, fontSize: 12 }}>优先级</label>
                <select
                  style={inputStyle}
                  value={r.priority}
                  onChange={(e) => updateRecord(i, 'priority', e.target.value)}
                >
                  <option value="普通">普通</option>
                  <option value="紧急">紧急</option>
                  <option value="特急">特急</option>
                </select>
              </div>
              <button
                style={{
                  ...buttonStyle('danger'),
                  padding: '8px',
                  fontSize: 16,
                  lineHeight: '20px',
                }}
                onClick={() => removeRecord(i)}
              >
                ×
              </button>
            </div>
          ))}
        </div>

        <div style={{ marginTop: 20, display: 'flex', gap: 8 }}>
          <button style={buttonStyle('primary')} disabled={loading} onClick={handleSubmit}>
            {loading ? '导入中...' : '开始导入校验'}
          </button>
        </div>
      </div>

      {error && (
        <div
          style={{
            marginTop: 16,
            color: '#f56c6c',
            fontSize: 13,
            padding: '12px 16px',
            backgroundColor: '#fef0f0',
            borderRadius: 4,
          }}
        >
          {error}
        </div>
      )}

      {result && (
        <div style={{ ...cardStyle, marginTop: 20 }}>
          <h3 style={{ fontSize: 16, fontWeight: 600, color: '#303133', marginBottom: 16 }}>
            批量导入结果 - {result.batch_no}
            {source && (
              <span style={{ fontSize: 13, fontWeight: 400, color: '#909399', marginLeft: 12 }}>
                来源：{source}
              </span>
            )}
          </h3>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(4, 1fr)',
              gap: 16,
              marginBottom: 20,
            }}
          >
            <div>
              <span style={{ fontSize: 13, color: '#909399' }}>总数</span>
              <div style={{ fontSize: 24, fontWeight: 700, color: '#303133' }}>
                {result.total_count}
              </div>
            </div>
            <div>
              <span style={{ fontSize: 13, color: '#909399' }}>成功</span>
              <div style={{ fontSize: 24, fontWeight: 700, color: '#67c23a' }}>
                {result.success_count}
              </div>
            </div>
            <div>
              <span style={{ fontSize: 13, color: '#909399' }}>失败</span>
              <div style={{ fontSize: 24, fontWeight: 700, color: '#f56c6c' }}>
                {result.fail_count}
              </div>
            </div>
            <div>
              <span style={{ fontSize: 13, color: '#909399' }}>状态</span>
              <div style={{ marginTop: 4 }}>
                <StatusBadge status={result.status} />
              </div>
            </div>
          </div>

          {result.details && result.details.length > 0 && (
            <table
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                fontSize: 13,
                border: '1px solid #e4e7ed',
              }}
            >
              <thead>
                <tr style={{ backgroundColor: '#f5f7fa' }}>
                  {['行号', '企业名称', '服务类型', '结果', '差异', '重复单号', '失败原因'].map((h) => (
                    <th
                      key={h}
                      style={{
                        padding: '8px 10px',
                        textAlign: 'left',
                        color: '#909399',
                        fontWeight: 500,
                        borderBottom: '1px solid #e4e7ed',
                      }}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {result.details.map((d) => {
                  const isDuplicate = d.fail_reason && d.fail_reason.includes('重复回填拦截');
                  const hasMissing = d.fail_reason && d.fail_reason.includes('缺证据');
                  const diff = d.result === '成功'
                    ? (records[d.row_index - 1]?.priority === '' && records[d.row_index - 1]?.description === ''
                        ? '优先级补默认值「普通」，描述为空'
                        : records[d.row_index - 1]?.priority === ''
                          ? '优先级补默认值「普通」'
                          : records[d.row_index - 1]?.description === ''
                            ? '描述为空'
                            : '无差异')
                    : '-';
                  return (
                    <tr key={d.row_index} style={{ borderBottom: '1px solid #ebeef5' }}>
                      <td style={{ padding: '8px 10px', color: '#606266' }}>{d.row_index}</td>
                      <td style={{ padding: '8px 10px', color: '#303133' }}>
                        {d.enterprise_name}
                      </td>
                      <td style={{ padding: '8px 10px', color: '#606266' }}>{d.service_type}</td>
                      <td style={{ padding: '8px 10px' }}>
                        <span
                          style={{
                            color: d.result === '成功' ? '#67c23a' : '#f56c6c',
                            fontWeight: 500,
                          }}
                        >
                          {d.result}
                        </span>
                      </td>
                      <td style={{ padding: '8px 10px', color: '#606266', fontSize: 12 }}>
                        {hasMissing
                          ? <span style={{ color: '#e6a23c' }}>必填字段缺失</span>
                          : diff}
                      </td>
                      <td style={{ padding: '8px 10px', color: '#606266', fontSize: 12 }}>
                        {isDuplicate && d.order_id ? (
                          <span style={{ color: '#f56c6c', fontWeight: 500 }}>#{d.order_id}</span>
                        ) : '-'}
                      </td>
                      <td style={{ padding: '8px 10px', color: '#f56c6c', fontSize: 12 }}>
                        {d.fail_reason || '-'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
