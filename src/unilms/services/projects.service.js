import apiClient from './api';
import { downloadTableExport } from '../components/ListFilters';

const unwrap = (res) => (res && res.data !== undefined && !Array.isArray(res) && res.success !== undefined ? res.data : res);

// Teaching methods Phase 3: student projects.
export const projectsService = {
  // HOD / Principal / admin
  listCycles: async (params = {}) => unwrap(await apiClient.get('/academics/projects/cycles', { params })),
  createCycle: async (data) => unwrap(await apiClient.post('/academics/projects/cycles', data)),
  updateCycle: async (id, data) => unwrap(await apiClient.put(`/academics/projects/cycles/${id}`, data)),
  deleteCycle: async (id) => unwrap(await apiClient.delete(`/academics/projects/cycles/${id}`)),
  cycleStudents: async (id) => unwrap(await apiClient.get(`/academics/projects/cycles/${id}/students`)),
  access: async () => unwrap(await apiClient.get('/academics/projects/access')),
  staffOptions: async () => unwrap(await apiClient.get('/academics/projects/staff-options')),
  list: async (params = {}) => unwrap(await apiClient.get('/academics/projects', { params })),
  summary: async (cycleId) => unwrap(await apiClient.get('/academics/projects/summary', { params: cycleId ? { cycleId } : {} })),
  get: async (id) => unwrap(await apiClient.get(`/academics/projects/${id}`)),
  create: async (data) => unwrap(await apiClient.post('/academics/projects', data)),
  update: async (id, data) => unwrap(await apiClient.put(`/academics/projects/${id}`, data)),
  remove: async (id) => unwrap(await apiClient.delete(`/academics/projects/${id}`)),
  downloadMarksSheet: (cycleId, name) => downloadTableExport(`/academics/projects/cycles/${cycleId}/marks-sheet`, {}, `project_marks_${name || 'cycle'}.xlsx`),
  downloadNaac: (params = {}) => downloadTableExport('/academics/projects/naac-export', params, 'naac_student_projects.xlsx'),

  // Guide / panel
  mine: async () => unwrap(await apiClient.get('/faculty/projects')),
  decide: async (id, decision, comment) => unwrap(await apiClient.post(`/faculty/projects/${id}/decision`, { decision, comment })),
  respondRequest: async (id, accept, comment) => unwrap(await apiClient.post(`/faculty/projects/${id}/guide-request`, { accept, comment })),
  enterReviews: async (id, stageId, marks) => unwrap(await apiClient.post(`/faculty/projects/${id}/reviews`, { stageId, marks })),

  // Student
  myOverview: async () => unwrap(await apiClient.get('/students/portal/projects')),
  classmates: async (cycleId) => unwrap(await apiClient.get(`/students/portal/projects/cycles/${cycleId}/classmates`)),
  guides: async (cycleId) => unwrap(await apiClient.get(`/students/portal/projects/cycles/${cycleId}/guides`)),
  propose: async (data) => unwrap(await apiClient.post('/students/portal/projects', data)),
  editMine: async (id, data) => unwrap(await apiClient.patch(`/students/portal/projects/${id}`, data)),
  addDocument: async (id, data) => unwrap(await apiClient.post(`/students/portal/projects/${id}/documents`, data)),
  removeDocument: async (id, docId) => unwrap(await apiClient.delete(`/students/portal/projects/${id}/documents/${docId}`)),
};

export const PROJECT_TYPE_LABELS = {
  MINI: 'Mini project',
  MAJOR: 'Major project',
  CAPSTONE: 'Capstone project',
  COURSE: 'Course project',
  FIELD: 'Field study',
  DISSERTATION: 'Dissertation',
};

export const PROJECT_STATUS = {
  PROPOSED: { label: 'Waiting for approval', color: '#B45309', bg: '#FFFBEB' },
  CHANGES_REQUESTED: { label: 'Changes asked', color: '#B91C1C', bg: '#FEF2F2' },
  APPROVED: { label: 'Approved', color: '#047857', bg: '#ECFDF5' },
  COMPLETED: { label: 'Completed', color: '#1D4ED8', bg: '#EFF6FF' },
};

export const DOC_KIND_LABELS = {
  ABSTRACT: 'Abstract',
  REPORT: 'Report',
  PRESENTATION: 'Presentation',
  CODE_LINK: 'Code / link',
  OTHER: 'Other',
};

export default projectsService;
