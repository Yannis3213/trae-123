import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { ConfigProvider, Spin } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import { useAuthStore } from '@/store/authStore';
import Login from '@/pages/Login';
import AppLayout from '@/pages/Layout';
import Home from '@/pages/Home';
import RoomList from '@/pages/RoomList';
import LeaseList from '@/pages/lease/LeaseList';
import LeaseCreate from '@/pages/lease/LeaseCreate';
import LeaseDetail from '@/pages/lease/LeaseDetail';
import { Suspense, lazy, useEffect, useState } from 'react';

const Statistics = lazy(() => import('@/pages/Statistics'));

interface RequireAuthProps {
  children: React.ReactNode;
}

const RequireAuth = ({ children }: RequireAuthProps) => {
  const { token } = useAuthStore();
  const location = useLocation();
  if (!token) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }
  return <>{children}</>;
};

function App() {
  return (
    <ConfigProvider locale={zhCN} theme={{ token: { colorPrimary: '#1677ff' } }}>
      <BrowserRouter>
        <Suspense
          fallback={
            <div
              style={{
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                height: '100vh'
              }}
            >
              <Spin size="large" tip="加载中..." />
            </div>
          }
        >
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route
              element={
                <RequireAuth>
                  <AppLayout />
                </RequireAuth>
              }
            >
              <Route path="/home" element={<Home />} />
              <Route path="/lease-applications" element={<LeaseList />} />
              <Route path="/lease-applications/create" element={<LeaseCreate />} />
              <Route path="/lease-applications/:id" element={<LeaseDetail />} />
              <Route path="/rooms" element={<RoomList />} />
              <Route path="/statistics" element={<Statistics />} />
              <Route index element={<Navigate to="/home" replace />} />
            </Route>
            <Route path="*" element={<Navigate to="/home" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </ConfigProvider>
  );
}

export default App;
