import React from 'react';
import AppShell from './AppShell';
import OrderListIsland from './OrderListIsland';

export default function OrderListPage() {
  return (
    <AppShell activeMenu="orders">
      <OrderListIsland />
    </AppShell>
  );
}
