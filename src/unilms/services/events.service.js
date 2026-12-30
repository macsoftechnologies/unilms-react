import api from './api';

export const eventsService = {
  getAll: (params = {}) => api.get('/events', { params }),
  getSummary: (year) => api.get('/events/summary', { params: year ? { year } : {} }),
  getStudentActivities: (studentId) => api.get(`/events/student/${studentId}`),
  getOne: (id) => api.get(`/events/${id}`),
  create: (payload) => api.post('/events', payload),
  update: (id, payload) => api.put(`/events/${id}`, payload),
  remove: (id) => api.delete(`/events/${id}`),
  addParticipants: (id, payload) => api.post(`/events/${id}/participants`, payload),
  removeParticipant: (id, participantId) => api.delete(`/events/${id}/participants/${participantId}`),
  approve: (id) => api.patch(`/events/${id}/approve`),
};
