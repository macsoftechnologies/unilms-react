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

  async getMyDepartments() {
    const res = await apiClient.get('/interview/me/departments');
    return res.data || res;
  }

  // College switch: may students practise other departments' questions?
  async getCollegeSettings() { const res = await apiClient.get('/interview/settings'); return res.data || res; }
  async saveCollegeSettings(payload) { const res = await apiClient.put('/interview/settings', payload); return res.data || res; }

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

  // Content creators: write questions and send them to departments
  async creatorContext() { const res = await apiClient.get('/interview/creator/context'); return res.data || res; }
  async creatorDepartments(tenantId) { const res = await apiClient.get(`/interview/creator/colleges/${tenantId}/departments`); return res.data || res; }
  async creatorList(params = {}) { const res = await apiClient.get('/interview/creator/questions', { params }); return res.data || res; }
  async creatorCreate(payload) { const res = await apiClient.post('/interview/creator/questions', payload); return res.data || res; }
  async creatorUpdate(id, payload) { const res = await apiClient.put(`/interview/creator/questions/${id}`, payload); return res.data || res; }
  async creatorSetActive(id, isActive) { const res = await apiClient.patch(`/interview/creator/questions/${id}/active`, { isActive }); return res.data || res; }
  async creatorImport(payload) { const res = await apiClient.post('/interview/creator/questions/import', payload); return res.data || res; }
  async creatorSaveDomains(domains) { const res = await apiClient.put('/interview/creator/domains', { domains }); return res.data || res; }
  async creatorTemplate() {
    const res = await apiClient.get('/interview/creator/questions/template.csv', { responseType: 'blob' });
    const blob = res instanceof Blob ? res : res.data;
    const url = URL.createObjectURL(blob instanceof Blob ? blob : new Blob([blob], { type: 'text/csv' }));
    const a = document.createElement('a'); a.href = url; a.download = 'interview_questions_template.csv'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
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
