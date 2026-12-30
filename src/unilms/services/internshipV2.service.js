import api from './api';

const BASE = import.meta.env.VITE_API_URL || 'http://localhost:3000/api/v1';

export const internshipV2Service = {
  // TPO
  getGradingSettings: () => api.get('/placements/internships/grading-settings'),
  saveGradingSettings: (data) => api.put('/placements/internships/grading-settings', data),
  listPostings: () => api.get('/placements/internships'),
  createPosting: (data) => api.post('/placements/internships/v2/postings', data),
  updatePosting: (id, data) => api.patch(`/placements/internships/v2/postings/${id}`, data),
  deletePosting: (id) => api.delete(`/placements/internships/v2/postings/${id}`),
  publishPosting: (id) => api.post(`/placements/internships/${id}/publish`),
  closePosting: (id) => api.post(`/placements/internships/${id}/close`),
  getRoadmap: (id) => api.get(`/placements/internships/${id}/roadmap`),
  saveRoadmap: (id, data) => api.put(`/placements/internships/${id}/roadmap`, data),

  listApplications: (params) => api.get('/placements/internships/v2/applications', { params }),
  shortlist: (id) => api.post(`/placements/internships/applications/${id}/shortlist`),
  reject: (id, reason) => api.post(`/placements/internships/applications/${id}/reject`, { reason }),
  offer: (id, data) => api.post(`/placements/internships/applications/${id}/offer`, data),
  inviteSupervisor: (id, data) => api.post(`/placements/internships/applications/${id}/supervisor-invite`, data),
  revokeSupervisorToken: (id) => api.patch(`/placements/internships/supervisor-tokens/${id}/revoke`),
  getPostingProgress: (id) => api.get(`/placements/internships/postings/${id}/progress`),
  getAuditQueue: () => api.get('/placements/internships/audit'),
  auditApplication: (id, data) => api.post(`/placements/internships/applications/${id}/audit`, data),
  issueCertificate: (id) => api.post(`/placements/internships/applications/${id}/certificate`),
  revokeCertificate: (id, reason) => api.post(`/placements/internships/applications/${id}/certificate/revoke`, { reason }),

  // Student
  getStudentPostings: () => api.get('/placements/internships/v2/student-postings'),
  apply: (postingId, data) => api.post(`/placements/internships/v2/${postingId}/apply`, data),
  withdraw: (appId) => api.post(`/placements/internships/applications/${appId}/withdraw`),
  respond: (appId, data) => api.post(`/placements/internships/applications/${appId}/respond`, data),
  getWorkspace: (appId) => api.get(`/placements/internships/applications/${appId}/workspace`),
  submitTask: (taskId, data) => api.post(`/placements/internships/tasks/${taskId}/submit`, data),
  startTimer: (taskId, applicationId) => api.post(`/placements/internships/tasks/${taskId}/timer/start`, { applicationId }),
  stopTimer: (taskId, applicationId) => api.post(`/placements/internships/tasks/${taskId}/timer/stop`, { applicationId }),
  addComment: (subId, message) => api.post(`/placements/internships/submissions/${subId}/comments`, { message }),
  upsertWeeklyLog: (appId, weekNo, data) => api.put(`/placements/internships/applications/${appId}/weekly-logs/${weekNo}`, data),
  submitMidSelfReview: (appId, review) => api.post(`/placements/internships/applications/${appId}/mid-self-review`, { review }),
  submitFinalReport: (appId, data) => api.post(`/placements/internships/applications/${appId}/v2/final-report`, data),

  // Mentor
  getMentees: () => api.get('/placements/internships/mentees'),
  getMentorWorkspace: (appId) => api.get(`/placements/internships/applications/${appId}/mentor-workspace`),
  mentorReview: (subId, data) => api.post(`/placements/internships/submissions/${subId}/mentor-review`, data),
  approveCompanyTask: (taskId) => api.post(`/placements/internships/tasks/${taskId}/approve`),
  rejectCompanyTask: (taskId, reason) => api.post(`/placements/internships/tasks/${taskId}/reject`, { reason }),
  decideMidGate: (appId, data) => api.post(`/placements/internships/applications/${appId}/mid-gate`, data),
  noteWeeklyLog: (logId, note) => api.patch(`/placements/internships/weekly-logs/${logId}/note`, { note }),
  submitRubric: (appId, data) => api.post(`/placements/internships/applications/${appId}/rubric`, data),

  // Supervisor (token-based)
  supervisorReq: async (method, path, token, body) => {
    let resp;
    try {
      resp = await fetch(`${BASE}/placements/supervisor${path}`, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'X-Supervisor-Token': token,
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
    } catch (e) {
      const err = new Error('Could not reach the server. Check your internet connection and try again.');
      err.network = true;
      throw err;
    }
    const json = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      const msg = Array.isArray(json?.message) ? json.message.join(', ') : json?.message;
      const err = new Error(msg || 'Supervisor request failed.');
      err.status = resp.status;
      throw err;
    }
    return json?.data ?? json;
  },

  // Public Certificate Verify
  verifyCertificate: async (code) => {
    const resp = await fetch(`${BASE}/public/certificates/verify?code=${encodeURIComponent(code)}`);
    const json = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(json?.message || 'Verification failed.');
    return json?.data ?? json;
  },
};
