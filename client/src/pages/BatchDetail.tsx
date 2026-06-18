import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { batchApi } from '../services/api';
import type { BatchOperation, BatchResult } from '../types';

const ACTION_NAMES: Record<string, string> = {
  accept: '批量接单',
  approve: '批量验收通过',
  feedback: '批量反馈',
};

const BatchDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [batch, setBatch] = useState<BatchOperation | null>(null);
  const [results, setResults] = useState<BatchResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchDetail = async () => {
    if (!id) return;

    setLoading(true);
    setError(null);
    try {
      const batchId = parseInt(id);
      const response = await batchApi.getDetail(batchId);
      setBatch(response.data.batch);
      setResults(response.data.results);
    } catch (err) {
      console.error('获取批次详情失败:', err);
      setError('获取批次详情失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDetail();
  }, [id]);

  const getActionName = (action: string) => {
    return ACTION_NAMES[action] || action;
  };

  const renderStatusTag = (success: boolean) => (
    <span
      className="tag"
      style={{
        background: success ? '#52c41a' : '#ff4d4f',
        color: '#fff',
      }}
    >
      {success ? '成功' : '失败'}
    </span>
  );

  if (loading) {
    return (
      <div className="container">
        <div className="card" style={{ textAlign: 'center', padding: '60px' }}>
          加载中...
        </div>
      </div>
    );
  }

  if (error || !batch) {
    return (
      <div className="container">
        <div className="card" style={{ textAlign: 'center', padding: '60px' }}>
          {error || '批次不存在'}
        </div>
      </div>
    );
  }

  return (
    <div className="container">
      <div className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <button className="btn btn-default" onClick={() => navigate('/batch')}>
            ← 返回
          </button>
          <h1>批量操作详情</h1>
        </div>
      </div>

      <div className="card">
        <div className="detail-section">
          <h4>批次基本信息</h4>
          <div className="detail-grid">
            <div className="detail-item">
              <span className="label">批次号：</span>
              <span className="value">{batch.batch_no}</span>
            </div>
            <div className="detail-item">
              <span className="label">操作类型：</span>
              <span className="value">{getActionName(batch.action)}</span>
            </div>
            <div className="detail-item">
              <span className="label">操作人：</span>
              <span className="value">{batch.operator_name}</span>
            </div>
            <div className="detail-item">
              <span className="label">总数：</span>
              <span className="value">{batch.total_count}</span>
            </div>
            <div className="detail-item">
              <span className="label">成功数：</span>
              <span className="value" style={{ color: '#52c41a' }}>{batch.success_count}</span>
            </div>
            <div className="detail-item">
              <span className="label">失败数：</span>
              <span className="value" style={{ color: '#ff4d4f' }}>{batch.fail_count}</span>
            </div>
            <div className="detail-item">
              <span className="label">操作时间：</span>
              <span className="value">{batch.created_at}</span>
            </div>
          </div>
        </div>

        <div className="detail-section">
          <h4>处理结果列表</h4>
          <table>
            <thead>
              <tr>
                <th>订单号</th>
                <th>是否成功</th>
                <th>错误信息</th>
                <th>处理时间</th>
              </tr>
            </thead>
            <tbody>
              {results.map((result) => (
                <tr key={result.id}>
                  <td>
                    <a
                      href="javascript:void(0)"
                      style={{ color: '#1890ff', textDecoration: 'none' }}
                      onClick={() => navigate(`/orders/${result.order_id}`)}
                    >
                      {result.order_no}
                    </a>
                  </td>
                  <td>{renderStatusTag(result.success)}</td>
                  <td style={{ color: result.success ? '#666' : '#ff4d4f' }}>
                    {result.error_message || '-'}
                  </td>
                  <td>{result.processed_at}</td>
                </tr>
              ))}
              {results.length === 0 && (
                <tr>
                  <td colSpan={4} style={{ textAlign: 'center', padding: '40px' }}>
                    暂无数据
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default BatchDetail;
