import apiClient from './api';

// Course Studio API (platform creators, college authors, reviewers, Super Admin licences).
const unwrap = (res) => (res && res.data !== undefined && !Array.isArray(res) && res.success !== undefined ? res.data : res);

export const studioService = {
  listCourses: async (scope) => unwrap(await apiClient.get('/studio/courses', { params: scope ? { scope } : undefined })),
  getCourse: async (id) => unwrap(await apiClient.get(`/studio/courses/${id}`)),
  createCourse: async (data) => unwrap(await apiClient.post('/studio/courses', data)),
  updateCourse: async (id, data) => unwrap(await apiClient.put(`/studio/courses/${id}`, data)),
  deleteCourse: async (id) => unwrap(await apiClient.delete(`/studio/courses/${id}`)),

  addModule: async (courseId, data) => unwrap(await apiClient.post(`/studio/courses/${courseId}/modules`, data)),
  updateModule: async (moduleId, data) => unwrap(await apiClient.put(`/studio/modules/${moduleId}`, data)),
  deleteModule: async (moduleId) => unwrap(await apiClient.delete(`/studio/modules/${moduleId}`)),

  addLesson: async (moduleId, data) => unwrap(await apiClient.post(`/studio/modules/${moduleId}/lessons`, data)),
  updateLesson: async (lessonId, data) => unwrap(await apiClient.put(`/studio/lessons/${lessonId}`, data)),
  deleteLesson: async (lessonId) => unwrap(await apiClient.delete(`/studio/lessons/${lessonId}`)),
  reorder: async (courseId, modules) => unwrap(await apiClient.post(`/studio/courses/${courseId}/reorder`, { modules })),

  submit: async (id) => unwrap(await apiClient.post(`/studio/courses/${id}/submit`)),
  withdraw: async (id) => unwrap(await apiClient.post(`/studio/courses/${id}/withdraw`)),
  archive: async (id) => unwrap(await apiClient.post(`/studio/courses/${id}/archive`)),
  reopen: async (id, note) => unwrap(await apiClient.post(`/studio/courses/${id}/reopen`, { note })),
  // Draft copy of a published course; the live course stays published until the new version is approved.
  newVersion: async (id) => unwrap(await apiClient.post(`/studio/courses/${id}/new-version`)),
  analytics: async (id) => unwrap(await apiClient.get(`/studio/courses/${id}/analytics`)),

  reviewQueue: async () => unwrap(await apiClient.get('/studio/review-queue')),
  review: async (id, decision, note) => unwrap(await apiClient.post(`/studio/courses/${id}/review`, { decision, note })),

  colleges: async () => unwrap(await apiClient.get('/studio/colleges')),
  licences: async (id) => unwrap(await apiClient.get(`/studio/courses/${id}/licences`)),
  grantLicence: async (id, tenantId) => unwrap(await apiClient.post(`/studio/courses/${id}/licences`, { tenantId })),
  revokeLicence: async (licenceId) => unwrap(await apiClient.post(`/studio/licences/${licenceId}/revoke`)),
};

export const studioError = (e, fallback) => e?.response?.data?.message || e?.message || fallback;

export const STATUS_STYLE = {
  Draft: { bg: '#F1F5F9', fg: '#475569' },
  'In review': { bg: '#FEF3C7', fg: '#B45309' },
  'Changes requested': { bg: '#FEE2E2', fg: '#B91C1C' },
  Published: { bg: '#D1FAE5', fg: '#047857' },
  Archived: { bg: '#E2E8F0', fg: '#334155' },
};

export const fmtDuration = (sec) => {
  const s = Number(sec) || 0;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
};

export default studioService;
