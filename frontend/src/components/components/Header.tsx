import React from 'react';
import { useApp } from '../AppContext';

interface HeaderProps {
  onImport: () => void;
  onRefresh: () => void;
  importDisabled: boolean;
}

const ROLE_CONFIG = [
  { role: 'customer_service' as const, label: '企业客服', icon: '📋', desc: '创建/补正' },
  { role: 'engineering_supervisor' as const, label: '工程主管', icon: '🔧', desc: '过程核验' },
  { role: 'park_manager' as const, label: '园区经理', icon: '✅', desc: '复核归档' },
];

export default function Header({ onImport, onRefresh, importDisabled }: HeaderProps) {
  const { currentUser, switchRole } = useApp();

  return (
    <div className="card" style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 24, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontWeight: 600, fontSize: 15, marginBottom: 2 }}>装修施工单工作台</div>
          {currentUser && (
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              当前账号：<span style={{ color: 'var(--primary)', fontWeight: 600 }}>{currentUser.name}</span>
              {' · '}
              岗位：<span style={{ color: 'var(--info)', fontWeight: 600 }}>{currentUser.role_name}</span>
            </div>
          )}
        </div>
        <div style={{ height: 40, width: 1, background: 'var(--border)' }} />
        <div className="role-selector">
          <span style={{ fontSize: 13, color: 'var(--text-secondary)', marginRight: 4 }}>切换岗位体验：</span>
          {ROLE_CONFIG.map(cfg => (
            <button
              key={cfg.role}
              className={`role-btn ${currentUser?.role === cfg.role ? 'active' : ''}`}
              onClick={() => switchRole(cfg.role)}
              title={cfg.desc}
            >
              <span style={{ marginRight: 4 }}>{cfg.icon}</span>
              {cfg.label}
            </button>
          ))}
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <button className="btn" onClick={onRefresh}>🔄 刷新数据</button>
        <button
          className="btn btn-primary"
          onClick={onImport}
          disabled={importDisabled}
          title={importDisabled ? '仅企业客服可导入装修施工单' : '批量导入装修施工单（Excel/JSON）'}
        >
          📥 批量导入施工单
        </button>
      </div>
    </div>
  );
}
