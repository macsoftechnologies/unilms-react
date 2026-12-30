import apiClient from './api';

let _cachedStudyMaterials = null;
let _cachedSubjects = null;
try {
  const stored = sessionStorage.getItem('unilms_swr_study_materials');
  if (stored) _cachedStudyMaterials = JSON.parse(stored);
  const storedSubs = sessionStorage.getItem('unilms_swr_subjects');
  if (storedSubs) _cachedSubjects = JSON.parse(storedSubs);
} catch (e) { console.debug('academics cache skipped:', e?.message); }

class AcademicsService {
  getCachedStudyMaterials() {
    return _cachedStudyMaterials;
  }
  getCachedSubjects() {
    return _cachedSubjects;
  }
  // --- DEPARTMENTS ---
  async getDepartments() {
    try {
      const res = await apiClient.get('/academics/departments');
      return res.data || res;
    } catch (e) {
      console.warn('Backend departments fetch failed:', e.message);
      return [];
    }
  }

  async createDepartment(data) {
    const res = await apiClient.post('/academics/departments', data);
    return res.data || res;
  }

  async updateDepartment(id, data) {
    const res = await apiClient.put(`/academics/departments/${id}`, data);
    return res.data || res;
  }

  async deleteDepartment(id) {
    const res = await apiClient.delete(`/academics/departments/${id}`);
    return res.data || res;
  }

  // --- PROGRAMS ---
  async getPrograms() {
    try {
      const res = await apiClient.get('/academics/programs');
      return res.data || res;
    } catch (e) {
      console.warn('Backend programs fetch failed:', e.message);
      return [];
    }
  }

  async createProgram(data) {
    const res = await apiClient.post('/academics/programs', data);
    return res.data || res;
  }

  async updateProgram(id, data) {
    const res = await apiClient.put(`/academics/programs/${id}`, data);
    return res.data || res;
  }

  async getRollover(from, to) {
    const res = await apiClient.get('/academics/rollover', { params: { from, to } });
    return res.data || res;
  }

  async rolloverCopyFees(payload) {
    const res = await apiClient.post('/academics/rollover/copy-fees', payload);
    return res.data || res;
  }

  async rolloverActivate(to) {
    const res = await apiClient.post('/academics/rollover/activate', { to });
    return res.data || res;
  }

  async saveProgramIntakes(id, intakes) {
    const res = await apiClient.put(`/academics/programs/${id}/intakes`, { intakes });
    return res.data || res;
  }

  async deleteProgram(id) {
    const res = await apiClient.delete(`/academics/programs/${id}`);
    return res.data || res;
  }

  // --- ACADEMIC YEARS ---
  async getAcademicYears() {
    const res = await apiClient.get('/academics/academic-years');
    return res.data || res;
  }

  async createAcademicYear(data) {
    const res = await apiClient.post('/academics/academic-years', data);
    return res.data || res;
  }

  async updateAcademicYear(id, data) {
    const res = await apiClient.put(`/academics/academic-years/${id}`, data);
    return res.data || res;
  }

  async deleteAcademicYear(id) {
    const res = await apiClient.delete(`/academics/academic-years/${id}`);
    return res.data || res;
  }

  // --- SEMESTERS ---
  async getSemesters() {
    try {
      const res = await apiClient.get('/academics/semesters');
      return res.data || res;
    } catch (e) {
      console.warn('Backend semesters fetch failed:', e.message);
      return [];
    }
  }

  async createSemester(data) {
    const res = await apiClient.post('/academics/semesters', data);
    return res.data || res;
  }

  async updateSemester(id, data) {
    const res = await apiClient.put(`/academics/semesters/${id}`, data);
    return res.data || res;
  }

  async deleteSemester(id) {
    const res = await apiClient.delete(`/academics/semesters/${id}`);
    return res.data || res;
  }

