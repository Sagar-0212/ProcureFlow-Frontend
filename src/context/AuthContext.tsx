import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { AuthUser, BackendRole } from '../types/backend';
import { authService } from '../services/apiServices';
import { getAuthToken, setAuthToken } from '../services/apiClient';
import { isDemoEmail } from '../utils/demoAccounts';

interface AuthContextType {
  user: AuthUser | null;
  role: BackendRole;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password?: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const mapBackendUser = (u: any): AuthUser => {
  const fullName = [u.firstName, u.lastName].filter(Boolean).join(' ').trim() || u.email;
  return {
    id: u.id,
    employeeCode: u.employeeCode,
    firstName: u.firstName,
    lastName: u.lastName,
    name: fullName,
    email: u.email,
    role: u.role as BackendRole,
    departmentName: u.departmentName || '',
    active: u.active ?? true,
  };
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [token, setTokenState] = useState<string | null>(getAuthToken());
  const [user, setUser] = useState<AuthUser | null>(() => {
    const saved = localStorage.getItem('procureflow_active_user');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        return null;
      }
    }
    return null;
  });
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const clearSession = useCallback(() => {
    setAuthToken(null);
    setTokenState(null);
    setUser(null);
    localStorage.removeItem('procureflow_active_user');
  }, []);

  const logout = useCallback(() => {
    if (isDemoEmail(user?.email) && getAuthToken()) {
      // Uses the token before it is cleared below. If it fails, the demo database expires on its own.
      authService.demoLogout().catch(() => {});
    }
    clearSession();
  }, [user?.email, clearSession]);

  useEffect(() => {
    const initAuth = async () => {
      const storedToken = getAuthToken();
      if (storedToken) {
        try {
          const remoteUser = await authService.getCurrentUser();
          const mappedUser = mapBackendUser(remoteUser);
          setUser(mappedUser);
          localStorage.setItem('procureflow_active_user', JSON.stringify(mappedUser));
        } catch (err: any) {
          if (err?.status === 401 || err?.status === 403) {
            clearSession();
          }
        }
      } else {
        setUser(null);
      }
      setIsLoading(false);
    };

    initAuth();

    const handleUnauthorized = () => {
      clearSession();
    };

    window.addEventListener('procureflow:unauthorized', handleUnauthorized);
    return () => {
      window.removeEventListener('procureflow:unauthorized', handleUnauthorized);
    };
  }, [clearSession]);

  const login = async (email: string, password?: string) => {
    const res = isDemoEmail(email)
      ? await authService.demoLogin(email, password)
      : await authService.login(email, password);
    const accessToken = res.accessToken;
    if (!accessToken) {
      throw new Error('Authentication failed: No access token received from server.');
    }
    setAuthToken(accessToken);
    setTokenState(accessToken);
    const mappedUser = mapBackendUser(res.user);
    setUser(mappedUser);
    localStorage.setItem('procureflow_active_user', JSON.stringify(mappedUser));
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        role: user?.role || 'EMPLOYEE',
        token,
        isAuthenticated: !!user && !!token,
        isLoading,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
