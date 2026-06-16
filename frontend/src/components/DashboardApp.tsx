import React, { useState, useEffect, useRef, useCallback } from 'react';
import { getUser, clearAuth, apiRequest } from '../utils/api';
import type { User } from '../types';
import { ROLE_LABELS } from '../types';
import EventRegistrationPanel, { type EventRegistrationPanelRef } from './EventRegistrationPanel';
import CheckinPanel, { type CheckinPanelRef } from './CheckinPanel';
import ActivityFormsPanel, { type ActivityFormsPanelRef } from './ActivityFormsPanel';

type TabType = 'registrations' | 'checkins' | 'forms';

export default function DashboardApp() {
  const [user, setUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState<TabType>('forms');
  const [loading, setLoading] = useState(true);
  const [lastRefresh, setLastRefresh] = useState<Date>(new Date());

  const registrationRef = useRef<EventRegistrationPanelRef>(null);
  const checkinRef = useRef<CheckinPanelRef>(null);
  const formsRef = useRef<ActivityFormsPanelRef>(null);

  useEffect(() => {
    const currentUser = getUser();
    if (!currentUser) {
      window.location.href = '/';
      return;
    }
    setUser(currentUser);
    setLoading(false);
  }, []);

  const refreshAllPanels = useCallback(() => {
    registrationRef.current?.refresh();
    checkinRef.current?.refresh();
    formsRef.current?.refresh();
    setLastRefresh(new Date());
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      refreshAllPanels();
    }, 30000);
    return () => clearInterval(interval);
  }, [refreshAllPanels]);

  const handleLogout = () => {
    clearAuth();
    window.location.href = '/';
  };

  const handleActivityFormCreated = useCallback(() => {
    refreshAllPanels();
  }, [refreshAllPanels]);

  const handleCheckinComplete = useCallback(() => {
    refreshAllPanels();
  }, [refreshAllPanels]);

  if (loading) {
    return <div className="loading">加载中...</div>;
  }

  if (!user) {
    return null;
  }

  const formatLastRefresh = () => {
    return lastRefresh.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <header style={headerStyle}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span style={{ fontSize: '24px' }}>📚</span>
          <h1 style={{ fontSize: '18px', fontWeight: 600, color: 'white' }}>
            图书馆-批量导入后校验读者活动单系统
          </h1>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div style={{
            color: '#93c5fd',
            fontSize: '12px',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
          }}>
            <span style={{ width: '8px', height: '8px', background: '#10b981', borderRadius: '50%' }}></span>
            最后同步：{formatLastRefresh()}
          </div>
          <button
            onClick={refreshAllPanels}
            style={{
              padding: '6px 12px',
              background: 'rgba(255,255,255,0.2)',
              color: 'white',
              border: '1px solid rgba(255,255,255,0.3)',
              borderRadius: '6px',
              cursor: 'pointer',
              fontSize: '12px',
            }}
          >
            🔄 同步数据
          </button>
          <div style={{ textAlign: 'right' }}>
            <div style={{ color: 'white', fontWeight: 500 }}>{user.real_name}</div>
            <div style={{ color: '#93c5fd', fontSize: '12px' }}>{ROLE_LABELS[user.role] || user.role}</div>
          </div>
          <button
            onClick={handleLogout}
            style={{
              padding: '6px 14px',
              background: 'rgba(255,255,255,0.2)',
              color: 'white',
              border: '1px solid rgba(255,255,255,0.3)',
              borderRadius: '6px',
              cursor: 'pointer',
              fontSize: '13px',
            }}
          >
            退出
          </button>
        </div>
      </header>

      <nav style={navStyle}>
        <div
          className={`tab ${activeTab === 'registrations' ? 'active' : ''}`}
          onClick={() => setActiveTab('registrations')}
          style={{ cursor: 'pointer' }}
        >
          📋 活动报名
        </div>
        <div
          className={`tab ${activeTab === 'checkins' ? 'active' : ''}`}
          onClick={() => setActiveTab('checkins')}
          style={{ cursor: 'pointer' }}
        >
          ✅ 签到核销
        </div>
        <div
          className={`tab ${activeTab === 'forms' ? 'active' : ''}`}
          onClick={() => setActiveTab('forms')}
          style={{ cursor: 'pointer' }}
        >
          📝 读者活动单登记
        </div>
      </nav>

      <main style={{ flex: 1, padding: '20px' }}>
        {activeTab === 'registrations' && (
          <EventRegistrationPanel
            ref={registrationRef}
            user={user}
            onActivityFormCreated={handleActivityFormCreated}
          />
        )}
        {activeTab === 'checkins' && (
          <CheckinPanel
            ref={checkinRef}
            user={user}
            onCheckinComplete={handleCheckinComplete}
          />
        )}
        {activeTab === 'forms' && (
          <ActivityFormsPanel
            ref={formsRef}
            user={user}
          />
        )}
      </main>

      <footer style={{
        padding: '16px',
        textAlign: 'center',
        color: '#9ca3af',
        fontSize: '12px',
        borderTop: '1px solid #e5e7eb',
      }}>
        图书馆读者活动单管理系统 · 办理时限追踪 · 每30秒自动同步
      </footer>
    </div>
  );
}

const headerStyle: React.CSSProperties = {
  background: 'linear-gradient(135deg, #1e40af 0%, #3b82f6 100%)',
  padding: '16px 24px',
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  boxShadow: '0 2px 4px rgba(0,0,0,0.1)',
};

const navStyle: React.CSSProperties = {
  background: 'white',
  borderBottom: '1px solid #e5e7eb',
  display: 'flex',
  padding: '0 24px',
  gap: '8px',
};
