import React, { useState, useCallback, createContext, useContext } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import Login from './pages/Login.jsx'
import ReportList from './pages/ReportList.jsx'
import ReportDetail from './pages/ReportDetail.jsx'
import { isAuthenticated } from './utils/auth'

const RefreshContext = createContext()

export const useRefresh = () => {
  const context = useContext(RefreshContext)
  if (!context) {
    throw new Error('useRefresh must be used within RefreshProvider')
  }
  return context
}

const PrivateRoute = ({ children }) => {
  return isAuthenticated() ? children : <Navigate to="/login" />
}

function App() {
  const [refreshKey, setRefreshKey] = useState(0)

  const triggerRefresh = useCallback(() => {
    setRefreshKey(prev => prev + 1)
  }, [])

  return (
    <RefreshContext.Provider value={{ refreshKey, triggerRefresh }}>
      <div className="app-container">
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/" element={
            <PrivateRoute>
              <ReportList refreshKey={refreshKey} />
            </PrivateRoute>
          } />
          <Route path="/reports/:id" element={
            <PrivateRoute>
              <ReportDetail />
            </PrivateRoute>
          } />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </div>
    </RefreshContext.Provider>
  )
}

export default App
