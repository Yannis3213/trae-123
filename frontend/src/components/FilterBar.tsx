import { useState } from 'react';

export default function FilterBar({ filters, onFilterChange }) {
  const [keyword, setKeyword] = useState(filters.keyword || '');

  const handleChange = (key, value) => {
    onFilterChange({ ...filters, [key]: value });
  };

  const handleSearch = () => {
    onFilterChange({ ...filters, keyword });
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') handleSearch();
  };

  const selectStyle = {
    padding: '6px 12px',
    border: '1px solid #d1d5db',
    borderRadius: '6px',
    fontSize: '14px',
    backgroundColor: '#fff',
    color: '#374151',
    outline: 'none',
  };

  const inputStyle = {
    ...selectStyle,
    minWidth: '200px',
  };

  const btnStyle = {
    padding: '6px 16px',
    backgroundColor: '#2563eb',
    color: '#fff',
    border: 'none',
    borderRadius: '6px',
    fontSize: '14px',
    cursor: 'pointer',
  };

  return (
    <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '16px' }}>
      <select style={selectStyle} value={filters.status || ''} onChange={e => handleChange('status', e.target.value)}>
        <option value="">全部状态</option>
        <option value="待提交">待提交</option>
        <option value="处理中">处理中</option>
        <option value="待复核">待复核</option>
        <option value="已退回">已退回</option>
        <option value="重新提交">重新提交</option>
        <option value="已完成">已完成</option>
      </select>
      <select style={selectStyle} value={filters.priority || ''} onChange={e => handleChange('priority', e.target.value)}>
        <option value="">全部优先级</option>
        <option value="紧急">紧急</option>
        <option value="高">高</option>
        <option value="普通">普通</option>
        <option value="低">低</option>
      </select>
      <input
        style={inputStyle}
        type="text"
        placeholder="搜索关键词..."
        value={keyword}
        onChange={e => setKeyword(e.target.value)}
        onKeyDown={handleKeyDown}
      />
      <button style={btnStyle} onClick={handleSearch}>搜索</button>
    </div>
  );
}
