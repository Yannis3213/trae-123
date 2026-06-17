import React, { useEffect, useState } from 'react';
import AppShell from './AppShell';
import OrderDetailIsland from './OrderDetailIsland';

export default function OrderDetailPage() {
  const [orderId, setOrderId] = useState<number>(0);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    setOrderId(Number(params.get('id') || 0));
  }, []);

  if (!orderId) {
    return (
      <AppShell activeMenu="orders">
        <div style={{ padding: 40, textAlign: 'center', color: '#6b7280' }}>
          <p>未指定订单 ID，请从列表进入</p>
          <a href="/orders/" style={{ color: '#2563eb', marginTop: 16, display: 'inline-block' }}>← 返回订单列表</a>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell activeMenu="orders">
      <OrderDetailIsland orderId={orderId} />
    </AppShell>
  );
}
