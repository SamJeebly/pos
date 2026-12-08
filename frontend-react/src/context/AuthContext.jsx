import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authApi } from '../api/endpoints';
import { BACKEND_ORIGIN, TOKEN_KEY, USER_KEY } from '../api/client';

const AuthContext = createContext(null);

function loadStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(loadStoredUser);
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY));

  const persistSession = useCallback((nextToken, nextUser) => {
    if (nextToken) {
      localStorage.setItem(TOKEN_KEY, nextToken);
      setToken(nextToken);
    }
    if (nextUser) {
      localStorage.setItem(USER_KEY, JSON.stringify(nextUser));
      setUser(nextUser);
    }
  }, []);

  const clearSession = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    setToken(null);
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    if (!localStorage.getItem(TOKEN_KEY)) return null;
    try {
      const fresh = await authApi.me();
      localStorage.setItem(USER_KEY, JSON.stringify(fresh));
      setUser(fresh);
      return fresh;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    if (token) {
      refreshUser();
    }
  }, [token, refreshUser]);

  const login = async (email, password) => {
    const data = await authApi.login({ email, password });
    persistSession(data.access_token, data.user);
    return data.user;
  };

  const register = async (payload) => {
    const data = await authApi.register(payload);
    persistSession(data.access_token, data.user);
    return data.user;
  };

  const logout = async () => {
    try {
      await authApi.logout();
    } catch {
      // Ignore network errors when clearing session
    } finally {
      clearSession();
    }
  };

  const updateUser = (updatedUser) => {
    localStorage.setItem(USER_KEY, JSON.stringify(updatedUser));
    setUser(updatedUser);
  };

  const isAuthenticated = Boolean(token && user);
  const isSuperAdmin = Boolean(user?.is_super_admin);

  const hasPermission = useCallback(
    (perm) => {
      if (!user) return false;
      if (user.is_super_admin) return true;
      return Array.isArray(user.permissions) && user.permissions.includes(perm);
    },
    [user]
  );

  const hasAnyPermission = useCallback(
    (perms = []) => {
      if (!perms || perms.length === 0) return true;
      return perms.some((p) => hasPermission(p));
    },
    [hasPermission]
  );

  const getAvatarUrl = (targetUser) => {
    if (!targetUser?.avatar_url) return null;
    return targetUser.avatar_url.startsWith('http')
      ? targetUser.avatar_url
      : `${BACKEND_ORIGIN}${targetUser.avatar_url}`;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated,
        isSuperAdmin,
        login,
        register,
        logout,
        refreshUser,
        updateUser,
        hasPermission,
        hasAnyPermission,
        getAvatarUrl,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
