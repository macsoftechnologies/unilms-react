import api from './api';

export const surveysService = {
  getAll: (params = {}) => api.get('/surveys', { params }),
  getOne: (id) => api.get(`/surveys/${id}`),
  create: (payload) => api.post('/surveys', payload),
  update: (id, payload) => api.put(`/surveys/${id}`, payload),
  remove: (id) => api.delete(`/surveys/${id}`),
  open: (id) => api.post(`/surveys/${id}/open`),
  close: (id) => api.post(`/surveys/${id}/close`),
  createToken: (id, payload) => api.post(`/surveys/${id}/tokens`, payload),
  getAnalysis: (id) => api.get(`/surveys/${id}/analysis`),
  saveActionTaken: (id, actionTaken) => api.put(`/surveys/${id}/action-taken`, { actionTaken }),
  getMySurveys: () => api.get('/surveys/my'),
  submitResponse: (id, payload) => api.post(`/surveys/${id}/responses`, payload),
  getExternalSurvey: (token) => api.get(`/surveys/external/${token}`),
  submitExternalResponse: (token, payload) => api.post(`/surveys/external/${token}/responses`, payload),
};
