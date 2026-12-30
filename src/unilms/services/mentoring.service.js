import api from './api';

export const mentoringService = {
  getAssignments: (params = {}) => api.get('/mentoring/assignments', { params }),
  bulkAssign: (payload) => api.post('/mentoring/assign', payload),
  unassign: (assignmentId) => api.delete(`/mentoring/assignments/${assignmentId}`),
  getMyMentees: (params = {}) => api.get('/mentoring/my-mentees', { params }),
  getAtRisk: (params = {}) => api.get('/mentoring/at-risk', { params }),
  getMeetings: (params = {}) => api.get('/mentoring/meetings', { params }),
  createMeeting: (payload) => api.post('/mentoring/meetings', payload),
  updateMeeting: (id, payload) => api.patch(`/mentoring/meetings/${id}`, payload),
  deleteMeeting: (id) => api.delete(`/mentoring/meetings/${id}`),
};
