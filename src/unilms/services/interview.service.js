import apiClient from './api';

class InterviewService {
  async getMyProfile() {
    const res = await apiClient.get('/interview/me/profile');
    return res.data || res;
  }

  async createSession(payload) {
    const res = await apiClient.post('/interview/sessions', payload);
    return res.data || res;
  }

  async getSessionQuestion(sessionId, n) {
    const res = await apiClient.get(`/interview/sessions/${sessionId}/question/${n}`);
    return res.data || res;
  }

  async submitAnswer(sessionId, payload) {
    const res = await apiClient.post(`/interview/sessions/${sessionId}/answers`, payload);
    return res.data || res;
  }

  async rateAnswer(sessionId, questionId, selfRating) {
    const res = await apiClient.patch(`/interview/sessions/${sessionId}/answers/${questionId}/rating`, {
      selfRating,
    });
    return res.data || res;
  }

  async completeSession(sessionId) {
    const res = await apiClient.post(`/interview/sessions/${sessionId}/complete`, {});
    return res.data || res;
  }

  async abandonSession(sessionId) {
    const res = await apiClient.post(`/interview/sessions/${sessionId}/abandon`, {});
    return res.data || res;
  }

  async getResult(sessionId) {
    const res = await apiClient.get(`/interview/sessions/${sessionId}/result`);
    return res.data || res;
  }

  async getMySessions() {
    const res = await apiClient.get('/interview/me/sessions');
    return res.data || res;
  }

  async getDomains() {
    const res = await apiClient.get('/interview/domains');
    return res.data || res;
  }

  async saveDomains(domains) {
    const res = await apiClient.put('/interview/domains', { domains });
    return res.data || res;
  }

  async listQuestions(params = {}) {
    const res = await apiClient.get('/interview/questions', { params });
    return res.data || res;
  }

  async createQuestion(payload) {
    const res = await apiClient.post('/interview/questions', payload);
    return res.data || res;
  }

  async updateQuestion(id, payload) {
    const res = await apiClient.put(`/interview/questions/${id}`, payload);
    return res.data || res;
  }

  async toggleQuestionActive(id, isActive) {
    const res = await apiClient.patch(`/interview/questions/${id}/active`, { isActive });
    return res.data || res;
  }

  async importCsv(csvText, partial = false) {
    const res = await apiClient.post(`/interview/questions/import${partial ? '?partial=true' : ''}`, { csvText });
    return res.data || res;
  }

  async getBatchReport(cohortId) {
    const res = await apiClient.get('/interview/reports/batch', {
      params: cohortId ? { cohortId } : {},
    });
    return res.data || res;
  }
}

export const interviewService = new InterviewService();
export default interviewService;
