import { useState, useEffect } from 'react';
import UserSelector from './UserSelector';
import InvoiceList from './InvoiceList';
import InvoiceDetail from './InvoiceDetail';
import { login, type User } from '../lib/api';

export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [currentView, setCurrentView] = useState<'list' | 'detail'>('list');
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<number | null>(null);
  const [highlightExceptionLogId, setHighlightExceptionLogId] = useState<number | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const stored = localStorage.getItem('currentUser');
    if (stored) {
      try {
        const user = JSON.parse(stored);
        setCurrentUser(user);
      } catch {
        initDefaultUser();
      }
    } else {
      initDefaultUser();
    }
  }, []);

  const initDefaultUser = async () => {
    try {
      const result = await login('baoxiao_zhangsan');
      localStorage.setItem('currentUser', JSON.stringify(result.user));
      setCurrentUser(result.user);
    } catch (err) {
      console.error('Failed to init default user:', err);
    }
  };

  const handleUserChange = (user: User) => {
    setCurrentUser(user);
    setRefreshKey(k => k + 1);
  };

  const handleViewDetail = (id: number, highlightLogId?: number) => {
    setSelectedInvoiceId(id);
    setHighlightExceptionLogId(highlightLogId ?? null);
    setCurrentView('detail');
  };

  const handleBackToList = () => {
    setCurrentView('list');
    setSelectedInvoiceId(null);
    setHighlightExceptionLogId(null);
    setRefreshKey(k => k + 1);
  };

  return (
    <div>
      <div className="header">
        <div className="header-content">
          <h1>财务共享中心-月底集中处理发票处理单系统</h1>
          <UserSelector currentUser={currentUser} onUserChange={handleUserChange} />
        </div>
      </div>

      <div className="container">
        {!currentUser ? (
          <div className="loading-container">
            <p>加载中...</p>
          </div>
        ) : currentView === 'list' ? (
          <InvoiceList key={`list-${refreshKey}`} onViewDetail={handleViewDetail} />
        ) : selectedInvoiceId !== null ? (
          <InvoiceDetail
            key={`detail-${selectedInvoiceId}-${refreshKey}`}
            invoiceId={selectedInvoiceId}
            highlightExceptionLogId={highlightExceptionLogId ?? undefined}
            onBack={handleBackToList}
          />
        ) : null}
      </div>
    </div>
  );
}