  // --- COHORTS & SECTIONS ---
  async getCohorts() {
    try {
      const res = await apiClient.get('/academics/cohorts');
      return res.data || res;
    } catch (e) {
      console.warn('Backend cohorts fetch failed:', e.message);
      return [];
    }
  }

  async createCohort(data) {
    const res = await apiClient.post('/academics/cohorts', data);
    return res.data || res;
  }

  async updateCohort(id, data) {
    const res = await apiClient.put(`/academics/cohorts/${id}`, data);
    return res.data || res;
  }

  async deleteCohort(id) {
    const res = await apiClient.delete(`/academics/cohorts/${id}`);
    return res.data || res;
  }

  // --- SECTIONS ---
  async getSections() {
    try {
      const res = await apiClient.get('/academics/sections');
      return res.data || res;
    } catch (e) {
      console.warn('Backend sections fetch failed:', e.message);
      return [];
    }
  }

  async createSection(data) {
    const res = await apiClient.post('/academics/sections', data);
    return res.data || res;
  }

  async updateSection(id, data) {
    const res = await apiClient.put(`/academics/sections/${id}`, data);
    return res.data || res;
  }

  async deleteSection(id) {
    const res = await apiClient.delete(`/academics/sections/${id}`);
    return res.data || res;
  }

  async getSectionClassTeacher(sectionId) {
    const res = await apiClient.get(`/academics/sections/${sectionId}/class-teacher`);
    return res.data || res;
  }

  async setSectionClassTeacher(sectionId, staffId, replace = false) {
    const res = await apiClient.put(`/academics/sections/${sectionId}/class-teacher`, { staffId, replace });
    return res.data || res;
  }

  async removeSectionClassTeacher(sectionId) {
    const res = await apiClient.delete(`/academics/sections/${sectionId}/class-teacher`);
    return res.data || res;
  }

  // --- SUBJECTS ---
  async getSubjects() {
    try {
      const res = await apiClient.get('/academics/subjects');
      const data = res.data || res;
      if (Array.isArray(data)) {
        _cachedSubjects = data;
        try {
          sessionStorage.setItem('unilms_swr_subjects', JSON.stringify(data));
        } catch (e) { console.debug('academics cache skipped:', e?.message); }
      }
      return data;
    } catch (e) {
      console.warn('Backend subjects fetch failed:', e.message);
      return _cachedSubjects || [];
    }
  }

  async createSubject(data) {
    const res = await apiClient.post('/academics/subjects', data);
    return res.data || res;
  }

  async updateSubject(id, data) {
    const res = await apiClient.put(`/academics/subjects/${id}`, data);
    return res.data || res;
  }

  async deleteSubject(id) {
    const res = await apiClient.delete(`/academics/subjects/${id}`);
    return res.data || res;
  }

  // --- ACCESS GROUPS (RBAC) ---
  async getAccessGroups() {
    const res = await apiClient.get('/academics/access-groups');
    return Array.isArray(res) ? res : (res?.data || []);
  }

  async createAccessGroup(data) {
    const res = await apiClient.post('/academics/access-groups', data);
    return res.data || res;
  }

  async updateAccessGroup(id, data) {
    const res = await apiClient.put(`/academics/access-groups/${id}`, data);
    return res.data || res;
  }

  async deleteAccessGroup(id, force = false) {
    const res = await apiClient.delete(`/academics/access-groups/${id}${force ? '?force=true' : ''}`);
    return res.data || res;
  }

  /** Every permission an access group can grant, grouped by module (from the server). */
  async getPermissionCatalog() {
    const res = await apiClient.get('/auth/permission-catalog');
    return Array.isArray(res) ? res : (res?.data || []);
  }

  // --- REGULATIONS ---
  async getRegulations() {
    try {
      const res = await apiClient.get('/academics/regulations');
      return res.data || res;
    } catch (e) {
      console.warn('Backend regulations fetch failed:', e.message);
      return [];
    }
  }

