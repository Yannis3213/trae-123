import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { reviewApi } from '../services/api';
import type { ElectricityReview } from '../types';

const ReviewList: React.FC = () => {
  const navigate = useNavigate();

  const [reviews, setReviews] = useState<ElectricityReview[]>([]);
  const [loading, setLoading] = useState(false);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState({
    month: '',
  });

  const fetchReviews = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = {
        page,
        page_size: pageSize,
        ...(filters.month && { month: filters.month }),
      };
      const response = await reviewApi.getList(params);
      setReviews(response.data.list);
      setTotal(response.data.total);
    } catch (err: any) {
      console.error('获取用电复盘列表失败:', err);
      setError(err.message || '获取用电复盘列表失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReviews();
  }, [page, filters]);

  const handleFilterChange = (key: string, value: string) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setPage(1);
  };

  const totalPages = Math.ceil(total / pageSize);

  const generateMonthOptions = () => {
    const options: string[] = [];
    const now = new Date();
    for (let i = 0; i < 24; i++) {
      const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      options.push(`${year}-${month}`);
    }
    return options;
  };

  return (
    <div className="container">
      <div className="page-header">
        <h1>用电复盘列表</h1>
      </div>

      <div className="card">
        <div className="filter-bar">
          <select
            value={filters.month}
            onChange={(e) => handleFilterChange('month', e.target.value)}
          >
            <option value="">全部月份</option>
            {generateMonthOptions().map((month) => (
              <option key={month} value={month}>
                {month}
              </option>
            ))}
          </select>

          <button
            className="btn btn-default"
            onClick={() => {
              setFilters({ month: '' });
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
                  <th>复盘月份</th>
                  <th>实际用电量</th>
                  <th>预测用电量</th>
                  <th>偏差</th>
                  <th>创建时间</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {reviews.map((review) => (
                  <tr key={review.id}>
                    <td>{review.id}</td>
                    <td>{review.customer_name}</td>
                    <td>{review.review_month}</td>
                    <td>{review.actual_usage}</td>
                    <td>{review.forecast_usage}</td>
                    <td style={{ color: review.deviation >= 0 ? '#ff4d4f' : '#52c41a' }}>
                      {review.deviation}
                    </td>
                    <td>{review.created_at}</td>
                    <td>
                      <button
                        className="btn btn-primary"
                        style={{ padding: '4px 12px', fontSize: '12px' }}
                        onClick={() => navigate(`/orders/${review.order_id}`)}
                      >
                        查看详情
                      </button>
                    </td>
                  </tr>
                ))}
                {reviews.length === 0 && (
                  <tr>
                    <td colSpan={8} style={{ textAlign: 'center', padding: '40px' }}>
                      {error ? null : total === 0 && reviews.length === 0 ? (
                        <div>
                          <div style={{ fontSize: '32px', marginBottom: '8px' }}>📭</div>
                          <div style={{ color: '#999' }}>当前您暂无负责订单的复盘记录</div>
                          <div style={{ color: '#bbb', fontSize: '12px', marginTop: '4px' }}>如需查看其他订单复盘，请联系风控经理</div>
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

export default ReviewList;
