import { useState } from 'react';
import { exportOrders } from '../api';

export default function ExportButton({ filters = {} }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleExport() {
    setLoading(true);
    setError('');
    try {
      await exportOrders(filters);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
      <button className="btn btn-secondary btn-sm" onClick={handleExport} disabled={loading}>
        {loading ? '导出中...' : '📥 导出CSV'}
      </button>
      {error && <span style={{ color: '#e74c3c', fontSize: 13 }}>{error}</span>}
    </div>
  );
}
