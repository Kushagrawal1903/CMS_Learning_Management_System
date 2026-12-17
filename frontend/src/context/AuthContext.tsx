import React, { createContext, useContext, useState, useEffect } from 'react';
import { api } from '../api/client';
import { User } from '../types';

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (fullName: string, email: string, password: string, phone?: string) => Promise<void>;
  loginWithSSO: (ssoToken: string) => Promise<User>;
  logout: () => void;
  refreshUserProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => {
    const saved = localStorage.getItem('lms_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('lms_access_token'));
  const [isLoading, setIsLoading] = useState(true);

  const saveAuthSession = (accessToken: string, refreshToken: string, userData: User) => {
    setToken(accessToken);
    setUser(userData);
    localStorage.setItem('lms_access_token', accessToken);
    localStorage.setItem('lms_refresh_token', refreshToken);
    localStorage.setItem('lms_user', JSON.stringify(userData));
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    localStorage.removeItem('lms_access_token');
    localStorage.removeItem('lms_refresh_token');
    localStorage.removeItem('lms_user');
  };

  const login = async (identifier: string, password: string) => {
    const clean = identifier.trim();
    const res = await api.post('/auth/login', { username: clean, email: clean, password });
    const { access_token, refresh_token, user: userData } = res.data;
    saveAuthSession(access_token, refresh_token, userData);
  };

  const register = async (fullName: string, email: string, password: string, phone?: string) => {
    const res = await api.post('/auth/register', { full_name: fullName, email, password, phone });
    const { access_token, refresh_token, user: userData } = res.data;
    saveAuthSession(access_token, refresh_token, userData);
  };

  const loginWithSSO = async (ssoToken: string): Promise<User> => {
    const res = await api.post('/auth/sso/erp', { token: ssoToken });
    const { access_token, refresh_token, user: userData } = res.data;
    saveAuthSession(access_token, refresh_token, userData);
    return userData;
  };

  const refreshUserProfile = async () => {
    try {
      if (token) {
        const res = await api.get('/auth/me');
        setUser(res.data);
        localStorage.setItem('lms_user', JSON.stringify(res.data));
      }
    } catch (e) {
      console.error("Failed to refresh user profile", e);
    }
  };

  useEffect(() => {
    if (token) {
      refreshUserProfile().finally(() => setIsLoading(false));
    } else {
      setIsLoading(false);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        login,
        register,
        loginWithSSO,
        logout,
        refreshUserProfile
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
