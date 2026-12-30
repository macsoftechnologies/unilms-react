import api from './api';

export const alumniService = {
  getAll: (params = {}) => api.get('/alumni', { params }),
  getProgression: (passingYear) => api.get('/alumni/progression', { params: passingYear ? { passingYear } : {} }),
  getContributions: (params = {}) => api.get('/alumni/contributions', { params }),
  createContribution: (payload) => api.post('/alumni/contributions', payload),
  deleteContribution: (id) => api.delete(`/alumni/contributions/${id}`),
  getMyProfile: () => api.get('/alumni/me'),
  updateMyProfile: (payload) => api.put('/alumni/me', payload),
};
