import apiClient from './api';

const _cachedSelfService = new Map();

function getActiveStudentScopeKey(studentId) {
  if (studentId) return String(studentId);
  try {
    const raw = localStorage.getItem('unilms_user');
    if (raw) {
      const u = JSON.parse(raw);
      if (u?.studentId) return String(u.studentId);
      if (u?.id) return String(u.id);
    }
  } catch (e) { console.debug('students cache skipped:', e?.message); }
  return 'anon';
}

class StudentsService {
  clearCache() {
    _cachedSelfService.clear();
    try {
      Object.keys(sessionStorage)
        .filter((k) => k.startsWith('unilms_swr_self_service'))
        .forEach((k) => sessionStorage.removeItem(k));
    } catch (e) { console.debug('students cache skipped:', e?.message); }
  }

  getCachedSelfServiceSummary(studentId) {
    const scopeKey = getActiveStudentScopeKey(studentId);
    if (_cachedSelfService.has(scopeKey)) return _cachedSelfService.get(scopeKey);
    try {
      const stored = sessionStorage.getItem(`unilms_swr_self_service_${scopeKey}`);
      if (stored) {
        const parsed = JSON.parse(stored);
        _cachedSelfService.set(scopeKey, parsed);
        return parsed;
      }
    } catch (e) { console.debug('students cache skipped:', e?.message); }
    return null;
  }
  async getStudents(query = {}) {
    try {
      const res = await apiClient.get('/students', { params: query });
      return res.data || res;
    } catch (e) {
      console.warn('Backend students fetch failed:', e.message);
      return [];
    }
  }

  async lookupStudents(query = {}) {
    try {
      const res = await apiClient.get('/students/lookup', { params: query });
      return res.data || res;
    } catch (e) {
      console.warn('Backend students lookup failed:', e.message);
      return [];
    }
  }

  async getStudentById(id) {
    const res = await apiClient.get(`/students/${id}`);
    return res.data || res;
  }

  async getStudentAttendance(id) {
    const res = await apiClient.get(`/students/${id}/attendance`);
    return res.data || res;
  }

  async createStudent(data) {
    const res = await apiClient.post('/students', data);
    return res.data || res;
  }

  async bulkImport(students) {
    const res = await apiClient.post('/students/bulk-import', { students });
    return res.data || res;
  }

  async updateStudent(id, data) {
    const res = await apiClient.put(`/students/${id}`, data);
    return res.data || res;
  }

  async deleteStudent(id) {
    const res = await apiClient.delete(`/students/${id}`);
    return res.data || res;
  }

  async getPromotionPreview(cohortIds = []) {
    const ids = Array.isArray(cohortIds) ? cohortIds.join(',') : String(cohortIds || '');
    const res = await apiClient.get('/students/promotion-preview', { params: { cohortIds: ids } });
    return res.data || res;
  }

  async bulkPromote(data) {
    const res = await apiClient.post('/students/bulk-promote', data);
    return res.data || res;
  }

  async getReadmitPreview(studentId, targetCohortId) {
    const res = await apiClient.get(`/students/${studentId}/readmit-preview`, {
      params: targetCohortId ? { targetCohortId } : undefined,
    });
    return res.data || res;
  }

  async readmitStudent(studentId, data) {
    const res = await apiClient.post(`/students/${studentId}/readmit`, data);
    return res.data || res;
  }

  // --- STUDENT PORTAL & DIGITAL ID ---
  async getSelfServiceSummary(studentId) {
    const scopeKey = getActiveStudentScopeKey(studentId);
    try {
      const res = await apiClient.get('/students/portal/self-service-summary', { params: { studentId } });
      const data = res.data || res;
      if (data) {
        _cachedSelfService.set(scopeKey, data);
        try {
          sessionStorage.setItem(`unilms_swr_self_service_${scopeKey}`, JSON.stringify(data));
        } catch (e) { console.debug('students cache skipped:', e?.message); }
      }
      return data;
    } catch (e) {
      console.warn('Self-service summary fetch failed, using cache:', e?.message);
      return this.getCachedSelfServiceSummary(studentId);
    }
  }

  async getDigitalId(studentId) {
    const res = await apiClient.get('/students/portal/digital-id', { params: { studentId } });
    return res.data || res;
  }

