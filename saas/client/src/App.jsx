import React, { createContext, useContext } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import Navbar from './components/Navbar';
import Dashboard from './pages/Dashboard';
import SiteDetail from './pages/SiteDetail';
import AddSite from './pages/AddSite';

export const AuthContext = createContext(null);

export function useAuth() {
  return useContext(AuthContext);
}

const mockUser = { name: 'Demo User', email: 'demo@test.com' };
const mockToken = 'no-auth';

export default function App() {
  return (
    <AuthContext.Provider value={{ token: mockToken, user: mockUser, loginUser: () => {}, logout: () => {} }}>
      <Navbar />
      <main className="main-content">
        <Routes>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/sites/add" element={<AddSite />} />
          <Route path="/sites/:id" element={<SiteDetail />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </main>
    </AuthContext.Provider>
  );
}
