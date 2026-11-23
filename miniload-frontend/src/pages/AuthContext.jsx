import React, { createContext, useContext, useState, useEffect } from 'react';
import { connectSocket, disconnectSocket } from '../services/socket';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const stored = localStorage.getItem('miniload_user');
    return stored ? JSON.parse(stored) : null;
  });

  useEffect(() => {
    // Page refresh hone par bhi, agar pehle se login hai, socket reconnect karo
    if (user) connectSocket();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const login = (userData, token) => {
    localStorage.setItem('miniload_token', token);
    localStorage.setItem('miniload_user', JSON.stringify(userData));
    setUser(userData);
    connectSocket();
  };

  const logout = () => {
    localStorage.removeItem('miniload_token');
    localStorage.removeItem('miniload_user');
    setUser(null);
    disconnectSocket();
  };

  return (
    <AuthContext.Provider value={{ user, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}