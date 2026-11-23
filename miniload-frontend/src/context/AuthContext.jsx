import React, { createContext, useContext, useState } from 'react';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  // Shuru me localStorage se ek baar padh lo (refresh pe bhi login yaad rahe)
  const [user, setUser] = useState(() => {
    const stored = localStorage.getItem('miniload_user');
    return stored ? JSON.parse(stored) : null;
  });

  const login = (userData, token) => {
    localStorage.setItem('miniload_token', token);
    localStorage.setItem('miniload_user', JSON.stringify(userData));
    setUser(userData); // <-- yahi state update har component ko turant bata degi
  };

  const logout = () => {
    localStorage.removeItem('miniload_token');
    localStorage.removeItem('miniload_user');
    setUser(null);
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