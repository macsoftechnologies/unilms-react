import api from './api';

export const dpdpService = {
  getActiveNotice: () => api.get('/dpdp/notices/active'),
  listNotices: () => api.get('/dpdp/notices'),
  createNotice: (payload) => api.post('/dpdp/notices', payload),
  getDpoContact: () => api.get('/dpdp/dpo-contact'),
  updateDpoContact: (payload) => api.put('/dpdp/dpo-contact', payload),
  getMyConsent: () => api.get('/dpdp/consent/me'),
  recordConsent: (payload) => api.post('/dpdp/consent', payload),
  withdrawConsent: (payload) => api.post('/dpdp/consent/withdraw', payload),
  getMyRequests: () => api.get('/dpdp/requests/my'),
  createRequest: (payload) => api.post('/dpdp/requests', payload),
  listAllRequests: (params = {}) => api.get('/dpdp/requests', { params }),
  processRequest: (id, payload) => api.patch(`/dpdp/requests/${id}`, payload),
  getRetentionRules: () => api.get('/dpdp/retention-rules'),
  updateRetentionRules: (rules) => api.put('/dpdp/retention-rules', { rules }),
  runRetention: () => api.post('/dpdp/retention-rules/run'),
  listBreaches: () => api.get('/dpdp/breaches'),
  createBreach: (payload) => api.post('/dpdp/breaches', payload),
  updateBreach: (id, payload) => api.patch(`/dpdp/breaches/${id}`, payload),
  revealPii: (entity, id) => api.get('/dpdp/pii-reveal', { params: { entity, id } }),
};
