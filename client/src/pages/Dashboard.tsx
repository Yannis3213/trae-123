import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  orderApi,
  dashboardApi,
  warningApi,
  reviewApi,
  compensationApi,
} from '../services/api';
import {
  STATUS_COLORS,
  WARNING_LEVEL_COLORS,
  RECORD_TYPE_COLORS,
  type QueueItem,
  type DeviationWarning,
  type ElectricityReview,
  type CompensationConfirmation,
  type StatisticsResponse,
  type VerifyResponse,
} from '../types';

const Dashboard: React.FC = () => {
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [statistics, setStatistics] = useState<StatisticsResponse | null>(null);
  const [verifyResult, setVerifyResult] = useState<VerifyResponse | null>(null);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [warnings, setWarnings] = useState<DeviationWarning[]>([]);
  const [reviews, setReviews] = useState<ElectricityReview[]>([]);
  const [compensations, setCompensations] = useState<CompensationConfirmation[]>([]);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [
        statisticsRes,
        verifyRes,
        queueRes,
        warningsRes,
        reviewsRes,
        compensationsRes,
      ] = await Promise.all([
        orderApi.getStatistics(),
        dashboardApi.verifyQueue(),
        dashboardApi.getQueue(),
        warningApi.getList({ page_size: 3 }),
        reviewApi.getList({ page_size: 3 }),
        compensationApi.getList({ page_size: 3 }),
      ]);

      setStatistics(statisticsRes.data);
      setVerifyResult(verifyRes.data);
      setQueue(queueRes.data);
      setWarnings(warningsRes.data.list);
      setReviews(reviewsRes.data.list);
      setCompensations(compensationsRes.data.list);
    } catch (err: any) {
      setError(err.message || '数据加载失败，请稍后重试');
      console.error('Dashboard data fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleRefresh = () => {
    fetchData();
  };

  const handleRowClick = (id: number) => {
    navigate(`/orders/${id}`);
  };

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const statusCards = [
    { key: '待接单', label: '待接单', icon: '📋' },
    { key: '已接单', label: '已接单', icon: '🔄' },
    { key: '验收通过', label: '验收通过', icon: '✅' },
  ];

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <h1 style={styles.title}>工作台</h1>
        <button onClick={handleRefresh} style={styles.refreshButton} disabled={loading}>
          {loading ? '加载中...' : '🔄 刷新'}
        </button>
      </div>

      {error && (
        <div style={styles.errorBanner}>
          <span>⚠️</span>
          <span>{error}</span>
        </div>
      )}

      {verifyResult?.has_issues && (
        <div style={styles.warningBanner}>
          <div style={styles.warningHeader}>
            <span style={{ fontSize: '20px' }}>⚠️</span>
            <span style={styles.warningTitle}>队列核验发现 {verifyResult.issue_count} 个问题</span>
          </div>
          <div style={styles.warningList}>
            {verifyResult.issue_detail.slice(0, 5).map((issue, idx) => (
              <div key={idx} style={styles.warningItem}>
                <span
                  style={{
                    ...styles.recordTypeTag,
                    backgroundColor: RECORD_TYPE_COLORS[issue.record_type] || '#d9d9d9',
                  }}
                >
                  {issue.record_type}
                </span>
                <span style={styles.warningOrderNo}>{issue.order_no}</span>
                <span style={styles.warningOrderTitle}>{issue.title}</span>
                <span style={styles.warningIssues}>{issue.issues.join('、')}</span>
              </div>
            ))}
            {verifyResult.issue_detail.length > 5 && (
              <div style={styles.warningMore}>
                ...还有 {verifyResult.issue_detail.length - 5} 个问题
              </div>
            )}
          </div>
        </div>
      )}

      <div style={styles.statsContainer}>
        {statusCards.map((card) => (
          <div key={card.key} style={styles.statCard}>
            <div style={styles.statIcon}>{card.icon}</div>
            <div style={styles.statInfo}>
              <div style={styles.statLabel}>{card.label}</div>
              <div
                style={{
                  ...styles.statValue,
                  color: STATUS_COLORS[card.key] || '#333',
                }}
              >
                {loading ? '...' : statistics?.status_stats[card.key] || 0}
              </div>
            </div>
          </div>
        ))}
      </div>

      <div style={styles.section}>
        <div style={styles.sectionHeader}>
          <h2 style={styles.sectionTitle}>📦 偏差处理单队列</h2>
          <span style={styles.sectionCount}>{queue.length} 条待处理</span>
        </div>
        <div style={styles.tableContainer}>
          <table style={styles.table}>
            <thead>
              <tr style={styles.tableHeader}>
                <th style={styles.tableHeaderCell}>订单号</th>
                <th style={styles.tableHeaderCell}>标题</th>
                <th style={styles.tableHeaderCell}>客户</th>
                <th style={styles.tableHeaderCell}>状态</th>
                <th style={styles.tableHeaderCell}>预警等级</th>
                <th style={styles.tableHeaderCell}>截止时间</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} style={styles.tableEmpty}>
                    加载中...
                  </td>
                </tr>
              ) : queue.length === 0 ? (
                <tr>
                  <td colSpan={6} style={styles.tableEmpty}>
                    暂无待处理订单
                  </td>
                </tr>
              ) : (
                queue.map((item) => (
                  <tr
                    key={item.id}
                    style={{
                      ...styles.tableRow,
                      backgroundColor: item.is_overdue ? '#fff1f0' : 'transparent',
                    }}
                    onClick={() => handleRowClick(item.id)}
                  >
                    <td style={styles.tableCell}>
                      <div style={styles.orderNoCell}>
                        {item.order_no}
                        {item.is_overdue && <span style={styles.overdueBadge}>逾期</span>}
                      </div>
                    </td>
                    <td style={styles.tableCell}>{item.title}</td>
                    <td style={styles.tableCell}>{item.customer_name}</td>
                    <td style={styles.tableCell}>
                      <span
                        style={{
                          ...styles.statusTag,
                          backgroundColor: STATUS_COLORS[item.status] || '#d9d9d9',
                        }}
                      >
                        {item.status}
                      </span>
                    </td>
                    <td style={styles.tableCell}>
                      <span
                        style={{
                          ...styles.levelTag,
                          backgroundColor: WARNING_LEVEL_COLORS[item.warning_level] || '#d9d9d9',
                        }}
                      >
                        {item.warning_level}
                      </span>
                    </td>
                    <td
                      style={{
                        ...styles.tableCell,
                        color: item.is_overdue ? '#ff4d4f' : '#666',
                      }}
                    >
                      {formatDate(item.due_date)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div style={styles.evidenceGrid}>
        <div style={styles.evidenceCard}>
          <div style={styles.evidenceHeader}>
            <h3 style={styles.evidenceTitle}>⚠️ 最新偏差预警</h3>
            <span style={styles.evidenceMore} onClick={() => navigate('/warnings')}>
              查看全部 →
            </span>
          </div>
          <div style={styles.evidenceList}>
            {loading ? (
              <div style={styles.evidenceEmpty}>加载中...</div>
            ) : warnings.length === 0 ? (
              <div style={{ ...styles.evidenceEmpty, color: '#999' }}>
                <div style={{ fontSize: '20px', marginBottom: '4px' }}>📭</div>
                <div>暂无负责订单的预警记录</div>
                <div style={{ fontSize: '11px', color: '#bbb', marginTop: '2px' }}>联系风控经理查看全部</div>
              </div>
            ) : (
              warnings.map((item) => (
                <div
                  key={item.id}
                  style={styles.evidenceItem}
                  onClick={() => navigate(`/orders/${item.order_id}`)}
                >
                  <div style={styles.evidenceItemHeader}>
                    <span
                      style={{
                        ...styles.levelTag,
                        backgroundColor: WARNING_LEVEL_COLORS[item.level] || '#d9d9d9',
                      }}
                    >
                      {item.level}
                    </span>
                    <span style={styles.evidenceDate}>{formatDate(item.created_at)}</span>
                  </div>
                  <div style={styles.evidenceItemContent}>{item.content}</div>
                  <div style={styles.evidenceItemType}>{item.warning_type}</div>
                </div>
              ))
            )}
          </div>
        </div>

        <div style={styles.evidenceCard}>
          <div style={styles.evidenceHeader}>
            <h3 style={styles.evidenceTitle}>📊 最新用电复盘</h3>
            <span style={styles.evidenceMore} onClick={() => navigate('/reviews')}>
              查看全部 →
            </span>
          </div>
          <div style={styles.evidenceList}>
            {loading ? (
              <div style={styles.evidenceEmpty}>加载中...</div>
            ) : reviews.length === 0 ? (
              <div style={{ ...styles.evidenceEmpty, color: '#999' }}>
                <div style={{ fontSize: '20px', marginBottom: '4px' }}>📭</div>
                <div>暂无负责订单的复盘记录</div>
                <div style={{ fontSize: '11px', color: '#bbb', marginTop: '2px' }}>联系风控经理查看全部</div>
              </div>
            ) : (
              reviews.map((item) => (
                <div
                  key={item.id}
                  style={styles.evidenceItem}
                  onClick={() => navigate(`/orders/${item.order_id}`)}
                >
                  <div style={styles.evidenceItemHeader}>
                    <span style={styles.reviewMonth}>{item.review_month}</span>
                    <span style={styles.evidenceDate}>{formatDate(item.created_at)}</span>
                  </div>
                  <div style={styles.evidenceItemContent}>
                    {item.customer_name} - 偏差 {item.deviation} kWh
                  </div>
                  <div style={styles.evidenceItemType}>
                    实际 {item.actual_usage} kWh / 预测 {item.forecast_usage} kWh
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div style={styles.evidenceCard}>
          <div style={styles.evidenceHeader}>
            <h3 style={styles.evidenceTitle}>💰 最新补偿确认</h3>
            <span style={styles.evidenceMore} onClick={() => navigate('/compensations')}>
              查看全部 →
            </span>
          </div>
          <div style={styles.evidenceList}>
            {loading ? (
              <div style={styles.evidenceEmpty}>加载中...</div>
            ) : compensations.length === 0 ? (
              <div style={{ ...styles.evidenceEmpty, color: '#999' }}>
                <div style={{ fontSize: '20px', marginBottom: '4px' }}>📭</div>
                <div>暂无负责订单的补偿确认</div>
                <div style={{ fontSize: '11px', color: '#bbb', marginTop: '2px' }}>联系风控经理查看全部</div>
              </div>
            ) : (
              compensations.map((item) => (
                <div
                  key={item.id}
                  style={styles.evidenceItem}
                  onClick={() => navigate(`/orders/${item.order_id}`)}
                >
                  <div style={styles.evidenceItemHeader}>
                    <span
                      style={{
                        ...styles.statusTag,
                        backgroundColor:
                          item.confirmation_status === '已确认' ? '#52c41a' : '#faad14',
                      }}
                    >
                      {item.confirmation_status}
                    </span>
                    <span style={styles.evidenceDate}>
                      {item.confirmed_at ? formatDate(item.confirmed_at) : '待确认'}
                    </span>
                  </div>
                  <div style={styles.evidenceItemContent}>
                    {item.customer_name} - ¥{item.compensation_amount.toFixed(2)}
                  </div>
                  <div style={styles.evidenceItemType}>补偿金额确认</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

const styles: Record<string, React.CSSProperties> = {
  container: {
    padding: '24px',
    maxWidth: '1400px',
    margin: '0 auto',
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '24px',
  },
  title: {
    fontSize: '28px',
    fontWeight: 600,
    margin: 0,
    color: '#1a1a1a',
  },
  refreshButton: {
    padding: '8px 16px',
    backgroundColor: '#1890ff',
    color: '#fff',
    border: 'none',
    borderRadius: '6px',
    cursor: 'pointer',
    fontSize: '14px',
    transition: 'background-color 0.2s',
  },
  errorBanner: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    padding: '16px',
    backgroundColor: '#fff1f0',
    border: '1px solid #ffa39e',
    borderRadius: '8px',
    marginBottom: '16px',
    color: '#cf1322',
  },
  warningBanner: {
    padding: '16px',
    backgroundColor: '#fffbe6',
    border: '1px solid #ffe58f',
    borderRadius: '8px',
    marginBottom: '24px',
  },
  warningHeader: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    marginBottom: '12px',
  },
  warningTitle: {
    fontSize: '16px',
    fontWeight: 600,
    color: '#d46b08',
  },
  warningList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
  },
  warningItem: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    padding: '8px 12px',
    backgroundColor: '#fff',
    borderRadius: '6px',
    fontSize: '13px',
  },
  warningOrderNo: {
    fontWeight: 600,
    color: '#1a1a1a',
    minWidth: '120px',
  },
  warningOrderTitle: {
    flex: 1,
    color: '#666',
  },
  warningIssues: {
    color: '#d46b08',
  },
  warningMore: {
    padding: '8px 12px',
    color: '#8c8c8c',
    fontSize: '13px',
  },
  statsContainer: {
    display: 'grid',
    gridTemplateColumns: 'repeat(3, 1fr)',
    gap: '16px',
    marginBottom: '32px',
  },
  statCard: {
    display: 'flex',
    alignItems: 'center',
    gap: '16px',
    padding: '24px',
    backgroundColor: '#fff',
    borderRadius: '12px',
    boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
  },
  statIcon: {
    fontSize: '36px',
  },
  statInfo: {
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
  },
  statLabel: {
    fontSize: '14px',
    color: '#8c8c8c',
  },
  statValue: {
    fontSize: '32px',
    fontWeight: 700,
  },
  section: {
    backgroundColor: '#fff',
    borderRadius: '12px',
    padding: '24px',
    marginBottom: '24px',
    boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
  },
  sectionHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '16px',
  },
  sectionTitle: {
    fontSize: '18px',
    fontWeight: 600,
    margin: 0,
    color: '#1a1a1a',
  },
  sectionCount: {
    fontSize: '14px',
    color: '#8c8c8c',
    backgroundColor: '#f5f5f5',
    padding: '4px 12px',
    borderRadius: '12px',
  },
  tableContainer: {
    overflowX: 'auto',
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
  },
  tableHeader: {
    backgroundColor: '#fafafa',
  },
  tableHeaderCell: {
    padding: '12px 16px',
    textAlign: 'left',
    fontSize: '13px',
    fontWeight: 600,
    color: '#666',
    borderBottom: '2px solid #f0f0f0',
  },
  tableRow: {
    cursor: 'pointer',
    transition: 'background-color 0.2s',
  },
  tableCell: {
    padding: '14px 16px',
    fontSize: '14px',
    borderBottom: '1px solid #f0f0f0',
    color: '#333',
  },
  tableEmpty: {
    padding: '40px',
    textAlign: 'center',
    color: '#8c8c8c',
  },
  orderNoCell: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
  },
  overdueBadge: {
    padding: '2px 8px',
    backgroundColor: '#ff4d4f',
    color: '#fff',
    fontSize: '11px',
    borderRadius: '4px',
    fontWeight: 600,
  },
  statusTag: {
    display: 'inline-block',
    padding: '4px 12px',
    borderRadius: '4px',
    color: '#fff',
    fontSize: '12px',
    fontWeight: 500,
  },
  recordTypeTag: {
    display: 'inline-block',
    padding: '2px 8px',
    borderRadius: '4px',
    color: '#fff',
    fontSize: '11px',
    fontWeight: 500,
  },
  levelTag: {
    display: 'inline-block',
    padding: '2px 8px',
    borderRadius: '4px',
    color: '#fff',
    fontSize: '11px',
    fontWeight: 500,
  },
  evidenceGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(3, 1fr)',
    gap: '16px',
  },
  evidenceCard: {
    backgroundColor: '#fff',
    borderRadius: '12px',
    padding: '20px',
    boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
  },
  evidenceHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '16px',
  },
  evidenceTitle: {
    fontSize: '16px',
    fontWeight: 600,
    margin: 0,
    color: '#1a1a1a',
  },
  evidenceMore: {
    fontSize: '13px',
    color: '#1890ff',
    cursor: 'pointer',
  },
  evidenceList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
  },
  evidenceEmpty: {
    padding: '24px',
    textAlign: 'center',
    color: '#8c8c8c',
    fontSize: '13px',
  },
  evidenceItem: {
    padding: '12px',
    backgroundColor: '#fafafa',
    borderRadius: '8px',
    cursor: 'pointer',
    transition: 'background-color 0.2s',
  },
  evidenceItemHeader: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: '8px',
  },
  evidenceDate: {
    fontSize: '12px',
    color: '#8c8c8c',
  },
  evidenceItemContent: {
    fontSize: '13px',
    color: '#333',
    marginBottom: '4px',
    lineHeight: 1.5,
  },
  evidenceItemType: {
    fontSize: '12px',
    color: '#8c8c8c',
  },
  reviewMonth: {
    fontSize: '12px',
    color: '#1890ff',
    fontWeight: 500,
  },
};

export default Dashboard;
