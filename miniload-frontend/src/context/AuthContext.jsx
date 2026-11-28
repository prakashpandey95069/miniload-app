import React, { createContext, useContext, useState } from 'react';
import { disconnectSocket } from '../services/socket';

const AuthContext = createContext(null);

const isTokenExpired = (token) => {
  if (!token || typeof token !== 'string') return true;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return true;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(base64));
    if (!payload?.exp) return false;
    return Date.now() >= Number(payload.exp) * 1000;
  } catch {
    return true;
  }
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const token = localStorage.getItem('miniload_token');
      const stored = localStorage.getItem('miniload_user');
      if (!token || !stored || isTokenExpired(token)) {
        localStorage.removeItem('miniload_token');
        localStorage.removeItem('miniload_user');
        return null;
      }
      return JSON.parse(stored);
    } catch {
      return null;
    }
  });

  const login = (userData, token) => {
    disconnectSocket();
    localStorage.setItem('miniload_token', token);
    localStorage.setItem('miniload_user', JSON.stringify(userData));
    setUser(userData);
  };

  const updateUser = (userData) => {
    if (!userData) return;
    localStorage.setItem('miniload_user', JSON.stringify(userData));
    setUser(userData);
  };

  const logout = () => {
    disconnectSocket();
    localStorage.removeItem('miniload_token');
    localStorage.removeItem('miniload_user');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, login, updateUser, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}