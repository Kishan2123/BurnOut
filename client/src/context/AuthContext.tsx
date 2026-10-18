import React, { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../services/api.js';
import { Role, User } from '../types/index.js';

interface AuthContextType {
  user: User | null;
  role: Role;
  isLoading: boolean;
  login: (email?: string, role?: Role) => Promise<void>;
  switchRole: (role: Role) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const normalizeRole = (r?: string): Role => {
  const s = (r || '').toLowerCase();
  if (s.includes('lead')) return 'team_leader';
  if (s.includes('man') || s === 'manager') return 'manager';
  return 'hr';
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>({
    id: 'usr_mgr_01',
    name: 'Engineering Manager',
    email: 'manager@gmail.com',
    role: 'manager',
    teamId: 'team_eng',
    department: 'Engineering',
  });
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    // Check initial user from server
    api
      .getCurrentUser()
      .then((res) => {
        if (res?.user) {
          setUser({ ...res.user, role: normalizeRole(res.user.role) });
        }
      })
      .catch((err) => console.log('Auth check error:', err));
  }, []);

  const login = async (email?: string, role?: Role) => {
    setIsLoading(true);
    try {
      const res = await api.login(email, role);
      if (res?.user) {
        setUser({ ...res.user, role: normalizeRole(res.user.role) });
      }
    } finally {
      setIsLoading(false);
    }
  };

  const switchRole = async (newRole: Role) => {
    setIsLoading(true);
    try {
      const res = await api.switchDemoRole(newRole);
      if (res?.user) {
        setUser({ ...res.user, role: normalizeRole(res.user.role) });
      }
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    await api.logout();
    setUser(null);
  };

  const currentRole = normalizeRole(user?.role);

  return (
    <AuthContext.Provider
      value={{
        user,
        role: currentRole,
        isLoading,
        login,
        switchRole,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};
