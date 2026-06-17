import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ConfigProvider } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import Login from './pages/Login';
import FormList from './pages/FormList';
import FormDetail from './pages/FormDetail';
import BatchResult from './pages/BatchResult';
import AppLayout from './components/Layout';

function App() {
  return (
    <ConfigProvider locale={zhCN} theme={{ token: { colorPrimary: '#1890ff' } }}>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/" element={<AppLayout />}>
            <Route index element={<Navigate to="/forms" replace />} />
            <Route path="forms" element={<FormList />} />
            <Route path="form/:id" element={<FormDetail />} />
            <Route path="batch-result" element={<BatchResult />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </ConfigProvider>
  );
}

export default App;
