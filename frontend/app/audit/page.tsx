'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import HeaderLayout from '@/components/HeaderLayout';
import { useAuth } from '@/lib/auth';
import { getDeviationOrders, getAuditNotes } from '@/lib/api';

export default function AuditPage() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<any[]>([]);
  const [allAuditNotes, setAllAuditNotes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState('');

  useEffect(() => {
    if (user) {
      loadData();
    }
  }, [user]);

  const loadData = async () => {
    setLoading(true);
    try {
      const data = await getDeviationOrders({ limit: 100 });
      setOrders(data.items);

      const notesPromises = data.items.map(async (order: any) => {
        try {
          const notes = await getAuditNotes(order.id);
          return notes.map((note: any) => ({
            ...note,
            order_no: order.order_no,
            customer_name: order.customer_name,
            order_id: order.id,
          }));
        } catch {
          return [];
        }
      });

      const allNotes = await Promise.all(notesPromises);
      const flatNotes = allNotes.flat().sort(
        (a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
      setAllAuditNotes(flatNotes);
    } catch (e: any) {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  const filteredNotes = filterType
    ? allAuditNotes.filter((n: any) => n.note_type === filterType)
    : allAuditNotes;

  const noteTypes = Array.from(new Set(allAuditNotes.map((n: any) => n.note_type)));

  if (!user) return null;

  return (
    <HeaderLayout>
      <div className="card">
        <div className="card-title">审计轨迹</div>

        <div className="filter-bar">
          <div className="filter-item">
            <label>异常类型</label>
            <select
              className="form-select"
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              style={{ width: 180 }}
            >
              <option value="">全部类型</option>
              {noteTypes.map((type) => (
                <option key={type} value={type}>{type}</option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: 40 }}>加载中...</div>
        ) : filteredNotes.length === 0 ? (
          <div className="empty-state">暂无审计记录</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>时间</th>
                <th>单据编号</th>
                <th>客户名称</th>
                <th>类型</th>
                <th>内容</th>
                <th>操作人</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {filteredNotes.map((note: any) => (
                <tr key={note.id}>
                  <td style={{ fontSize: 12, color: '#666' }}>
                    {new Date(note.created_at).toLocaleString()}
                  </td>
                  <td style={{ color: '#1890ff' }}>{note.order_no}</td>
                  <td>{note.customer_name}</td>
                  <td>
                    <span className="status-tag status-exception">
                      {note.note_type}
                    </span>
                  </td>
                  <td style={{ maxWidth: 300 }}>{note.content}</td>
                  <td>
                    {note.operator} ({note.operator_role})
                  </td>
                  <td>
                    <Link href={`/deviation-orders/${note.order_id}`} className="link-button">
                      查看单据
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </HeaderLayout>
  );
}
