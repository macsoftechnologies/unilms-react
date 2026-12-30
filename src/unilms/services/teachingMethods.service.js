import apiClient from './api';
import { downloadTableExport } from '../components/ListFilters';

const unwrap = (res) => (res && res.data !== undefined && !Array.isArray(res) && res.success !== undefined ? res.data : res);
const clean = (params = {}) => {
  const out = {};
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') out[k] = v;
  });
  return out;
};

// Teaching methods (Phase 1): the methods list, tagging classes, reports and the NAAC 2.3.1 export.
export const teachingMethodsService = {
  list: async (includeInactive = false) => unwrap(await apiClient.get('/academics/teaching-methods', { params: includeInactive ? { includeInactive: 'true' } : {} })),
  getSettings: async () => unwrap(await apiClient.get('/academics/teaching-methods/settings')),
  setSettings: async (enabled) => unwrap(await apiClient.put('/academics/teaching-methods/settings', { enabled })),
  create: async (data) => unwrap(await apiClient.post('/academics/teaching-methods', data)),
  update: async (id, data) => unwrap(await apiClient.put(`/academics/teaching-methods/${id}`, data)),
  reorder: async (ids) => unwrap(await apiClient.put('/academics/teaching-methods/reorder', { ids })),
  remove: async (id) => unwrap(await apiClient.delete(`/academics/teaching-methods/${id}`)),

  updateSessionTeaching: async (sessionId, data) => unwrap(await apiClient.patch(`/faculty/sessions/${sessionId}/teaching`, data)),
  mySummary: async () => unwrap(await apiClient.get('/faculty/teaching-methods/my-summary')),
  collegeSummary: async () => unwrap(await apiClient.get('/academics/teaching-methods/report/summary')),

  report: async (filters) => unwrap(await apiClient.get('/academics/teaching-methods/report', { params: clean(filters) })),
  reportSessions: async (filters) => unwrap(await apiClient.get('/academics/teaching-methods/report/sessions', { params: clean(filters) })),
  exportSessions: (filters) => downloadTableExport('/academics/teaching-methods/report/export', { ...clean(filters), format: 'xlsx' }, 'teaching_methods_sessions.xlsx'),
  exportNaacExcel: (filters) => downloadTableExport('/academics/teaching-methods/report/export', { ...clean(filters), format: 'naac' }, 'NAAC_2.3.1_student_centric_methods.xlsx'),
  // Opens the print-ready NAAC page; the browser's Print saves it as PDF (same as other UniLMS PDFs).
  printNaac: async (filters) => {
    const win = window.open('', '_blank');
    const res = await apiClient.get('/academics/teaching-methods/report/export', { params: { ...clean(filters), format: 'naac-pdf' }, responseType: 'blob' });
    const html = await new Blob([res.data]).text();
    if (!win) throw new Error('Allow pop-ups for this site to open the PDF view.');
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 300);
  },
};

export default teachingMethodsService;
