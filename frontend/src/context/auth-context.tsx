'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { apiClient, setAccessToken } from '../services/api-client';

export interface UserProfile {
  fullName: string;
  avatarUrl: string | null;
  headline: string | null;
  linkedinUrl: string | null;
}

export interface User {
  id: string;
  email: string;
  emailVerified: boolean;
  createdAt: string;
  profile: UserProfile | null;
}

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (userData: User) => void;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshUser = async () => {
    try {
      // Use axios directly (bypassing the interceptor) so a 401 here
      // never triggers the token-refresh loop
      const response = await apiClient.get('/users/me', {
        timeout: 5000,
        // signal to the response interceptor: skip refresh logic
        headers: { 'X-Skip-Refresh': '1' },
      });
      if (response.data?.success && response.data?.data) {
        setUser(response.data.data);
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    // Skip the session check entirely on auth pages — user is not logged in
    if (typeof window !== 'undefined' && window.location.pathname.startsWith('/auth')) {
      setIsLoading(false);
      return;
    }
    refreshUser();
  }, []);

  const login = (userData: User) => {
    setUser(userData);
  };

  const logout = async () => {
    try {
      await apiClient.post('/auth/logout');
    } catch (error) {
      console.error('Logout request failed', error);
    } finally {
      setAccessToken(null);
      setUser(null);
      if (typeof window !== 'undefined') {
        window.location.href = '/auth/login';
      }
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        login,
        logout,
        refreshUser,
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
