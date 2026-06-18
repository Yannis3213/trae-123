import React from 'react';
import { STATUS_COLORS, PRIORITY_COLORS, ROLE_LABELS } from '../types';
import type { User, OrderPriority } from '../types';

interface StatusBadgeProps {
  status: string;
}

export function StatusBadge({ status }: StatusBadgeProps) {
  const color = STATUS_COLORS[status] || '#909399';
  return (
    <span
      style={{
        display: 'inline-block',
        padding: '2px 10px',
        borderRadius: 12,
        fontSize: 12,
        fontWeight: 500,
        color: '#fff',
        backgroundColor: color,
      }}
    >
      {status}
    </span>
  );
}

interface PriorityBadgeProps {
  priority: OrderPriority;
}

export function PriorityBadge({ priority }: PriorityBadgeProps) {
  const color = PRIORITY_COLORS[priority] || '#909399';
  return (
    <span
      style={{
        display: 'inline-block',
        padding: '2px 8px',
        borderRadius: 4,
        fontSize: 12,
        color,
        border: `1px solid ${color}`,
        backgroundColor: 'transparent',
      }}
    >
      {priority}
    </span>
  );
}

interface RoleBadgeProps {
  role: string;
}

export function RoleBadge({ role }: RoleBadgeProps) {
  const label = ROLE_LABELS[role as keyof typeof ROLE_LABELS] || role;
  return (
    <span
      style={{
        display: 'inline-block',
        padding: '2px 8px',
        borderRadius: 4,
        fontSize: 12,
        color: '#409eff',
        border: '1px solid #409eff',
        backgroundColor: '#ecf5ff',
      }}
    >
      {label}
    </span>
  );
}

interface UserInfoProps {
  user: User;
  onLogout: () => void;
}

export function UserInfo({ user, onLogout }: UserInfoProps) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        padding: '0 20px',
        height: 48,
        borderBottom: '1px solid #e4e7ed',
        backgroundColor: '#fff',
      }}
    >
      <div style={{ fontWeight: 600, fontSize: 16, color: '#303133' }}>
        园区招商中心 - 企业服务单校验系统
      </div>
      <div style={{ flex: 1 }} />
      <RoleBadge role={user.role} />
      <span style={{ fontSize: 14, color: '#606266' }}>{user.name}</span>
      <button
        onClick={onLogout}
        style={{
          padding: '4px 12px',
          fontSize: 13,
          border: '1px solid #dcdfe6',
          borderRadius: 4,
          backgroundColor: '#fff',
          cursor: 'pointer',
          color: '#606266',
        }}
      >
        退出
      </button>
    </div>
  );
}

interface NavItem {
  label: string;
  path: string;
  icon: string;
}

interface SidebarProps {
  navItems: NavItem[];
  activePath: string;
  onNavigate: (path: string) => void;
}

export function Sidebar({ navItems, activePath, onNavigate }: SidebarProps) {
  return (
    <div
      style={{
        width: 200,
        minHeight: 'calc(100vh - 48px)',
        borderRight: '1px solid #e4e7ed',
        backgroundColor: '#fff',
        padding: '8px 0',
      }}
    >
      {navItems.map((item) => (
        <div
          key={item.path}
          onClick={() => onNavigate(item.path)}
          style={{
            padding: '10px 20px',
            cursor: 'pointer',
            fontSize: 14,
            color: activePath === item.path ? '#409eff' : '#606266',
            backgroundColor: activePath === item.path ? '#ecf5ff' : 'transparent',
            borderLeft:
              activePath === item.path ? '3px solid #409eff' : '3px solid transparent',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <span>{item.icon}</span>
          <span>{item.label}</span>
        </div>
      ))}
    </div>
  );
}

interface ModalProps {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  width?: number;
}

export function Modal({ visible, title, onClose, children, width = 560 }: ModalProps) {
  if (!visible) return null;
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <div
        onClick={onClose}
        style={{
          position: 'absolute',
          inset: 0,
          backgroundColor: 'rgba(0,0,0,0.4)',
        }}
      />
      <div
        style={{
          position: 'relative',
          backgroundColor: '#fff',
          borderRadius: 8,
          width,
          maxHeight: '80vh',
          overflow: 'auto',
          boxShadow: '0 4px 20px rgba(0,0,0,0.15)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '16px 20px',
            borderBottom: '1px solid #e4e7ed',
          }}
        >
          <span style={{ fontSize: 16, fontWeight: 600, color: '#303133' }}>{title}</span>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              fontSize: 20,
              cursor: 'pointer',
              color: '#909399',
            }}
          >
            ×
          </button>
        </div>
        <div style={{ padding: 20 }}>{children}</div>
      </div>
    </div>
  );
}

export const buttonStyle = (variant: 'primary' | 'danger' | 'default' = 'default') => {
  const colors: Record<string, { bg: string; border: string; color: string }> = {
    primary: { bg: '#409eff', border: '#409eff', color: '#fff' },
    danger: { bg: '#f56c6c', border: '#f56c6c', color: '#fff' },
    default: { bg: '#fff', border: '#dcdfe6', color: '#606266' },
  };
  const c = colors[variant];
  return {
    padding: '8px 16px',
    fontSize: 14,
    borderRadius: 4,
    border: `1px solid ${c.border}`,
    backgroundColor: c.bg,
    color: c.color,
    cursor: 'pointer',
  } as React.CSSProperties;
};

export const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '8px 12px',
  fontSize: 14,
  border: '1px solid #dcdfe6',
  borderRadius: 4,
  outline: 'none',
  boxSizing: 'border-box',
};

export const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: 14,
  color: '#606266',
  marginBottom: 4,
  fontWeight: 500,
};

export const cardStyle: React.CSSProperties = {
  backgroundColor: '#fff',
  borderRadius: 8,
  border: '1px solid #e4e7ed',
  padding: 20,
};