  async createRegulation(data) {
    const res = await apiClient.post('/academics/regulations', data);
    return res.data || res;
  }

  async updateRegulation(id, data) {
    const res = await apiClient.put(`/academics/regulations/${id}`, data);
    return res.data || res;
  }

  async deleteRegulation(id) {
    const res = await apiClient.delete(`/academics/regulations/${id}`);
    return res.data || res;
  }

  // --- TIMETABLE & PERIODS ---
  async getTimetablePeriods() {
    try {
      const res = await apiClient.get('/academics/timetable/periods');
      return res.data || res;
    } catch (e) {
      console.warn('Backend timetable periods fetch failed:', e.message);
      return [];
    }
  }

  async createTimetablePeriod(data) {
    const res = await apiClient.post('/academics/timetable/periods', data);
    return res.data || res;
  }

  async updateTimetablePeriod(id, data) {
    const res = await apiClient.put(`/academics/timetable/periods/${id}`, data);
    return res.data || res;
  }

  async deleteTimetablePeriod(id) {
    const res = await apiClient.delete(`/academics/timetable/periods/${id}`);
    return res.data || res;
  }

  async getTimetableSlots(params) {
    try {
      const res = await apiClient.get('/academics/timetable/slots', { params });
      return res.data || res;
    } catch (e) {
      console.warn('Backend timetable slots fetch failed:', e.message);
      return [];
    }
  }

  async saveTimetableSlot(data) {
    const res = await apiClient.post('/academics/timetable/slots', data);
    return res.data || res;
  }

  async deleteTimetableSlot(id) {
    const res = await apiClient.delete(`/academics/timetable/slots/${id}`);
    return res.data || res;
  }

  // --- STUDY MATERIALS ---
  async getStudyMaterials(params) {
    try {
      const res = await apiClient.get('/academics/materials', { params });
      const data = res.data || res;
      _cachedStudyMaterials = data;
      try {
        sessionStorage.setItem('unilms_swr_study_materials', JSON.stringify(data));
      } catch (e) { console.debug('academics cache skipped:', e?.message); }
      return data;
    } catch (e) {
      console.warn('Backend materials fetch failed:', e.message);
      return _cachedStudyMaterials || [];
    }
  }

  async createStudyMaterial(data) {
    const res = await apiClient.post('/academics/materials', data);
    return res.data || res;
  }

  async deleteStudyMaterial(id) {
    const res = await apiClient.delete(`/academics/materials/${id}`);
    return res.data || res;
  }

  async updateStudyMaterial(id, data) {
    const res = await apiClient.patch(`/academics/materials/${id}`, data);
    return res.data || res;
  }

  // --- CONTINUOUS ASSESSMENTS & ASSIGNMENTS ---
  async getAssessments(params) {
    try {
      const res = await apiClient.get('/academics/assessments', { params });
      return res.data || res;
    } catch (e) {
      console.warn('Backend assessments fetch failed:', e.message);
      return [];
    }
  }

  async createAssessment(data) {
    const res = await apiClient.post('/academics/assessments', data);
    return res.data || res;
  }

  async updateAssessment(id, data) {
    const res = await apiClient.patch(`/academics/assessments/${id}`, data);
    return res.data || res;
  }

  async deleteAssessment(id) {
    const res = await apiClient.delete(`/academics/assessments/${id}`);
    return res.data || res;
  }

  async getAssessmentMarks(assessmentId) {
    try {
      const res = await apiClient.get(`/academics/assessments/${assessmentId}/marks`);
      return res.data || res;
    } catch (e) {
      console.warn('Backend assessment marks fetch failed:', e.message);
      return [];
    }
  }

  async saveAssessmentMarks(assessmentId, marks) {
    const res = await apiClient.post(`/academics/assessments/${assessmentId}/marks`, { marks });
    return res.data || res;
  }
}

export const academicsService = new AcademicsService();
export default academicsService;
