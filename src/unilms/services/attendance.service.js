import apiClient from './api';

class AttendanceService {
  async getRecords(query = {}) {
    try {
      const res = await apiClient.get('/attendance/records', { params: query });
      return res.data || res;
    } catch (e) {
      console.warn('Backend attendance records fetch failed:', e.message);
      return [];
    }
  }

  async markBatch(data) {
    const res = await apiClient.post('/attendance/mark-batch', data);
    return res.data || res;
  }

  async getSummary(date) {
    try {
      const res = await apiClient.get('/attendance/summary', { params: date ? { date } : {} });
      return res.data || res;
    } catch (e) {
      console.warn('Backend attendance summary fetch failed:', e.message);
      return null;
    }
  }

  async getShortage(params = {}) {
    const res = await apiClient.get('/attendance/shortage', { params });
    return res.data || res;
  }

  async getPeriods(params = {}) {
    const res = await apiClient.get('/attendance/periods', { params });
    return res.data || res;
  }

  async correctPeriod(id, data) {
    const res = await apiClient.patch(`/attendance/periods/${id}`, data);
    return res.data || res;
  }

  async markOnDuty(data) {
    const res = await apiClient.post('/attendance/on-duty', data);
    return res.data || res;
  }

  async approveCondonation(data) {
    const res = await apiClient.post('/attendance/condonations', data);
    return res.data || res;
  }
}

export const attendanceService = new AttendanceService();
export default attendanceService;
