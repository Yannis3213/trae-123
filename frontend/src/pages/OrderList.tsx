import React, { useState, useEffect, useCallback } from 'react';
import { orderApi } from '../services/api';
import {
  StatusBadge,
  PriorityBadge,
  Modal,
  buttonStyle,
  inputStyle,
  labelStyle,
  cardStyle,
} from '../components/UI';
import type { EnterpriseServiceOrder } from '../types';
import type { User } from '../types';

interface OrderListProps {
  user: User;
  onViewDetail: (id: number) => void;
}

export default function OrderList({ user, onViewDetail }: OrderListProps) {
  const [orders, setOrders] = useState<EnterpriseServiceOrder[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [keyword, setKeyword] = useState('');
  const [loading, setLoading] = useState(false);
  const [showCreate, setShowCreate] = useState(false);

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    try {
      const res = await orderApi.list({
        status: status || undefined,
        keyword: keyword || undefined,
        page,
        page_size: 20,
      });
      setOrders(res.items || []);
      setTotal(res.total);
    } catch {
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }, [status, keyword, page]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const statusFilters = ['待接单', '已接单', '验收通过', '已退回'];

  return (
    <div>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 16,
        }}
      >
        <h2 style={{ fontSize: 20, fontWeight: 600, color: '#303133' }}>企业服务单列表</h2>
        {user.role === 'specialist' && (
          <button style={buttonStyle('primary')} onClick={() => setShowCreate(true)}>
            新增企业服务单
          </button>
        )}
      </div>

      <div
        style={{
          display: 'flex',
          gap: 8,
          marginBottom: 16,
          flexWrap: 'wrap',
        }}
      >
        <button
          style={buttonStyle(status === '' ? 'primary' : 'default')}
          onClick={() => {
            setStatus('');
            setPage(1);
          }}
        >
          全部
        </button>
        {statusFilters.map((s) => (
          <button
            key={s}
            style={buttonStyle(status === s ? 'primary' : 'default')}
            onClick={() => {
              setStatus(s);
              setPage(1);
            }}
          >
            <StatusBadge status={s} />
          </button>
        ))}
        <input
          style={{ ...inputStyle, width: 200 }}
          placeholder="搜索企业名称/单号"
          value={keyword}
          onChange={(e) => {
            setKeyword(e.target.value);
            setPage(1);
          }}
        />
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: 40, color: '#909399' }}>加载中...</div>
      ) : orders.length === 0 ? (
        <div style={{ textAlign: 'center', padding: 40, color: '#909399' }}>
          暂无企业服务单
        </div>
      ) : (
        <>
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              backgroundColor: '#fff',
              borderRadius: 8,
              overflow: 'hidden',
              border: '1px solid #e4e7ed',
            }}
          >
            <thead>
              <tr style={{ backgroundColor: '#f5f7fa' }}>
                {['单号', '企业名称', '服务类型', '状态', '优先级', '创建人', '接单人', '更新时间', '操作'].map(
                  (h) => (
                    <th
                      key={h}
                      style={{
                        padding: '10px 12px',
                        fontSize: 13,
                        color: '#909399',
                        fontWeight: 500,
                        textAlign: 'left',
                        borderBottom: '1px solid #e4e7ed',
                      }}
                    >
                      {h}
                    </th>
                  )
                )}
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr
                  key={o.id}
                  style={{ borderBottom: '1px solid #ebeef5' }}
                >
                  <td style={{ padding: '10px 12px', fontSize: 13, color: '#409eff' }}>
                    {o.order_no}
                  </td>
                  <td style={{ padding: '10px 12px', fontSize: 13, color: '#303133' }}>
                    {o.enterprise_name}
                  </td>
                  <td style={{ padding: '10px 12px', fontSize: 13, color: '#606266' }}>
                    {o.service_type}
                  </td>
                  <td style={{ padding: '10px 12px' }}>
                    <StatusBadge status={o.status} />
                  </td>
                  <td style={{ padding: '10px 12px' }}>
                    <PriorityBadge priority={o.priority} />
                  </td>
                  <td style={{ padding: '10px 12px', fontSize: 13, color: '#606266' }}>
                    {o.creator_name}
                  </td>
                  <td style={{ padding: '10px 12px', fontSize: 13, color: '#606266' }}>
                    {o.assignee_name || '-'}
                  </td>
                  <td style={{ padding: '10px 12px', fontSize: 12, color: '#909399' }}>
                    {o.updated_at?.substring(0, 19).replace('T', ' ')}
                  </td>
                  <td style={{ padding: '10px 12px' }}>
                    <button
                      style={{ ...buttonStyle('default'), padding: '4px 10px', fontSize: 12 }}
                      onClick={() => onViewDetail(o.id)}
                    >
                      详情
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginTop: 16,
              fontSize: 13,
              color: '#909399',
            }}
          >
            <span>共 {total} 条</span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                style={buttonStyle('default')}
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                上一页
              </button>
              <span style={{ lineHeight: '36px' }}>第 {page} 页</span>
              <button
                style={buttonStyle('default')}
                disabled={page * 20 >= total}
                onClick={() => setPage((p) => p + 1)}
              >
                下一页
              </button>
            </div>
          </div>
        </>
      )}

      <CreateOrderModal
        visible={showCreate}
        onClose={() => setShowCreate(false)}
        onCreated={() => {
          setShowCreate(false);
          fetchOrders();
        }}
      />
    </div>
  );
}

function CreateOrderModal({
  visible,
  onClose,
  onCreated,
}: {
  visible: boolean;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [form, setForm] = useState({
    enterprise_name: '',
    service_type: '',
    description: '',
    priority: '普通',
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    if (!form.enterprise_name || !form.service_type) {
      setError('企业名称和服务类型不能为空');
      return;
    }
    setError('');
    setLoading(true);
    try {
      await orderApi.create(form);
      setForm({ enterprise_name: '', service_type: '', description: '', priority: '普通' });
      onCreated();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal visible={visible} title="新增企业服务单" onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div>
          <label style={labelStyle}>企业名称 *</label>
          <input
            style={inputStyle}
            value={form.enterprise_name}
            onChange={(e) => setForm({ ...form, enterprise_name: e.target.value })}
            placeholder="请输入企业名称"
          />
        </div>
        <div>
          <label style={labelStyle}>服务类型 *</label>
          <input
            style={inputStyle}
            value={form.service_type}
            onChange={(e) => setForm({ ...form, service_type: e.target.value })}
            placeholder="请输入服务类型"
          />
        </div>
        <div>
          <label style={labelStyle}>描述</label>
          <textarea
            style={{ ...inputStyle, height: 80, resize: 'vertical' }}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="请输入服务描述"
          />
        </div>
        <div>
          <label style={labelStyle}>优先级</label>
          <select
            style={inputStyle}
            value={form.priority}
            onChange={(e) => setForm({ ...form, priority: e.target.value })}
          >
            <option value="普通">普通</option>
            <option value="紧急">紧急</option>
            <option value="特急">特急</option>
          </select>
        </div>
        {error && (
          <div style={{ color: '#f56c6c', fontSize: 13, padding: '8px 12px', backgroundColor: '#fef0f0', borderRadius: 4 }}>
            {error}
          </div>
        )}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button style={buttonStyle('default')} onClick={onClose}>
            取消
          </button>
          <button style={buttonStyle('primary')} disabled={loading} onClick={handleSubmit}>
            {loading ? '提交中...' : '提交'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
