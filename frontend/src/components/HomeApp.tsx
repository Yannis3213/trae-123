import { useState } from 'react';
import SummaryPanel from './SummaryPanel.tsx';
import OrderList from './OrderList.tsx';

export default function HomeApp() {
  const [initialStatus, setInitialStatus] = useState<string>('');

  const handleJump = (type: string, param?: any) => {
    if (type === 'home') {
      if (param?.status) {
        setInitialStatus(param.status);
        setTimeout(() => setInitialStatus(''), 100);
      }
      return;
    }
    if (type === 'stores') { window.location.href = '/stores'; return; }
    if (type === 'deliveries') { window.location.href = '/deliveries'; return; }
    if (type === 'stockouts') { window.location.href = '/stockouts'; return; }
  };

  return (
    <div className="grid grid-main">
      <div>
        <SummaryPanel onJump={handleJump} />
      </div>
      <div>
        <OrderList key={initialStatus || 'all'} initialStatus={initialStatus} showToolbar={true} />
      </div>
    </div>
  );
}
