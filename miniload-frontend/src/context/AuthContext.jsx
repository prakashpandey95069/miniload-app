import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { disconnectSocket } from '../services/socket';
import {
  clearAccessToken,
  consumeLegacyTokenOnce,
  setAccessToken,
} from '../services/sessionStore';
import {
  logoutAllSessions as apiLogoutAllSessions,
  logoutSession as apiLogoutSession,
  restoreSession as apiRestoreSession,
} from '../services/authService';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  const hydrateSession = useCallback(async () => {
    setAuthLoading(true);
    try {
      const legacyToken = consumeLegacyTokenOnce();
      const sessionData = await apiRestoreSession(legacyToken);
      if (sessionData?.user && sessionData?.token) {
        setAccessToken(sessionData.token);
        setUser(sessionData.user);
      } else {
        clearAccessToken();
        setUser(null);
      }
    } catch {
      clearAccessToken();
      setUser(null);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    hydrateSession();
  }, [hydrateSession]);

  const login = useCallback((userData, token) => {
    disconnectSocket();
    setAccessToken(token);
    setUser(userData);
  }, []);

  const updateUser = useCallback((userData) => {
    if (!userData) return;
    setUser(userData);
  }, []);

  const logout = useCallback(async () => {
    disconnectSocket();
    clearAccessToken();
    setUser(null);
    try {
      await apiLogoutSession();
    } catch {
      // Cookie cleanup best-effort
    }
  }, []);

  const logoutAll = useCallback(async () => {
    try {
      await apiLogoutAllSessions();
    } finally {
      disconnectSocket();
      clearAccessToken();
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        authLoading,
        login,
        updateUser,
        logout,
        logoutAll,
        refreshSession: hydrateSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}