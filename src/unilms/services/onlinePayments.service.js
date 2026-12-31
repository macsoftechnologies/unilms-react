import apiClient from './api';
import { downloadTableExport } from '../components/ListFilters';

const unwrap = (res) => (res && res.data !== undefined && !Array.isArray(res) && res.success !== undefined ? res.data : res);

// Version 1.1: online fee payments (each college's own Razorpay account) and SMS settings / log.
export const onlinePaymentsService = {
  // College Admin
  getSettings: async () => unwrap(await apiClient.get('/payments/online/settings')),
  saveSettings: async (data) => unwrap(await apiClient.put('/payments/online/settings', data)),
  testConnection: async (data) => unwrap(await apiClient.post('/payments/online/settings/test', data)),
  // Accountant
  list: async (params = {}) => unwrap(await apiClient.get('/payments/online', { params })),
  summary: async () => unwrap(await apiClient.get('/payments/online/summary')),
  checkStatus: async (id) => unwrap(await apiClient.post(`/payments/online/${id}/check-status`)),
  recordRefund: async (id, data) => unwrap(await apiClient.post(`/payments/online/${id}/refund`, data)),
  exportExcel: (params = {}) => downloadTableExport('/payments/online/export', params, 'online_payments.xlsx'),
  // Student / parent
  config: async () => unwrap(await apiClient.get('/payments/online/config')),
  createOrder: async (data) => unwrap(await apiClient.post('/payments/online/orders', data)),
  verify: async (data) => unwrap(await apiClient.post('/payments/online/verify', data)),
  mine: async (studentId) => unwrap(await apiClient.get('/payments/online/mine', { params: studentId ? { studentId } : {} })),
  myCheckStatus: async (id) => unwrap(await apiClient.post(`/payments/online/mine/${id}/check-status`)),
};

export const smsService = {
  getSettings: async () => unwrap(await apiClient.get('/sms/settings')),
  saveSettings: async (data) => unwrap(await apiClient.put('/sms/settings', data)),
  sendTest: async (data) => unwrap(await apiClient.post('/sms/test', data)),
  logs: async (params = {}) => unwrap(await apiClient.get('/sms/logs', { params })),
  exportExcel: (params = {}) => downloadTableExport('/sms/logs/export', params, 'sms_log.xlsx'),
};

export const ONLINE_STATUS = {
  CREATED: { label: 'Not completed', color: '#64748B', bg: '#F1F5F9' },
  PENDING: { label: 'Pending', color: '#B45309', bg: '#FFFBEB' },
  PROCESSING: { label: 'Processing', color: '#B45309', bg: '#FFFBEB' },
  PAID: { label: 'Paid', color: '#047857', bg: '#ECFDF5' },
  FAILED: { label: 'Failed', color: '#B91C1C', bg: '#FEF2F2' },
  NEEDS_REVIEW: { label: 'Needs review', color: '#7C2D12', bg: '#FFEDD5' },
  REFUNDED: { label: 'Refunded', color: '#1D4ED8', bg: '#EFF6FF' },
  PARTIALLY_REFUNDED: { label: 'Partly refunded', color: '#1D4ED8', bg: '#EFF6FF' },
};

export default onlinePaymentsService;
