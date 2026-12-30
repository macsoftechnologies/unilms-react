import apiClient from './api';

let _privCache = { data: null, ts: 0, promise: null };

export const facultyService = {
  // 0. Workspace Telemetry & Privileges
  getStats: async (params) => {
    return apiClient.get('/faculty/stats', { params });
  },

  getPrivileges: async () => {
    const now = Date.now();
    if (_privCache.data && now - _privCache.ts < 30000) {
      return _privCache.data;
    }
    if (_privCache.promise) {
      return _privCache.promise;
    }
    const req = apiClient.get('/faculty/me/privileges').then((res) => {
      _privCache = { data: res, ts: Date.now(), promise: null };
      return res;
    }).catch((err) => {
      _privCache.promise = null;
      throw err;
    });
    _privCache.promise = req;
    return req;
  },

  // 1. Subject Allocations
  getAllocations: async (params) => {
    return apiClient.get('/faculty/allocations', { params });
  },

  createAllocation: async (data) => {
    return apiClient.post('/faculty/allocations', data);
  },

  updateAllocation: async (id, data) => {
    return apiClient.patch(`/faculty/allocations/${id}`, data);
  },

  deleteAllocation: async (id) => {
    return apiClient.delete(`/faculty/allocations/${id}`);
  },

  // 2. Class Sessions & Period Attendance
  getSessions: async (params) => {
    return apiClient.get('/faculty/sessions', { params });
  },

  getSessionById: async (id) => {
    return apiClient.get(`/faculty/sessions/${id}`);
  },

  createSession: async (data) => {
    return apiClient.post('/faculty/sessions', data);
  },

  deleteSession: async (id, reason) => {
    return apiClient.delete(`/faculty/sessions/${id}`, { data: { reason } });
  },

  getAttendanceReport: async (params) => {
    const res = await apiClient.get('/faculty/attendance/report', { params });
    return res?.data ?? res;
  },

  // 3. Continuous Assessments & Marks
  getAssessments: async (params) => {
    return apiClient.get('/faculty/assessments', { params });
  },

  createAssessment: async (data) => {
    return apiClient.post('/faculty/assessments', data);
  },

  deleteAssessment: async (id) => {
    return apiClient.delete(`/faculty/assessments/${id}`);
  },

  getAssessmentMarks: async (assessmentId) => {
    return apiClient.get(`/faculty/assessments/${assessmentId}/marks`);
  },

  saveAssessmentMarks: async (assessmentId, marks) => {
    return apiClient.post(`/faculty/assessments/${assessmentId}/marks`, { marks });
  },

  lockAssessment: async (assessmentId, data) => {
    return apiClient.patch(`/faculty/assessments/${assessmentId}/lock`, data);
  },

  // 4. Lesson Plans & Syllabus Delivery
  getLessonPlans: async (params) => {
    return apiClient.get('/faculty/lesson-plans', { params });
  },

  createLessonPlan: async (data) => {
    return apiClient.post('/faculty/lesson-plans', data);
  },

  updateLessonPlan: async (id, data) => {
    return apiClient.patch(`/faculty/lesson-plans/${id}`, data);
  },

  deleteLessonPlan: async (id) => {
    return apiClient.delete(`/faculty/lesson-plans/${id}`);
  },

  // 5. Class Monitor & Defaulters
  getCohortDefaulters: async (cohortName, scope, sectionId) => {
    return apiClient.get('/faculty/monitor/defaulters', { params: { cohortName, scope, sectionId } });
  },

  sendAttendanceWarning: async (studentId) => {
    return apiClient.post('/faculty/monitor/attendance-warning', { studentId });
  },

  // Class teacher: every subject in a section, its faculty and syllabus progress
  getSectionCurriculum: async (sectionId) => {
    return apiClient.get('/faculty/class-teacher/curriculum', { params: { sectionId } });
  },

  // College academic rules (attendance threshold, default marks / weightage)
  getAcademicRules: async () => {
    return apiClient.get('/faculty/academic-rules');
  },

  // 6. Faculty Timetable
  getTimetable: async (params) => {
    return apiClient.get('/faculty/timetable', { params });
  },

  // 7. Faculty Leaves
  getLeaves: async (params) => {
    return apiClient.get('/faculty/leaves', { params });
  },

  getLeaveBalance: async (year) => {
    return apiClient.get('/faculty/leaves/balance', { params: year ? { year } : {} });
  },

  applyLeave: async (data) => {
    return apiClient.post('/faculty/leaves', data);
  },

  updateLeaveStatus: async (id, status) => {
    return apiClient.patch(`/faculty/leaves/${id}/status`, { status });
  },

  deleteLeave: async (id) => {
    return apiClient.delete(`/faculty/leaves/${id}`);
  },

  // 7B. Student Leave Desk (Class Teacher / HOD)
  getStudentLeaves: async (params) => {
    return apiClient.get('/faculty/student-leaves', { params });
  },

  getStudentLeavesOnDate: async (date) => {
    return apiClient.get('/faculty/student-leaves/on-date', { params: { date } });
  },

  decideStudentLeave: async (id, data) => {
    return apiClient.patch(`/faculty/student-leaves/${id}/decide`, data);
  },

  // 8. Faculty Directory Profiles
  getProfiles: async (params) => {
    return apiClient.get('/faculty/profiles', { params });
  },

  createProfile: async (data) => {
    return apiClient.post('/faculty/profiles', data);
  },

  updateProfile: async (id, data) => {
    return apiClient.put(`/faculty/profiles/${id}`, data);
  },

  deleteProfile: async (id) => {
    return apiClient.delete(`/faculty/profiles/${id}`);
  },
};

export default facultyService;
