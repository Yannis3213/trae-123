import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { compensationApi } from '../services/api';
import type { CompensationConfirmation } from '../types';

const COMPENSATION_STATUS_COLORS: Record<string, string> = {
  '已确认': '#52c41a',
  '待确认': '#faad14',
  '已拒绝': '#ff4d4f',
};

const CompensationList: React.FC = () => {
  const navigate = useNavigate();

  const [compensations, setCompensations] = useState<CompensationConfirmation[]>([]);
  const [loading, setLoading] = useState(false);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState({
    status: '',
  });

  const fetchCompensations = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = {
        page,
        page_size: pageSize,
        ...(filters.status && { status: filters.status }),
      };
      const response = await compensationApi.getList(params);
      setCompensations(response.data.list);
      setTotal(response.data.total);
    } catch (err: any) {
      console.error('获取补偿确认列表失败:', err);
      setError(err.message || '获取补偿确认列表失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCompensations();
  }, [page, filters]);

  const handleFilterChange = (key: string, value: string) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setPage(1);
  };

  const totalPages = Math.ceil(total / pageSize);

  const renderTag = (text: string, colors: Record<string, string>) => (
    <span className="tag" style={{ background: colors[text] || '#d9d9d9', color: '#fff' }}>
      {text}
    </span>
  );

  return (
    <div className="container">
      <div className="page-header">
        <h1>补偿确认列表</h1>
      </div>

      <div className="card">
        <div className="filter-bar">
          <select
            value={filters.status}
            onChange={(e) => handleFilterChange('status', e.target.value)}
          >
            <option value="">全部确认状态</option>
            <option value="待确认">待确认</option>
            <option value="已确认">已确认</option>
            <option value="已拒绝">已拒绝</option>
          </select>

          <button
            className="btn btn-default"
            onClick={() => {
              setFilters({ status: '' });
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
                  <th>客户名称</th>
                  <th>补偿金额</th>
                  <th>确认状态</th>
                  <th>创建时间</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {compensations.map((compensation) => (
                  <tr key={compensation.id}>
                    <td>{compensation.id}</td>
                    <td>{compensation.customer_name}</td>
                    <td>¥{compensation.compensation_amount.toLocaleString()}</td>
                    <td>{renderTag(compensation.confirmation_status, COMPENSATION_STATUS_COLORS)}</td>
                    <td>{compensation.created_at}</td>
                    <td>
                      <button
                        className="btn btn-primary"
                        style={{ padding: '4px 12px', fontSize: '12px' }}
                        onClick={() => navigate(`/orders/${compensation.order_id}`)}
                      >
                        查看详情
                      </button>
                    </td>
                  </tr>
                ))}
                {compensations.length === 0 && (
                  <tr>
                    <td colSpan={6} style={{ textAlign: 'center', padding: '40px' }}>
                      {error ? null : total === 0 && compensations.length === 0 ? (
                        <div>
                          <div style={{ fontSize: '32px', marginBottom: '8px' }}>📭</div>
                          <div style={{ color: '#999' }}>当前您暂无负责订单的补偿确认</div>
                          <div style={{ color: '#bbb', fontSize: '12px', marginTop: '4px' }}>如需查看其他订单补偿，请联系风控经理</div>
                        </div>
                      ) : (
                        '暂无数据'
                      )}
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

export default CompensationList;
