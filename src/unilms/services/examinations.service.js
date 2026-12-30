import apiClient from './api';

class ExaminationsService {
  async getExams() {
    try {
      const res = await apiClient.get('/examinations');
      return res.data || res;
    } catch (e) {
      console.warn('Backend exams fetch failed:', e.message);
      return [];
    }
  }

  async createExam(data) {
    const res = await apiClient.post('/examinations', data);
    return res.data || res;
  }

  async updateExam(id, data) {
    const res = await apiClient.patch(`/examinations/${id}`, data);
    return res.data || res;
  }

  async deleteExam(id) {
    const res = await apiClient.delete(`/examinations/${id}`);
    return res.data || res;
  }

  async publishResults(examId, published = true, publishDate) {
    const res = await apiClient.post(`/examinations/${examId}/publish-results`, {
      published,
      ...(publishDate ? { publishDate } : {}),
    });
    return res.data || res;
  }

  async getSchedules(examId) {
    try {
      const res = await apiClient.get('/examinations/schedules', { params: examId ? { examId } : {} });
      return res.data || res;
    } catch (e) {
      console.warn('Backend exam schedules fetch failed:', e.message);
      return [];
    }
  }

  async createSchedule(data) {
    const res = await apiClient.post('/examinations/schedules', data);
    return res.data || res;
  }

  async updateSchedule(id, data) {
    const res = await apiClient.patch(`/examinations/schedules/${id}`, data);
    return res.data || res;
  }

  async deleteSchedule(id) {
    const res = await apiClient.delete(`/examinations/schedules/${id}`);
    return res.data || res;
  }

  async getMarks(scheduleId) {
    try {
      const res = await apiClient.get(`/examinations/schedules/${scheduleId}/marks`);
      return res.data || res;
    } catch (e) {
      console.warn('Backend exam marks fetch failed:', e.message);
      return [];
    }
  }

  async saveMarks(scheduleId, marks) {
    const res = await apiClient.post(`/examinations/schedules/${scheduleId}/marks`, { marks });
    return res.data || res;
  }

  async getHallTicket(studentId, examId) {
    try {
      const res = await apiClient.get('/examinations/hall-ticket', { params: { studentId, examId } });
      return res.data || res;
    } catch (e) {
      console.warn('Backend hall ticket fetch failed:', e.message);
      return null;
    }
  }

  async getHallTicketAttendanceSummary() {
    try {
      const res = await apiClient.get('/examinations/hall-tickets/attendance-summary');
      return res.data || res || {};
    } catch (e) {
      console.warn('Backend hall ticket attendance summary failed:', e.message);
      return {};
    }
  }

  async getReports(examId) {
    try {
      const res = await apiClient.get('/examinations/reports', { params: examId ? { examId } : {} });
      return res.data || res;
    } catch (e) {
      if (e?.response?.status === 403) throw e;
      console.warn('Backend examination reports fetch failed:', e.message);
      return null;
    }
  }

  // --- ACADEMIC BACKLOGS & ARREARS ---
  async getBacklogs(params = {}) {
    try {
      const res = await apiClient.get('/examinations/backlogs', { params });
      const payload = res?.data ?? res;
      if (payload && Array.isArray(payload.items)) return payload;
      return Array.isArray(payload) ? payload : [];
    } catch (e) {
      console.warn('Backend backlogs fetch failed:', e.message);
      return [];
    }
  }

  async getApplications(params = {}) {
    const res = await apiClient.get('/examinations/applications', { params });
    const payload = res?.data ?? res;
    if (payload && Array.isArray(payload.items)) return payload;
    return Array.isArray(payload) ? payload : [];
  }

  async createApplication(data) {
    const res = await apiClient.post('/examinations/applications', data);
    return res.data || res;
  }

  async toggleApplicationFee(id, data = {}) {
    const res = await apiClient.patch(`/examinations/applications/${id}/fee`, data);
    return res.data || res;
  }

  async decideApplication(id, data) {
    const res = await apiClient.patch(`/examinations/applications/${id}/decide`, data);
    return res.data || res;
  }

  async createBacklog(data) {
    const res = await apiClient.post('/examinations/backlogs', data);
    return res.data || res;
  }

  async updateBacklog(id, data) {
    const res = await apiClient.patch(`/examinations/backlogs/${id}`, data);
    return res.data || res;
  }

  async deleteBacklog(id) {
    const res = await apiClient.delete(`/examinations/backlogs/${id}`);
    return res.data || res;
  }
}

export const examinationsService = new ExaminationsService();
export default examinationsService;
