import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import apiClient from '../services/api';
import studentsService from '../services/students.service';
import lmsStudentService from '../services/lmsStudent.service';
import lmsService from '../services/lms.service';
import { useTenant } from './TenantContext';

function clearSessionCaches() {
  try {
    studentsService.clearCache?.();
    lmsStudentService.clearCache?.();
    lmsService.clearCache?.();
    Object.keys(sessionStorage)
      .filter((k) => k.startsWith('unilms_swr_'))
      .forEach((k) => sessionStorage.removeItem(k));
  } catch (e) {}
}

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const { tenant, selectTenantByCode } = useTenant();

  const [user, setUser] = useState(() => {
    try {
      const stored = localStorage.getItem('unilms_user');
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });

  const [token, setToken] = useState(() => localStorage.getItem('unilms_access_token') || null);
  const [loading, setLoading] = useState(false);

  const isAuthenticated = Boolean(user && token);
  const role = user?.role || null;

  const login = async ({ identifier, password, role: requestedRole, orgCode }) => {
    setLoading(true);

    try {
      const code = orgCode || tenant?.code || 'AIT';

      // 1. Super Admin login
      if (requestedRole === 'super_admin' || requestedRole === 'superadmin') {
        const res = await apiClient.post('/auth/superadmin/login', {
          email: identifier,
          password,
        });

        const authData = res.data || res;
        localStorage.removeItem('unilms_privileges');
        localStorage.removeItem('faculty_persona');
        localStorage.setItem('unilms_access_token', authData.accessToken);
        localStorage.setItem('unilms_user', JSON.stringify(authData.user));
        localStorage.setItem('org_user_role', 'super_admin');
        localStorage.setItem('user_role', 'super_admin');
        setUser(authData.user);
        setToken(authData.accessToken);
        return { success: true, user: authData.user };
      }

      // 1b. Platform content creator login (no institution)
      if (requestedRole === 'creator' && !orgCode) {
        const res = await apiClient.post('/auth/creator/login', { email: identifier, password });
        const authData = res.data || res;
        ['unilms_privileges', 'faculty_persona', 'unilms_refresh_token', 'unilms_tenant_code', 'active_org_code', 'unilms_access_groups'].forEach((k) =>
          localStorage.removeItem(k),
        );
        localStorage.setItem('unilms_access_token', authData.accessToken);
        localStorage.setItem('unilms_user', JSON.stringify(authData.user));
        localStorage.setItem('org_user_role', 'creator');
        localStorage.setItem('user_role', 'creator');
        localStorage.setItem('org_user_name', authData.user.name || '');
        localStorage.setItem('org_user_email', authData.user.email || '');
        setUser(authData.user);
        setToken(authData.accessToken);
        return { success: true, user: authData.user };
      }

      // 2. Institutional Login (Campus Admin, Faculty, Student, Parent)
      const res = await apiClient.post('/auth/login', {
        orgCode: code,
        identifier,
        password,
      });

      const authData = res.data || res;
      clearSessionCaches();
      localStorage.removeItem('unilms_privileges');
      localStorage.removeItem('faculty_persona');
      localStorage.setItem('unilms_access_token', authData.accessToken);
      localStorage.setItem('unilms_refresh_token', authData.refreshToken);
      localStorage.setItem('unilms_user', JSON.stringify(authData.user));
      localStorage.setItem('org_user_role', authData.user.role);
      localStorage.setItem('user_role', authData.user.role);
      localStorage.setItem('unilms_access_groups', JSON.stringify(authData.user.access_groups || []));
      localStorage.setItem('org_user_name', authData.user.name || '');
      localStorage.setItem('org_user_email', authData.user.email || '');
      localStorage.setItem('unilms_tenant_code', code);
      // Load the college's plan (LMS / OBE flags, branding) for this session.
      if (typeof selectTenantByCode === 'function') selectTenantByCode(code);
      localStorage.setItem('active_org_code', code);

      setUser(authData.user);
      setToken(authData.accessToken);

      return { success: true, user: authData.user };
    } catch (err) {
      console.error('Authentication Error:', err);
      const errorMsg =
        err.response?.data?.message ||
        err.response?.data?.error ||
        err.message ||
        'Authentication failed. Please verify your institution code, identifier, and password.';
      return { success: false, error: errorMsg };
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    const keysToRemove = [
      'unilms_access_token',
      'unilms_refresh_token',
      'unilms_user',
      'org_user_role',
      'user_role',
      'unilms_privileges',
      'faculty_persona',
      'org_user_name',
      'org_user_email',
      'unilms_tenant_code',
      'unilms_access_groups',
      'active_tab',
      'active_org_code',
    ];
    keysToRemove.forEach((k) => localStorage.removeItem(k));
    clearSessionCaches();
    setUser(null);
    setToken(null);
  };

  /**
   * Re-read what this user may do (permissions come from their access groups on the server).
   * Menus and buttons use this; the server checks the same permissions on every request.
   */
  const refreshAccess = useCallback(async () => {
    const current = (() => {
      try { return JSON.parse(localStorage.getItem('unilms_user') || 'null'); } catch { return null; }
    })();
    if (!current || current.role === 'super_admin' || current.role === 'creator') return null;
    try {
      const res = await apiClient.get('/auth/me/access');
      const access = res?.data && res.data.permissions ? res.data : res;
      if (!access || !Array.isArray(access.permissions)) return null;
      const merged = {
        ...current,
        role: access.role || current.role,
        is_org_admin: Boolean(access.is_org_admin),
        permissions: access.permissions,
        access_groups: access.access_groups || [],
        must_change_password: Boolean(access.must_change_password),
      };
      localStorage.setItem('unilms_user', JSON.stringify(merged));
      localStorage.setItem('org_user_role', merged.role);
      localStorage.setItem('user_role', merged.role);
      localStorage.setItem('unilms_access_groups', JSON.stringify(merged.access_groups));
      setUser(merged);
      return merged;
    } catch {
      return null;
    }
  }, []);

  const permissions = useMemo(() => new Set(Array.isArray(user?.permissions) ? user.permissions : []), [user]);
  const isOrgAdmin = Boolean(user?.role === 'super_admin' || user?.is_org_admin);

  /** True when the user holds at least one of the permissions (administrators hold all). */
  const hasPermission = useCallback(
    (perm) => {
      if (isOrgAdmin) return true;
      const list = Array.isArray(perm) ? perm : [perm];
      return list.some((p) => permissions.has(p));
    },
    [isOrgAdmin, permissions],
  );

  const hasRole = (requiredRoles) => {
    if (!role) return false;
    const normalizedRole = role.toLowerCase().trim();
    if (Array.isArray(requiredRoles)) {
      const normalizedReqs = requiredRoles.map((r) => r.toLowerCase().trim());
      return normalizedReqs.includes(normalizedRole);
    }
    return normalizedRole === requiredRoles.toLowerCase().trim();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        role,
        token,
        isAuthenticated,
        loading,
        login,
        logout,
        hasRole,
        hasPermission,
        isOrgAdmin,
        permissions,
        refreshAccess,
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

