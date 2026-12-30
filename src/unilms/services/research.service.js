import api from './api';

export const researchService = {
  getMyResearch: (params = {}) => api.get('/research/me', { params }),
  createMyResearch: (payload) => api.post('/research/me', payload),
  updateMyResearch: (id, payload) => api.put(`/research/me/${id}`, payload),
  deleteMyResearch: (id) => api.delete(`/research/me/${id}`),
  getAll: (params = {}) => api.get('/research', { params }),
  getSummary: (year) => api.get('/research/summary', { params: year ? { year } : {} }),
  verify: (id, status, remarks) => api.patch(`/research/${id}/verify`, { status, remarks }),
};
