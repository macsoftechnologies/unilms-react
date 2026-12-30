import api from './api';

export const staffAttendanceService = {
  // Self-service
  getMyAttendance: (params) => api.get('/hr/attendance/me', { params }),

  // Shifts
  listShifts: () => api.get('/hr/attendance/shifts'),
  createShift: (data) => api.post('/hr/attendance/shifts', data),
  updateShift: (id, data) => api.patch(`/hr/attendance/shifts/${id}`, data),
  deleteShift: (id) => api.delete(`/hr/attendance/shifts/${id}`),
  assignStaffMeta: (staffId, data) => api.patch(`/hr/attendance/staff/${staffId}/assign`, data),

  // Devices
  listDevices: () => api.get('/hr/attendance/devices'),
  createDevice: (data) => api.post('/hr/attendance/devices', data),
  toggleDevice: (id, isActive) => api.patch(`/hr/attendance/devices/${id}`, { isActive }),
  deleteDevice: (id) => api.delete(`/hr/attendance/devices/${id}`),

  // CSV mapping & import
  getCsvMapping: () => api.get('/hr/attendance/csv-mapping'),
  saveCsvMapping: (data) => api.put('/hr/attendance/csv-mapping', data),
  validateImport: (file, mapping) => {
    const fd = new FormData();
    fd.append('file', file);
    if (mapping) fd.append('mapping', JSON.stringify(mapping));
    return api.post('/hr/attendance/import/validate', fd);
  },
  commitImport: (file, mapping) => {
    const fd = new FormData();
    fd.append('file', file);
    if (mapping) fd.append('mapping', JSON.stringify(mapping));
    return api.post('/hr/attendance/import/commit', fd);
  },

  // Muster & overrides
  getMuster: (params) => api.get('/hr/attendance/muster', { params }),
  rebuildRange: (from, to) => api.post('/hr/attendance/rebuild', { from, to }),
  overrideDaily: (id, data) => api.patch(`/hr/attendance/daily/${id}`, data),
  getLateComers: (params) => api.get('/hr/attendance/late-comers', { params }),
  exportMuster: async (params) => {
    const token = localStorage.getItem('unilms_token');
    const tenantCode = localStorage.getItem('unilms_tenant_code');
    const qs = new URLSearchParams(params || {}).toString();
    const base = import.meta.env.VITE_API_URL || 'http://localhost:3000/api/v1';
    const resp = await fetch(`${base}/hr/attendance/muster/export?${qs}`, {
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(tenantCode ? { 'X-Tenant-Code': tenantCode } : {}),
      },
    });
    if (!resp.ok) throw new Error('Export failed.');
    const blob = await resp.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `staff-muster-${params?.year || ''}-${params?.month || ''}.${params?.format || 'xlsx'}`;
    a.click();
    URL.revokeObjectURL(url);
  },
};
