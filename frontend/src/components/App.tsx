import React, { useState, useCallback, useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { AppProvider, useApp } from './AppContext';
import { decorationApi, type DecorationOrder, type ToastType } from './api';
import Header from './components/Header';
import FilterBar from './components/FilterBar';
import WorkStages from './components/WorkStages';
import OrderDetailModal from './components/OrderDetailModal';
import ImportModal from './components/ImportModal';

function AppContent() {
  const { currentUser } = useApp();
  const [orders, setOrders] = useState<DecorationOrder[]>([]);
  const [totalStats, setTotalStats] = useState({ pending_accept: 0, accepted: 0, passed: 0, total: 0 });
  const [filters, setFilters] = useState({
    status: 'all',
    keyword: '',
    park_name: '',
  });
  const [selectedOrder, setSelectedOrder] = useState<DecorationOrder | null>(null);
  const [showDetail, setShowDetail] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<{ type: ToastType; message: string } | null>(null);
  const loadVersion = useRef(0);

  const showToast = useCallback((type: ToastType, message: string) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 3000);
  }, []);

  const loadOrders = useCallback(async () => {
    if (!currentUser) return;
    setLoading(true);
    try {
      const res = await decorationApi.listOrders({
        status: filters.status,
        keyword: filters.keyword || undefined,
        park_name: filters.park_name || undefined,
        page: 1,
        page_size: 200,
      });
      if (res.code === 200 && res.data) {
        setOrders(res.data.list);
        setTotalStats(res.data.status_stats);
      }
    } catch (err: any) {
      showToast('error', err.response?.data?.message || '加载装修施工单列表失败');
    } finally {
      setLoading(false);
    }
  }, [currentUser, filters, showToast]);

  const refreshDetail = useCallback(async () => {
    if (!selectedOrder) return;
    try {
      const res = await decorationApi.getOrder(selectedOrder.id);
      if (res.code === 200 && res.data) {
        setSelectedOrder(res.data);
      }
    } catch (err: any) {
      showToast('error', err.response?.data?.message || '刷新详情失败');
    }
  }, [selectedOrder?.id, showToast]);

  useEffect(() => {
    if (currentUser) {
      loadVersion.current += 1;
      loadOrders();
    }
  }, [currentUser?.id, filters.status, filters.keyword, filters.park_name, loadOrders, currentUser]);

  const openDetail = async (order: DecorationOrder) => {
    try {
      const res = await decorationApi.getOrder(order.id);
      if (res.code === 200 && res.data) {
        setSelectedOrder(res.data);
        setShowDetail(true);
      }
    } catch (err: any) {
      showToast('error', err.response?.data?.message || '加载施工单详情失败');
    }
  };

  const handleFilterChange = (key: string, value: string) => {
    setFilters(prev => ({ ...prev, [key]: value }));
  };

  return (
    <div>
      <Header
        onImport={() => currentUser?.role === 'customer_service' && setShowImport(true)}
        onRefresh={loadOrders}
        importDisabled={currentUser?.role !== 'customer_service'}
      />
      <FilterBar
        filters={filters}
        onFilterChange={handleFilterChange}
        statusStats={totalStats}
      />
      <WorkStages
        orders={orders}
        loading={loading}
        onOpenDetail={openDetail}
        onRefresh={() => { loadOrders(); if (showDetail) refreshDetail(); }}
        showToast={showToast}
      />
      {showDetail && selectedOrder && (
        <OrderDetailModal
          order={selectedOrder}
          onClose={() => {
            setShowDetail(false);
            setSelectedOrder(null);
          }}
          onUpdated={() => {
            loadOrders();
            refreshDetail();
          }}
          onAttachmentUploaded={refreshDetail}
          showToast={showToast}
        />
      )}
      {showImport && (
        <ImportModal
          onClose={() => {
          setShowImport(false);
        }}
          onImported={() => {
            loadOrders();
            if (showDetail) refreshDetail();
          }}
          showToast={showToast}
        />
      )}
      {toast && (
        <div style={{
          position: 'fixed',
          top: 20,
          right: 20,
          zIndex: 9999,
          padding: '10px 16px',
          borderRadius: '8px',
          color: 'white',
          fontSize: '13px',
          fontWeight: 500,
          boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
          background: toast.type === 'success' ? '#16a34a'
            : toast.type === 'error' ? '#dc2626'
            : toast.type === 'warning' ? '#f59e0b'
            : '#2563eb'
        }}>
          {toast.message}
        </div>
      )}
    </div>
  );
}

function App() {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  );
}

export default function mount(container: HTMLElement) {
  if (!container) return;
  const root = createRoot(container);
  root.render(<App />);
}
