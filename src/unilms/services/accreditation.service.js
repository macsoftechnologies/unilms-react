import api from './api';

export const accreditationService = {
  listFrameworks: () => api.get('/accreditation/frameworks'),
  loadFrameworks: () => api.post('/accreditation/frameworks/load'),
  getDashboard: (frameworkId, year) =>
    api.get('/accreditation/dashboard', { params: { frameworkId, year } }),
  getMetrics: (frameworkId, year, criterion) =>
    api.get('/accreditation/metrics', { params: { frameworkId, year, criterion: criterion || undefined } }),
  refreshMetric: (metricId, year) =>
    api.post(`/accreditation/metrics/${metricId}/refresh`, null, { params: { year } }),
  saveEvidence: (metricId, payload) =>
    api.put(`/accreditation/metrics/${metricId}/evidence`, payload),
  async downloadExport(type, year, format = 'xlsx') {
    // For blob downloads apiClient returns the full Axios response, so the file is in .data
    const res = await api.get(`/accreditation/export/${type}`, {
      params: { year, format },
      responseType: 'blob',
    });
    const blob = res?.data instanceof Blob ? res.data : new Blob([res?.data ?? res]);
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${type}-${year}.${format}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },
};
