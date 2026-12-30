import apiClient from './api';

export const systemsService = {
  getUsers: async (params = {}) => {
    const res = await apiClient.get('/auth/users', { params });
    const payload = res?.data?.data ?? res?.data ?? res;
    if (payload && Array.isArray(payload.items)) return payload;
    return Array.isArray(payload) ? payload : [];
  },

  createUser: async (data) => {
    const res = await apiClient.post('/auth/users', data);
    return res?.data?.data || res?.data || res;
  },

  updateUser: async (id, data) => {
    const res = await apiClient.put(`/auth/users/${id}`, data);
    return res?.data?.data || res?.data || res;
  },

  deleteUser: async (id) => {
    const res = await apiClient.delete(`/auth/users/${id}`);
    return res?.data?.data || res?.data || res;
  },

  getAccessGroups: async () => {
    const res = await apiClient.get('/auth/access-groups');
    return Array.isArray(res) ? res : (res?.data?.data || res?.data || []);
  },

  getAuditLogSummary: async (params = {}) => {
    const res = await apiClient.get('/auth/audit-logs/summary', { params });
    return res?.data?.data || res?.data || res;
  },

  getAuditLogs: async (params = {}) => {
    const res = await apiClient.get('/auth/audit-logs', { params });
    return res?.data?.data || res?.data || res;
  }
};
