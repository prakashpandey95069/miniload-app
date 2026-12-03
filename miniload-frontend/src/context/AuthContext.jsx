import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { disconnectSocket } from '../services/socket';
import {
  clearAccessToken,
  getAccessToken,
  getCachedSessionUser,
  setAccessToken,
  setCachedSessionUser,
} from '../services/sessionStore';
import {
  logoutAllSessions as apiLogoutAllSessions,
  logoutSession as apiLogoutSession,
  restoreSession as apiRestoreSession,
} from '../services/authService';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => getCachedSessionUser());
  const [authLoading, setAuthLoading] = useState(true);

  const hydrateSession = useCallback(async () => {
    setAuthLoading(true);
    try {
      const persistedToken = getAccessToken();
      const result = await apiRestoreSession(persistedToken);

      if (result?.status === 'ok' && result.user && result.token) {
        setAccessToken(result.token);
        setCachedSessionUser(result.user);
        setUser(result.user);
      } else if (result?.status === 'unauthorized') {
        clearAccessToken();
        setUser(null);
      } else {
        // Transient network/server glitch: preserve cached session if token exists
        const cachedUser = getCachedSessionUser();
        if (persistedToken && cachedUser) {
          setUser(cachedUser);
        } else {
          setUser(null);
        }
      }
    } catch {
      const cachedUser = getCachedSessionUser();
      if (getAccessToken() && cachedUser) {
        setUser(cachedUser);
      } else {
        setUser(null);
      }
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
    setCachedSessionUser(userData);
    setUser(userData);
  }, []);

  const updateUser = useCallback((userData) => {
    if (!userData) return;
    setCachedSessionUser(userData);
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