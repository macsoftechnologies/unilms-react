import apiClient from './api';

class PlacementsService {
  // --- SETTINGS ---
  async getSettings() {
    try {
      const res = await apiClient.get('/placements/settings');
      return res.data || res;
    } catch {
      return { oneOfferRule: true };
    }
  }

  async updateSettings(data) {
    const res = await apiClient.patch('/placements/settings', data);
    return res.data || res;
  }

  // --- COMPANIES ---
  async getCompanies() {
    try {
      const res = await apiClient.get('/placements/companies');
      return Array.isArray(res.data) ? res.data : (Array.isArray(res) ? res : []);
    } catch (e) {
      console.warn('Backend companies fetch failed:', e.message);
      return [];
    }
  }

  async createCompany(data) {
    const res = await apiClient.post('/placements/companies', data);
    return res.data || res;
  }

  async updateCompany(id, data) {
    const res = await apiClient.patch(`/placements/companies/${id}`, data);
    return res.data || res;
  }

  async deleteCompany(id) {
    const res = await apiClient.delete(`/placements/companies/${id}`);
    return res.data || res;
  }

  // --- RECRUITMENT DRIVES ---
  async getDrives() {
    try {
      const res = await apiClient.get('/placements/drives');
      return Array.isArray(res.data) ? res.data : (Array.isArray(res) ? res : []);
    } catch (e) {
      console.warn('Backend drives fetch failed:', e.message);
      return [];
    }
  }

  async createDrive(data) {
    const res = await apiClient.post('/placements/drives', data);
    return res.data || res;
  }

  async updateDrive(id, data) {
    const res = await apiClient.patch(`/placements/drives/${id}`, data);
    return res.data || res;
  }

  async deleteDrive(id) {
    const res = await apiClient.delete(`/placements/drives/${id}`);
    return res.data || res;
  }

  // --- CANDIDATE APPLICATIONS ---
  async getApplications(driveIdOrParams) {
    try {
      const params =
        driveIdOrParams && typeof driveIdOrParams === 'object'
          ? driveIdOrParams
          : driveIdOrParams
          ? { driveId: driveIdOrParams }
          : {};
      const res = await apiClient.get('/placements/applications', { params });
      return res?.data?.data || res?.data || res || [];
    } catch (e) {
      console.warn('Backend applications fetch failed:', e.message);
      return [];
    }
  }

  async createApplication(data) {
    const res = await apiClient.post('/placements/applications', data);
    return res.data || res;
  }

  async updateApplicationStage(id, data) {
    const res = await apiClient.patch(`/placements/applications/${id}`, data);
    return res.data || res;
  }

  async respondToOfferById(offerId, decision) {
    const res = await apiClient.patch(`/placements/offers/${offerId}/respond`, { decision });
    return res.data || res;
  }

  async respondToOffer(id, decision) {
    const res = await apiClient.patch(`/placements/applications/${id}/respond`, { decision });
    return res.data || res;
  }