  async getCertificateRequests(paramsOrStudentId) {
    const params = typeof paramsOrStudentId === 'string' ? { studentId: paramsOrStudentId } : (paramsOrStudentId || {});
    const res = await apiClient.get('/students/portal/certificate-requests', { params });
    return res.data || res;
  }

  async createCertificateRequest(data) {
    const res = await apiClient.post('/students/portal/certificate-requests', data);
    return res.data || res;
  }

  async cancelCertificateRequest(id) {
    const res = await apiClient.patch(`/students/portal/certificate-requests/${id}/cancel`);
    return res.data || res;
  }

  async decideCertificateRequest(id, data) {
    const res = await apiClient.patch(`/students/portal/certificate-requests/${id}/decide`, data);
    return res.data || res;
  }

  async getComplaints(studentId) {
    const res = await apiClient.get('/students/portal/complaints', { params: { studentId } });
    return res.data || res;
  }

  async createComplaint(data) {
    const res = await apiClient.post('/students/portal/complaints', data);
    return res.data || res;
  }

  async updateComplaint(id, data) {
    const res = await apiClient.patch(`/students/portal/complaints/${id}`, data);
    return res.data || res;
  }

  async getFeedbacks(studentId) {
    const res = await apiClient.get('/students/portal/feedbacks', { params: { studentId } });
    return res.data || res;
  }

  async createFeedback(data) {
    const res = await apiClient.post('/students/portal/feedbacks', data);
    return res.data || res;
  }

  async getAcademicNotices() {
    const res = await apiClient.get('/students/portal/notices');
    return res.data || res;
  }

  async createAcademicNotice(data) {
    const res = await apiClient.post('/students/portal/notices', data);
    return res.data || res;
  }

  async updateAcademicNotice(id, data) {
    const res = await apiClient.patch(`/students/portal/notices/${id}`, data);
    return res.data || res;
  }

  async deleteAcademicNotice(id) {
    const res = await apiClient.delete(`/students/portal/notices/${id}`);
    return res.data || res;
  }

  async getExamRegistrations(studentId) {
    const res = await apiClient.get('/students/portal/exam-registrations', { params: { studentId } });
    return res.data || res;
  }

  async createExamRegistration(data) {
    const res = await apiClient.post('/students/portal/exam-registrations', data);
    return res.data || res;
  }

  async cancelExamRegistration(id) {
    const res = await apiClient.patch(`/students/portal/exam-registrations/${id}/cancel`);
    return res.data || res;
  }

  async getMyLeaves() {
    const res = await apiClient.get('/students/me/leaves');
    return res.data || res;
  }

  async createMyLeave(data) {
    const res = await apiClient.post('/students/me/leaves', data);
    return res.data || res;
  }

  async cancelMyLeave(id) {
    const res = await apiClient.patch(`/students/me/leaves/${id}/cancel`);
    return res.data || res;
  }

  async getMyTeachers() {
    const res = await apiClient.get('/students/me/teachers');
    return res.data || res;
  }

  // Signed-in student: study materials for their own subjects and section.
  async getMyMaterials() {
    const res = await apiClient.get('/students/me/materials');
    return res?.data !== undefined && !Array.isArray(res) ? res.data : res;
  }

  async getMyAssignments() {
    const { default: lmsStudentService } = await import('./lmsStudent.service');
    return lmsStudentService.getAssignments();
  }

  async getParents(studentIdOrParams) {
    const params =
      studentIdOrParams && typeof studentIdOrParams === 'object'
        ? studentIdOrParams
        : studentIdOrParams
        ? { studentId: studentIdOrParams }
        : undefined;
    const res = await apiClient.get('/students/parents', { params });
    return res.data || res;
  }

  async createParentForStudent(studentId, payload) {
    const res = await apiClient.post(`/students/${studentId}/parent`, payload);
    return res.data || res;
  }

  async resetStudentPassword(studentId) {
    const res = await apiClient.post(`/students/${studentId}/reset-password`, {});
    return res.data || res;
  }

  async resetParentPassword(parentId) {
    const res = await apiClient.post(`/students/parents/${parentId}/reset-password`, {});
    return res.data || res;
  }

  async getApaarStatusReport(params = {}) {
    const res = await apiClient.get('/students/apaar-status', { params });
    return res.data?.data || res.data || res;
  }
}

export const studentsService = new StudentsService();
export default studentsService;

