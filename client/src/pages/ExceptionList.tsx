import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { exceptionApi } from '../services/api';
import type { ExceptionLog } from '../types';

const ExceptionList: React.FC = () => {
  const navigate = useNavigate();

  const [exceptions, setExceptions] = useState<ExceptionLog[]>([]);
  const [loading, setLoading] = useState(false);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState({
    order_id: '',
  });

  const fetchExceptions = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = {
        page,
        page_size: pageSize,
        ...(filters.order_id && { order_id: parseInt(filters.order_id) }),
      };
      const response = await exceptionApi.getList(params);
      setExceptions(response.data.list);
      setTotal(response.data.total);
    } catch (err) {
      console.error('获取异常日志列表失败:', err);
      setError('获取异常日志列表失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchExceptions();
  }, [page, filters]);

  const handleFilterChange = (key: string, value: string) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setPage(1);
  };

  const totalPages = Math.ceil(total / pageSize);

  return (
    <div className="container">
      <div className="page-header">
        <h1>异常日志列表</h1>
      </div>

      <div className="card">
        <div className="alert alert-info" style={{ marginBottom: '16px' }}>
          <strong>提示：</strong>异常日志仅作为证据，不能替代详情页处理结果
        </div>

        <div className="filter-bar">
          <input
            type="number"
            placeholder="请输入订单ID"
            value={filters.order_id}
            onChange={(e) => handleFilterChange('order_id', e.target.value)}
            style={{ minWidth: '150px' }}
          />

          <button
            className="btn btn-default"
            onClick={() => {
              setFilters({ order_id: '' });
              setPage(1);
            }}
          >
            重置
          </button>
        </div>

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
                  <th>ID</th>
                  <th>订单ID</th>
                  <th>日志类型</th>
                  <th>内容</th>
                  <th>操作人</th>
                  <th>创建时间</th>
                </tr>
              </thead>
              <tbody>
                {exceptions.map((exception) => (
                  <tr key={exception.id}>
                    <td>{exception.id}</td>
                    <td>
                      <a
                        href="javascript:void(0)"
                        style={{ color: '#1890ff', textDecoration: 'none' }}
                        onClick={() => navigate(`/orders/${exception.order_id}`)}
                      >
                        {exception.order_id}
                      </a>
                    </td>
                    <td>{exception.log_type}</td>
                    <td style={{ maxWidth: '400px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {exception.content}
                    </td>
                    <td>{exception.operator_id}</td>
                    <td>{exception.created_at}</td>
                  </tr>
                ))}
                {exceptions.length === 0 && (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: '40px' }}>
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

export default ExceptionList;