  async exportShortlist(driveId) {
    const res = await apiClient.get(`/placements/drives/${driveId}/export-shortlist`, {
      responseType: 'blob',
    });
    const blobUrl = window.URL.createObjectURL(new Blob([res.data], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = blobUrl;
    link.setAttribute('download', `shortlist-${driveId}.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(blobUrl);
  }

  async deleteApplication(id) {
    const res = await apiClient.delete(`/placements/applications/${id}`);
    return res.data || res;
  }

  // --- JOB OFFERS ---
  async getOffers() {
    try {
      const res = await apiClient.get('/placements/offers');
      return Array.isArray(res.data) ? res.data : (Array.isArray(res) ? res : []);
    } catch (e) {
      console.warn('Backend offers fetch failed:', e.message);
      return [];
    }
  }

  async createOffer(data) {
    const res = await apiClient.post('/placements/offers', data);
    return res.data || res;
  }

  async updateOffer(id, data) {
    const res = await apiClient.patch(`/placements/offers/${id}`, data);
    return res.data || res;
  }

  async deleteOffer(id) {
    const res = await apiClient.delete(`/placements/offers/${id}`);
    return res.data || res;
  }

  // --- INTERNSHIPS ---
  async getInternships() {
    try {
      const res = await apiClient.get('/placements/internships');
      return Array.isArray(res.data) ? res.data : (Array.isArray(res) ? res : []);
    } catch (e) {
      console.warn('Backend internships fetch failed:', e.message);
      return [];
    }
  }

  async createInternship(data) {
    const res = await apiClient.post('/placements/internships', data);
    return res.data || res;
  }

  async updateInternship(id, data) {
    const res = await apiClient.patch(`/placements/internships/${id}`, data);
    return res.data || res;
  }

  async deleteInternship(id) {
    const res = await apiClient.delete(`/placements/internships/${id}`);
    return res.data || res;
  }

  async applyForInternship(postingId, body) {
    const payload = typeof body === 'string' ? { remarks: body } : body || {};
    const res = await apiClient.post(`/placements/internships/${postingId}/apply`, payload);
    return res.data || res;
  }

  async getInternshipWorkspace(applicationId) {
    const res = await apiClient.get('/placements/internships/workspace', {
      params: applicationId ? { applicationId } : {},
    });
    return res.data || res;
  }

  async submitInternshipMilestone(milestoneId, { fileId, note }) {
    const res = await apiClient.post(`/placements/internships/milestones/${milestoneId}/submit`, { fileId, note });
    return res.data || res;
  }

  // --- Internship applications (TPO / mentor) ---
  async getInternshipMentors() {
    const res = await apiClient.get('/placements/internships/mentors');
    return res.data || res;
  }

  async getInternshipApplications(params = {}) {
    const res = await apiClient.get('/placements/internships/applications', { params });
    return res?.data?.data || res?.data || res;
  }

  async updateInternshipApplication(id, data) {
    const res = await apiClient.patch(`/placements/internships/applications/${id}`, data);
    return res.data || res;
  }

  async createInternshipMilestone(postingId, data) {
    const res = await apiClient.post(`/placements/internships/${postingId}/milestones`, data);
    return res.data || res;
  }

  async updateInternshipMilestone(milestoneId, data) {
    const res = await apiClient.patch(`/placements/internships/milestones/${milestoneId}`, data);
    return res.data || res;
  }

  async deleteInternshipMilestone(milestoneId) {
    const res = await apiClient.delete(`/placements/internships/milestones/${milestoneId}`);
    return res.data || res;
  }

  async reviewInternshipSubmission(submissionId, { score, feedback, decision }) {
    const res = await apiClient.patch(`/placements/internships/submissions/${submissionId}/review`, {
      score,
      feedback,
      ...(decision ? { decision } : {}),
    });
    return res.data || res;
  }

  async addInternshipWeeklyLog(applicationId, payload) {
    const res = await apiClient.post(`/placements/internships/applications/${applicationId}/weekly-log`, payload);
    return res.data || res;
  }

  async submitInternshipFinalReport(applicationId, payload) {
    const res = await apiClient.post(`/placements/internships/applications/${applicationId}/final-report`, payload);
    return res.data || res;
  }

  async gradeFinalInternship(applicationId, payload) {
    const res = await apiClient.patch(`/placements/internships/applications/${applicationId}/final-grade`, payload);
    return res.data || res;
  }

  async completeInternship(applicationId, payload = {}) {
    const res = await apiClient.post(`/placements/internships/applications/${applicationId}/complete`, payload);
    return res.data || res;
  }

  async createSupervisorLink(applicationId, data) {
    const res = await apiClient.post(`/placements/internships/applications/${applicationId}/supervisor-token`, data);
    return res.data || res;
  }

  async revokeSupervisorLink(tokenId) {
    const res = await apiClient.patch(`/placements/internships/supervisor-tokens/${tokenId}/revoke`);
    return res.data || res;
  }

  // --- Internships (student) ---
  async getMyInternshipApplications() {
    const res = await apiClient.get('/placements/internships/my-applications');
    return res.data || res;
  }

  async respondToInternship(id, decision, extra = {}) {
    const payload = typeof decision === 'object' ? decision : { decision, ...extra };
    const res = await apiClient.patch(`/placements/internships/applications/${id}/respond`, payload);
    return res.data || res;
  }

  async getSupervisorPortal(token) {
    const res = await apiClient.get(`/placements/supervisor/portal?token=${encodeURIComponent(token)}`);
    return res.data || res;
  }

  async scoreMilestoneAsSupervisor(token, submissionId, { score, feedback, decision }) {
    const res = await apiClient.patch(
      `/placements/supervisor/milestones/${submissionId}?token=${encodeURIComponent(token)}`,
      { score, feedback, ...(decision ? { decision } : {}) },
    );
    return res.data || res;
  }

  async submitSupervisorFinalEval(token, payload) {
    const res = await apiClient.post(
      `/placements/supervisor/final-eval?token=${encodeURIComponent(token)}`,
      payload,
    );
    return res.data || res;
  }
}

export const placementsService = new PlacementsService();
export default placementsService;
