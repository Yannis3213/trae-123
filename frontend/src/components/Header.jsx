import React from 'react';
import { useRole } from '../contexts/RoleContext';

const ROLES = [
  { key: 'hr_specialist', label: '人事专员' },
  { key: 'compensation_supervisor', label: '薪酬主管' },
  { key: 'hrbp_lead', label: 'HRBP负责人' },
];

export default function Header() {
  const { currentRole, currentHandler, roleLabel, switchRole } = useRole();

  return (
    <header className="app-header">
      <div className="header-left">
        <h1 className="header-title">企业人事共享中心 - 转正申请处理系统</h1>
      </div>
      <div className="header-right">
        <div className="role-switcher">
          {ROLES.map((r) => (
            <button
              key={r.key}
              className={`role-btn ${currentRole === r.key ? 'role-btn-active' : ''}`}
              onClick={() => switchRole(r.key)}
            >
              {r.label}
            </button>
          ))}
        </div>
        <div className="current-user">
          <span className="user-name">{currentHandler}</span>
          <span className="user-role">{roleLabel}</span>
        </div>
      </div>
    </header>
  );
}
