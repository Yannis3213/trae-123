import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { batchApi } from '../services/api';
import type { BatchOperation } from '../types';

const ACTION_NAMES: Record<string, string> = {
  accept: '批量接单',
  approve: '批量验收通过',
  feedback: '批量反馈',
};

const BatchList: React.FC = () => {
  const navigate = useNavigate();

  const [batches, setBatches] = useState<BatchOperation[]>([]);
  const [loading, setLoading] = useState(false);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [error, setError] = useState<string | null>(null);

  const fetchBatches = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = {
        page,
        page_size: pageSize,
      };
      const response = await batchApi.getList(params);
      setBatches(response.data.list);
      setTotal(response.data.total);
    } catch (err) {
      console.error('获取批量操作列表失败:', err);
      setError('获取批量操作列表失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBatches();
  }, [page]);

  const totalPages = Math.ceil(total / pageSize);

  const getActionName = (action: string) => {
    return ACTION_NAMES[action] || action;
  };

  return (
    <div className="container">
      <div className="page-header">
        <h1>批量操作列表</h1>
      </div>

      <div className="card">
        {error && (
          <div className="alert alert-danger" style={{ marginBottom: '16px' }}>
            {error}
          </div>
        )}

        {loading ? (
          <div style={{ textAlign: 'center', padding: '40px' }}>加载中...</div>
        ) : (
          <>
            <table>
              <thead>
                <tr>
                  <th>批次号</th>
                  <th>操作类型</th>
                  <th>操作人</th>
                  <th>总数</th>
                  <th>成功数</th>
                  <th>失败数</th>
                  <th>操作时间</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {batches.map((batch) => (
                  <tr key={batch.id}>
                    <td>{batch.batch_no}</td>
                    <td>{getActionName(batch.action)}</td>
                    <td>{batch.operator_name}</td>
                    <td>{batch.total_count}</td>
                    <td style={{ color: '#52c41a' }}>{batch.success_count}</td>
                    <td style={{ color: '#ff4d4f' }}>{batch.fail_count}</td>
                    <td>{batch.created_at}</td>
                    <td>
                      <button
                        className="btn btn-primary"
                        style={{ padding: '4px 12px', fontSize: '12px' }}
                        onClick={() => navigate(`/batch/${batch.id}`)}
                      >
                        查看详情
                      </button>
                    </td>
                  </tr>
                ))}
                {batches.length === 0 && (
                  <tr>
                    <td colSpan={8} style={{ textAlign: 'center', padding: '40px' }}>
                      暂无数据
                    </td>
                  </tr>
                )}
              </tbody>
            </table>

            {totalPages > 1 && (
              <div className="pagination">
                <button
                  disabled={page === 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  上一页
                </button>
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                  <button
                    key={p}
                    className={p === page ? 'active' : ''}
                    onClick={() => setPage(p)}
                  >
                    {p}
                  </button>
                ))}
                <button
                  disabled={page === totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  下一页
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default BatchList;
