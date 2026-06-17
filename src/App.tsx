import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from '@/store/auth';
import Login from '@/pages/Login';
import Layout from '@/components/Layout';
import ComplaintList from '@/pages/ComplaintList';
import Assignment from '@/pages/Assignment';
import Review from '@/pages/Review';
import ComplaintDetail from '@/pages/ComplaintDetail';
import ImportPage from '@/pages/ImportPage';
import Notifications from '@/pages/Notifications';
import Statistics from '@/pages/Statistics';
import ExportPage from '@/pages/ExportPage';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuthStore();
  if (!isAuthenticated()) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <Router>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          }
        >
          <Route index element={<ComplaintList />} />
          <Route path="assignment" element={<Assignment />} />
          <Route path="review" element={<Review />} />
          <Route path="complaints/:id" element={<ComplaintDetail />} />
          <Route path="import" element={<ImportPage />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="statistics" element={<Statistics />} />
          <Route path="export" element={<ExportPage />} />
        </Route>
      </Routes>
    </Router>
  );
}
