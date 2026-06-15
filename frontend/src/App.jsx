import React, { useState, useCallback } from 'react';
import { useRole } from './contexts/RoleContext';
import Header from './components/Header';
import StatsPanel from './components/StatsPanel';
import ApplicationList from './components/ApplicationList';
import ApplicationDetail from './components/ApplicationDetail';
import WarningQueue from './components/WarningQueue';
import BatchProcess from './components/BatchProcess';

const TABS = [
  { key: 'applications', label: '转正申请' },
  { key: 'warnings', label: '到期预警' },
  { key: 'batch', label: '批量处理' },
];

export default function App() {
  const { currentRole } = useRole();
  const [activeTab, setActiveTab] = useState('applications');
  const [selectedId, setSelectedId] = useState(null);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const handleRefresh = useCallback(() => {
    setRefreshTrigger((prev) => prev + 1);
  }, []);

  function handleTabChange(tab) {
    setActiveTab(tab);
    setSelectedId(null);
  }

  return (
    <div className="app">
      <Header />
      <div className="app-body">
        <StatsPanel />
        <div className="main-area">
          <div className="tab-nav">
            {TABS.map((tab) => (
              <button
                key={tab.key}
                className={`tab-btn ${activeTab === tab.key ? 'tab-btn-active' : ''}`}
                onClick={() => handleTabChange(tab.key)}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="tab-content">
            {activeTab === 'applications' && (
              <ApplicationList
                onSelect={(id) => setSelectedId(id)}
                refreshTrigger={refreshTrigger}
              />
            )}
            {activeTab === 'warnings' && <WarningQueue />}
            {activeTab === 'batch' && <BatchProcess onRefresh={handleRefresh} />}
          </div>
        </div>
      </div>
      {selectedId && (
        <ApplicationDetail
          applicationId={selectedId}
          onClose={() => setSelectedId(null)}
          onRefresh={handleRefresh}
        />
      )}
    </div>
  );
}
