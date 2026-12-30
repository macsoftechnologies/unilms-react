import apiClient from './api';

class ElectivesService {
  async getTracks(params = {}) {
    const res = await apiClient.get('/academics/electives/tracks', { params });
    return res.data || res;
  }

  async upsertTrack(data) {
    const res = await apiClient.post('/academics/electives/tracks', data);
    return res.data || res;
  }

  async deleteTrack(id) {
    const res = await apiClient.delete(`/academics/electives/tracks/${id}`);
    return res.data || res;
  }

  async getStudentTracks(params = {}) {
    const res = await apiClient.get('/academics/electives/student-tracks', { params });
    return res.data || res;
  }

  async chooseTrack(data) {
    const res = await apiClient.post('/academics/electives/student-tracks', data);
    return res.data || res;
  }

  async decideStudentTrack(id, decision, reason) {
    const res = await apiClient.patch(`/academics/electives/student-tracks/${id}/decide`, { decision, reason });
    return res.data || res;
  }

  async getGroups(params = {}) {
    const res = await apiClient.get('/academics/electives/groups', { params });
    return res.data || res;
  }

  async upsertGroup(data) {
    const res = await apiClient.post('/academics/electives/groups', data);
    return res.data || res;
  }

  async deleteGroup(id) {
    const res = await apiClient.delete(`/academics/electives/groups/${id}`);
    return res.data || res;
  }

  async assignSubjectsToGroup(groupId, items) {
    const res = await apiClient.post(`/academics/electives/groups/${groupId}/subjects`, { items });
    return res.data || res;
  }

  async getWindows(params = {}) {
    const res = await apiClient.get('/academics/electives/windows', { params });
    return res.data || res;
  }

  async upsertWindow(data) {
    const res = await apiClient.post('/academics/electives/windows', data);
    return res.data || res;
  }

  async updateWindowStatus(id, status) {
    const res = await apiClient.patch(`/academics/electives/windows/${id}/status`, { status });
    return res.data || res;
  }

  async getPortalOptions(studentId) {
    const res = await apiClient.get('/academics/electives/portal-options', {
      params: studentId ? { studentId } : {},
    });
    return res.data || res;
  }

  async getRegistrations(params = {}) {
    const res = await apiClient.get('/academics/electives/registrations', { params });
    return res.data || res;
  }

  async registerSubject(data) {
    const res = await apiClient.post('/academics/electives/registrations', data);
    return res.data || res;
  }

  async withdrawRegistration(id, reason) {
    const res = await apiClient.post(`/academics/electives/registrations/${id}/withdraw`, { reason });
    return res.data || res;
  }

  async decideRegistration(id, decision, reason) {
    const res = await apiClient.patch(`/academics/electives/registrations/${id}/decide`, { decision, reason });
    return res.data || res;
  }

  async bulkAssign(data) {
    const res = await apiClient.post('/academics/electives/registrations/bulk', data);
    return res.data || res;
  }

  async getClasses(params = {}) {
    const res = await apiClient.get('/academics/electives/classes', { params });
    return res.data || res;
  }

  async formClasses(data) {
    const res = await apiClient.post('/academics/electives/classes/form', data);
    return res.data || res;
  }

  async assignClassTeaching(classId, data) {
    const res = await apiClient.post(`/academics/electives/classes/${classId}/assign`, data);
    return res.data || res;
  }
}

export const electivesService = new ElectivesService();
export default electivesService;
