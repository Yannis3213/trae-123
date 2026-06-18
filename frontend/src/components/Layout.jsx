import { h } from 'preact';
import { useState, useEffect, useCallback } from 'preact/hooks';
import { stats as statsApi } from '../api';
import VolunteerActivities from './VolunteerActivities';
import RegistrationReview from './RegistrationReview';
import ServiceVoucherList from './ServiceVoucherList';

const TABS = [
  { key: 'activities', label: '志愿活动' },
  { key: 'registrations', label: '报名审核' },
  { key: 'vouchers', label: '志愿服务单登记' },
];

const STATUS_COLORS = {
  '待确认': '#3182ce',
  '异常': '#e53e3e',
  '已补正': '#dd6b20',
  '已办理': '#38a169',
  '已复核': '#805ad5',
  '已退回': '#a0aec0',
};

const styles = {
  wrapper: { minHeight: '100vh', background: '#f7fafc' },
  header: {
    background: '#1a365d',
    color: '#fff',
    padding: '0 32px',
    height: 60,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitle: { fontSize: 18, fontWeight: 700, letterSpacing: 1 },
  headerRight: { display: 'flex', alignItems: 'center', gap: 16 },
  userInfo: { fontSize: 13, color: '#cbd5e0' },
  logoutBtn: {
    padding: '6px 16px',
    fontSize: 13,
    background: 'rgba(255,255,255,0.15)',
    color: '#fff',
    border: '1px solid rgba(255,255,255,0.3)',
    borderRadius: 6,
    cursor: 'pointer',
  },
  tabBar: {
    background: '#fff',
    borderBottom: '2px solid #e2e8f0',
    display: 'flex',
    padding: '0 32px',
  },
  tab: (active) => ({
    padding: '14px 28px',
    fontSize: 14,
    fontWeight: active ? 600 : 400,
    color: active ? '#1a365d' : '#718096',
    borderBottom: active ? '3px solid #1a365d' : '3px solid transparent',
    cursor: 'pointer',
    background: 'none',
    border: 'none',
    transition: 'all 0.2s',
  }),
  content: { padding: '20px 32px' },
  statsBar: { display: 'flex', gap: 12, marginBottom: 20, flexWrap: 'wrap' },
  statCard: (color) => ({
    background: '#fff',
    borderRadius: 8,
    padding: '14px 20px',
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
    cursor: 'pointer',
    borderLeft: `4px solid ${color}`,
    transition: 'box-shadow 0.2s',
    minWidth: 150,
  }),
  statLabel: { fontSize: 13, color: '#718096' },
  statCount: (color) => ({ fontSize: 24, fontWeight: 700, color }),
};

export default function Layout({ currentUser, onLogout }) {
  const [activeTab, setActiveTab] = useState('vouchers');
  const [statsData, setStatsData] = useState(null);
  const [statusFilter, setStatusFilter] = useState('');

  const loadStats = useCallback(async () => {
    try {
      const data = await statsApi.get({});
      setStatsData(data);
    } catch {}
  }, []);

  useEffect(() => { loadStats(); }, [loadStats]);

  const handleStatClick = (status) => {
    setActiveTab('vouchers');
    setStatusFilter(status);
  };

  const roleLabel = currentUser?.role || '';

  const renderStatsBar = () => {
    if (!statsData) return null;
    const items = statsData.status_counts || statsData.by_status || statsData.statusCounts || {};
    return (
      <div style={styles.statsBar}>
        {Object.entries(STATUS_COLORS).map(([status, color]) => {
          const count = items[status] || 0;
          return (
            <div
              key={status}
              style={styles.statCard(color)}
              onClick={() => handleStatClick(status)}
              onMouseEnter={(e) => (e.currentTarget.style.boxShadow = '0 4px 12px rgba(0,0,0,0.15)')}
              onMouseLeave={(e) => (e.currentTarget.style.boxShadow = '0 1px 3px rgba(0,0,0,0.08)')}
            >
              <div>
                <div style={styles.statLabel}>{status}</div>
                <div style={styles.statCount(color)}>{count}</div>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const renderContent = () => {
    switch (activeTab) {
      case 'activities':
        return <VolunteerActivities currentUser={currentUser} />;
      case 'registrations':
        return <RegistrationReview currentUser={currentUser} />;
      case 'vouchers':
        return (
          <ServiceVoucherList
            currentUser={currentUser}
            statusFilter={statusFilter}
            onClearFilter={() => setStatusFilter('')}
            onRefreshStats={loadStats}
          />
        );
      default:
        return null;
    }
  };

  return (
    <div style={styles.wrapper}>
      <div style={styles.header}>
        <div style={styles.headerTitle}>街道办事处-批量导入后校验志愿服务单</div>
        <div style={styles.headerRight}>
          <span style={styles.userInfo}>
            {currentUser?.display_name || currentUser?.username}（{roleLabel}）
          </span>
          <button style={styles.logoutBtn} onClick={onLogout}>退出登录</button>
        </div>
      </div>
      <div style={styles.tabBar}>
        {TABS.map((tab) => (
          <button key={tab.key} style={styles.tab(activeTab === tab.key)} onClick={() => setActiveTab(tab.key)}>
            {tab.label}
          </button>
        ))}
      </div>
      <div style={styles.content}>
        {renderStatsBar()}
        {renderContent()}
      </div>
    </div>
  );
}
