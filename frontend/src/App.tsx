import { Routes, Route, Navigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { Spin, message } from 'antd';
import MainLayout from './layouts/MainLayout';
import HarvestList from './pages/harvest/HarvestList';
import HarvestDetail from './pages/harvest/HarvestDetail';
import HarvestForm from './pages/harvest/HarvestForm';
import VerificationList from './pages/verification/VerificationList';
import VerificationDetail from './pages/verification/VerificationDetail';
import ReviewList from './pages/review/ReviewList';
import ReviewDetail from './pages/review/ReviewDetail';
import ImportPage from './pages/import/ImportPage';
import BatchList from './pages/import/BatchList';
import BatchDetail from './pages/import/BatchDetail';
import Statistics from './pages/statistics/Statistics';
import { useUserStore } from './store/userStore';

const App = () => {
  const { user, loginWithRole } = useUserStore();
  const [initializing, setInitializing] = useState(true);

  useEffect(() => {
    const initApp = async () => {
      if (!user) {
        try {
          await loginWithRole('FIELD_ADMIN');
        } catch (error) {
          message.error('初始化登录失败，请检查后端服务');
        }
      }
      setInitializing(false);
    };
    initApp();
  }, []);

  if (initializing) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
        <Spin size="large" tip="系统初始化中..." />
      </div>
    );
  }

  return (
    <Routes>
      <Route path="/" element={<Navigate to="/harvest" replace />} />
      <Route element={<MainLayout />}>
        <Route path="/harvest" element={<HarvestList />} />
        <Route path="/harvest/:id" element={<HarvestDetail />} />
        <Route path="/harvest/new" element={<HarvestForm />} />
        <Route path="/harvest/edit/:id" element={<HarvestForm />} />
        <Route path="/verification" element={<VerificationList />} />
        <Route path="/verification/:id" element={<VerificationDetail />} />
        <Route path="/review" element={<ReviewList />} />
        <Route path="/review/:id" element={<ReviewDetail />} />
        <Route path="/import" element={<ImportPage />} />
        <Route path="/import/batches" element={<BatchList />} />
        <Route path="/import/batches/:id" element={<BatchDetail />} />
        <Route path="/statistics" element={<Statistics />} />
      </Route>
    </Routes>
  );
};

export default App;
