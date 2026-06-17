import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from '@/store/authStore';
import { UserRole } from '@/types';
import { Navbar } from '@/components/Navbar';
import { Login } from '@/pages/Login';
import { AppointmentList } from '@/pages/AppointmentList';
import { AppointmentDetail } from '@/pages/AppointmentDetail';

const PrivateRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const token = useAuthStore((state) => state.token);
  return token ? <>{children}</> : <Navigate to="/login" />;
};

const App: React.FC = () => {
  const { user, switchRole } = useAuthStore();

  const handleRoleSwitch = (role: UserRole) => {
    switchRole(role);
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {user && <Navbar onRoleSwitch={handleRoleSwitch} />}
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route
          path="/"
          element={
            <PrivateRoute>
              <AppointmentList />
            </PrivateRoute>
          }
        />
        <Route
          path="/appointment/:id"
          element={
            <PrivateRoute>
              <AppointmentDetail />
            </PrivateRoute>
          }
        />
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </div>
  );
};

export default App;
