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

const GROUP_CONFIG = [
  {
    key: '待确认',
    color: '#3182ce',
    subStatuses: ['待确认', '已补正'],
  },
  {
    key: '异常',
    color: '#e53e3e',
    subStatuses: ['异常'],
  },
  {
    key: '已复查',
    color: '#38a169',
    subStatuses: ['已办理', '已复核', '已退回'],
  },
];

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
  statsBar: { display: 'flex', gap: 16, marginBottom: 20, flexWrap: 'wrap' },
  groupCard: (color) => ({
    background: '#fff',
    borderRadius: 8,
    padding: '16px 20px 12px',
    boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
    borderLeft: `4px solid ${color}`,
    cursor: 'pointer',
    transition: 'box-shadow 0.2s',
    minWidth: 200,
    flex: '1 1 200px',
  }),
  groupHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  groupLabel: (color) => ({ fontSize: 15, fontWeight: 700, color }),
  groupCount: (color) => ({ fontSize: 28, fontWeight: 700, color }),
  subRow: { display: 'flex', gap: 12, flexWrap: 'wrap' },
  subItem: { fontSize: 12, color: '#718096' },
  subCount: { fontWeight: 600, color: '#4a5568' },
};

export default function Layout({ currentUser, onLogout }) {
  const [activeTab, setActiveTab] = useState('vouchers');
  const [statsData, setStatsData] = useState(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  const loadStats = useCallback(async () => {
    try {
      const data = await statsApi.get({ role: currentUser?.role, userId: currentUser?.id });
      setStatsData(data);
    } catch {}
  }, [currentUser?.role, currentUser?.id]);

  useEffect(() => { loadStats(); }, [loadStats]);

  const handleStatClick = (statuses) => {
    setActiveTab('vouchers');
    if (statuses.length === 1) {
      setStatusFilter(statuses[0]);
    } else {
      setStatusFilter('');
    }
  };

  const handleRefreshStats = useCallback(() => {
    loadStats();
    setRefreshKey((k) => k + 1);
  }, [loadStats]);

  const roleLabel = currentUser?.role || '';

  const renderStatsBar = () => {
    if (!statsData) return null;
    const groupCounts = statsData.groupCounts || {};
    const statusCounts = statsData.statusCounts || {};

    return (
      <div style={styles.statsBar}>
        {GROUP_CONFIG.map((group) => {
          const count = groupCounts[group.key] || 0;
          return (
            <div
              key={group.key}
              style={styles.groupCard(group.color)}
              onClick={() => handleStatClick(group.subStatuses)}
              onMouseEnter={(e) => (e.currentTarget.style.boxShadow = '0 4px 12px rgba(0,0,0,0.15)')}
              onMouseLeave={(e) => (e.currentTarget.style.boxShadow = '0 1px 3px rgba(0,0,0,0.08)')}
            >
              <div style={styles.groupHeader}>
                <span style={styles.groupLabel(group.color)}>{group.key}</span>
                <span style={styles.groupCount(group.color)}>{count}</span>
              </div>
              <div style={styles.subRow}>
                {group.subStatuses.map((sub) => (
                  <span key={sub} style={styles.subItem}>
                    {sub} <span style={styles.subCount}>{statusCounts[sub] || 0}</span>
                  </span>
                ))}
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
            key={refreshKey}
            currentUser={currentUser}
            statusFilter={statusFilter}
            onClearFilter={() => setStatusFilter('')}
            onRefreshStats={handleRefreshStats}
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
