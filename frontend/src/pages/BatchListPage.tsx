import React, { useState, useEffect } from 'react';
import { batchApi } from '../services/api';
import { StatusBadge, buttonStyle, cardStyle } from '../components/UI';
import type { BatchImportRecord, BatchImportDetail } from '../types';

export default function BatchListPage() {
  const [batches, setBatches] = useState<BatchImportRecord[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [details, setDetails] = useState<BatchImportDetail[]>([]);
  const [selectedBatch, setSelectedBatch] = useState<BatchImportRecord | null>(null);

  useEffect(() => {
    batchApi.list().then(setBatches).catch(() => {});
  }, []);

  const handleViewDetails = async (id: number) => {
    try {
      const res = await batchApi.get(id);
      setSelectedBatch(res.batch);
      setDetails(res.details || []);
      setSelectedId(id);
    } catch {}
  };

  return (
    <div>
      <h2 style={{ fontSize: 20, fontWeight: 600, color: '#303133', marginBottom: 20 }}>
        批量导入历史
      </h2>

      {batches.length === 0 ? (
        <div style={{ textAlign: 'center', padding: 40, color: '#909399' }}>暂无导入记录</div>
      ) : (
        <table
          style={{
            width: '100%',
            borderCollapse: 'collapse',
            backgroundColor: '#fff',
            borderRadius: 8,
            overflow: 'hidden',
            border: '1px solid #e4e7ed',
          }}
        >
          <thead>
            <tr style={{ backgroundColor: '#f5f7fa' }}>
              {['批次号', '来源', '总数', '成功', '失败', '状态', '时间', '操作'].map((h) => (
                <th
                  key={h}
                  style={{
                    padding: '10px 12px',
                    fontSize: 13,
                    color: '#909399',
                    fontWeight: 500,
                    textAlign: 'left',
                    borderBottom: '1px solid #e4e7ed',
                  }}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {batches.map((b) => (
              <tr key={b.id} style={{ borderBottom: '1px solid #ebeef5' }}>
                <td style={{ padding: '10px 12px', fontSize: 13, color: '#409eff' }}>
                  {b.batch_no}
                </td>
                <td style={{ padding: '10px 12px', fontSize: 13, color: '#606266' }}>
                  {b.source || '-'}
                </td>
                <td style={{ padding: '10px 12px', fontSize: 13, color: '#303133' }}>
                  {b.total_count}
                </td>
                <td style={{ padding: '10px 12px', fontSize: 13, color: '#67c23a' }}>
                  {b.success_count}
                </td>
                <td style={{ padding: '10px 12px', fontSize: 13, color: '#f56c6c' }}>
                  {b.fail_count}
                </td>
                <td style={{ padding: '10px 12px' }}>
                  <StatusBadge status={b.status} />
                </td>
                <td style={{ padding: '10px 12px', fontSize: 12, color: '#909399' }}>
                  {b.created_at?.substring(0, 19).replace('T', ' ')}
                </td>
                <td style={{ padding: '10px 12px' }}>
                  <button
                    style={{ ...buttonStyle('default'), padding: '4px 10px', fontSize: 12 }}
                    onClick={() => handleViewDetails(b.id)}
                  >
                    查看明细
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {selectedId && details.length > 0 && (
        <div style={{ ...cardStyle, marginTop: 20 }}>
          <h3 style={{ fontSize: 16, fontWeight: 600, color: '#303133', marginBottom: 16 }}>
            批次明细 - {selectedBatch?.batch_no}
            {selectedBatch?.source && (
              <span style={{ fontSize: 13, fontWeight: 400, color: '#909399', marginLeft: 12 }}>
                来源：{selectedBatch.source}
              </span>
            )}
          </h3>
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
                {['行号', '企业名称', '服务类型', '结果', '差异说明', '重复单号', '失败原因', '关联单ID'].map((h) => (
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
              {details.map((d) => (
                <tr key={d.id} style={{ borderBottom: '1px solid #ebeef5' }}>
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
                  <td style={{ padding: '8px 10px', color: '#e6a23c', fontSize: 12 }}>
                    {d.diff_description || '-'}
                  </td>
                  <td style={{ padding: '8px 10px', fontSize: 12 }}>
                    {d.duplicate_order_no ? (
                      <span style={{ color: '#f56c6c', fontWeight: 500 }}>
                        {d.duplicate_order_no}
                      </span>
                    ) : (
                      '-'
                    )}
                  </td>
                  <td style={{ padding: '8px 10px', color: '#f56c6c', fontSize: 12 }}>
                    {d.fail_reason || '-'}
                  </td>
                  <td style={{ padding: '8px 10px', color: '#409eff' }}>
                    {d.order_id || '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
