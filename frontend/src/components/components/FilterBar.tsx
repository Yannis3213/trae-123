import React from 'react';

interface FilterBarProps {
  filters: {
    status: string;
    keyword: string;
    park_name: string;
  };
  onFilterChange: (key: string, value: string) => void;
  statusStats: {
    pending_accept: number;
    accepted: number;
    passed: number;
    total: number;
  };
}

const STATUS_OPTIONS = [
  { value: 'all', label: '全部' },
  { value: 'pending_accept', label: '待接单' },
  { value: 'accepted', label: '已接单' },
  { value: 'passed', label: '验收通过' },
  { value: 'supplement_needed', label: '待补正' },
  { value: 'archived', label: '已归档' },
];

export default function FilterBar({ filters, onFilterChange, statusStats }: FilterBarProps) {
  return (
    <div className="filter-bar">
      <div className="filter-item">
        <label>状态：</label>
        <select
          value={filters.status}
          onChange={(e) => onFilterChange('status', e.target.value)}
        >
          {STATUS_OPTIONS.map(opt => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
      </div>
      <div className="filter-item">
        <label>园区：</label>
        <input
          type="text"
          placeholder="园区名称"
          value={filters.park_name}
          onChange={(e) => onFilterChange('park_name', e.target.value)}
        />
      </div>
      <div className="filter-item" style={{ flex: 1, minWidth: 250 }}>
        <label>搜索：</label>
        <input
          type="text"
          placeholder="施工单号 / 企业名称 / 申请人"
          value={filters.keyword}
          onChange={(e) => onFilterChange('keyword', e.target.value)}
          style={{ flex: 1 }}
        />
      </div>
      <div style={{ display: 'flex', gap: 16, marginLeft: 'auto', fontSize: 13 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ color: 'var(--text-muted)' }}>待接单：</span>
          <span style={{ color: 'var(--pending)', fontWeight: 600 }}>{statusStats.pending_accept}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ color: 'var(--text-muted)' }}>已接单：</span>
          <span style={{ color: 'var(--accepted)', fontWeight: 600 }}>{statusStats.accepted}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ color: 'var(--text-muted)' }}>验收通过：</span>
          <span style={{ color: 'var(--passed)', fontWeight: 600 }}>{statusStats.passed}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, paddingLeft: 12, borderLeft: '1px solid var(--border)' }}>
          <span style={{ color: 'var(--text-muted)' }}>总数：</span>
          <span style={{ fontWeight: 600 }}>{statusStats.total}</span>
        </div>
      </div>
    </div>
  );
}
