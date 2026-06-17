import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import Layout from './components/Layout';
import Login from './pages/Login';
import ComplaintList from './pages/ComplaintList';
import ComplaintDetail from './pages/ComplaintDetail';
import ImportResult from './pages/ImportResult';
import AuditTrail from './pages/AuditTrail';
import Ledger from './pages/Ledger';

function App() {
  return (
    <AuthProvider>
      <Router>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/" element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          }>
            <Route index element={<Navigate to="/complaints" replace />} />
            <Route path="complaints" element={<ComplaintList />} />
            <Route path="complaints/:id" element={<ComplaintDetail />} />
            <Route path="import" element={<ImportResult />} />
            <Route path="audit" element={<AuditTrail />} />
            <Route path="ledger" element={<Ledger />} />
          </Route>
          <Route path="*" element={<Navigate to="/complaints" replace />} />
        </Routes>
      </Router>
    </AuthProvider>
  );
}

export default App;
