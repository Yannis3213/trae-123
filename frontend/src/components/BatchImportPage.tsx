import React from 'react';
import AppShell from './AppShell';
import BatchImportIsland from './BatchImportIsland';

export default function BatchImportPage() {
  return (
    <AppShell activeMenu="batches">
      <BatchImportIsland />
    </AppShell>
  );
}
