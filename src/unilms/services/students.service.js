import apiClient from './api';

let _cachedSelfService = null;
try {
  const stored = sessionStorage.getItem('unilms_swr_self_service');
  if (stored) _cachedSelfService = JSON.parse(stored);
} catch (e) {}

class StudentsService {
  getCachedSelfServiceSummary() {
    return _cachedSelfService;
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

  async getStudentById(id) {
    const res = await apiClient.get(`/students/${id}`);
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

  async bulkPromote(data) {
    const res = await apiClient.post('/students/bulk-promote', data);
    return res.data || res;
  }

  // --- STUDENT PORTAL & DIGITAL ID ---
  async getSelfServiceSummary(studentId) {
    try {
      const res = await apiClient.get('/students/portal/self-service-summary', { params: { studentId } });
      const data = res.data || res;
      if (data) {
        _cachedSelfService = data;
        try {
          sessionStorage.setItem('unilms_swr_self_service', JSON.stringify(data));
        } catch (e) {}
      }
      return data;
    } catch (e) {
      return _cachedSelfService || null;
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
}

export const studentsService = new StudentsService();
export default studentsService;

