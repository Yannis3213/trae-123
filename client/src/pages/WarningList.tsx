import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { warningApi } from '../services/api';
import type { DeviationWarning } from '../types';
import { WARNING_LEVEL_COLORS } from '../types';

const WarningList: React.FC = () => {
  const navigate = useNavigate();

  const [warnings, setWarnings] = useState<DeviationWarning[]>([]);
  const [loading, setLoading] = useState(false);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState({
    level: '',
  });

  const fetchWarnings = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = {
        page,
        page_size: pageSize,
        ...(filters.level && { level: filters.level }),
      };
      const response = await warningApi.getList(params);
      setWarnings(response.data.list);
      setTotal(response.data.total);
    } catch (err: any) {
      console.error('获取偏差预警列表失败:', err);
      setError(err.message || '获取偏差预警列表失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWarnings();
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
        <h1>偏差预警列表</h1>
      </div>

      <div className="card">
        <div className="filter-bar">
          <select
            value={filters.level}
            onChange={(e) => handleFilterChange('level', e.target.value)}
          >
            <option value="">全部预警等级</option>
            <option value="高">高</option>
            <option value="中">中</option>
            <option value="低">低</option>
          </select>

          <button
            className="btn btn-default"
            onClick={() => {
              setFilters({ level: '' });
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
                  <th>预警类型</th>
                  <th>内容</th>
                  <th>等级</th>
                  <th>关联订单ID</th>
                  <th>创建时间</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {warnings.map((warning) => (
                  <tr key={warning.id}>
                    <td>{warning.id}</td>
                    <td>{warning.warning_type}</td>
                    <td style={{ maxWidth: '300px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {warning.content}
                    </td>
                    <td>{renderTag(warning.level, WARNING_LEVEL_COLORS)}</td>
                    <td>{warning.order_id}</td>
                    <td>{warning.created_at}</td>
                    <td>
                      <button
                        className="btn btn-primary"
                        style={{ padding: '4px 12px', fontSize: '12px' }}
                        onClick={() => navigate(`/orders/${warning.order_id}`)}
                      >
                        查看详情
                      </button>
                    </td>
                  </tr>
                ))}
                {warnings.length === 0 && (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', padding: '40px' }}>
                      {error ? null : total === 0 && warnings.length === 0 ? (
                        <div>
                          <div style={{ fontSize: '32px', marginBottom: '8px' }}>📭</div>
                          <div style={{ color: '#999' }}>当前您暂无负责订单的预警记录</div>
                          <div style={{ color: '#bbb', fontSize: '12px', marginTop: '4px' }}>如需查看其他订单预警，请联系风控经理</div>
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

export default WarningList;
