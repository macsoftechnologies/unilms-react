import apiClient from './api';

const unwrap = (res) => (res && res.data !== undefined && !Array.isArray(res) && res.success !== undefined ? res.data : res);

// Teaching methods Phase 2: student groups, group work, rubrics, peer ratings, self-study and peer teaching.
export const learningActivitiesService = {
  // Teacher: group sets
  listGroupSets: async (params = {}) => unwrap(await apiClient.get('/faculty/group-sets', { params })),
  getGroupSet: async (id) => unwrap(await apiClient.get(`/faculty/group-sets/${id}`)),
  createGroupSet: async (data) => unwrap(await apiClient.post('/faculty/group-sets', data)),
  renameGroupSet: async (id, name) => unwrap(await apiClient.put(`/faculty/group-sets/${id}`, { name })),
  deleteGroupSet: async (id) => unwrap(await apiClient.delete(`/faculty/group-sets/${id}`)),
  autoGroups: async (id, mode, groupSize) => unwrap(await apiClient.post(`/faculty/group-sets/${id}/auto`, { mode, groupSize })),
  saveGroups: async (id, groups) => unwrap(await apiClient.put(`/faculty/group-sets/${id}/groups`, { groups })),
  sectionPeerTeachers: async (sectionId) => unwrap(await apiClient.get(`/faculty/sections/${sectionId}/peer-teachers`)),

  // Teacher: grading group work
  gradeGroup: async (assessmentId, data) => unwrap(await apiClient.post(`/academics/assessments/${assessmentId}/grade-group`, data)),
  peerRatings: async (assessmentId) => unwrap(await apiClient.get(`/academics/assessments/${assessmentId}/peer-ratings`)),

  // Student
  myGroups: async () => unwrap(await apiClient.get('/students/portal/groups')),
  myPeerTeaching: async () => unwrap(await apiClient.get('/students/portal/peer-teaching')),
  ratePeers: async (assessmentId, ratings) => unwrap(await apiClient.post(`/academics/assessments/${assessmentId}/peer-ratings`, { ratings })),
  selfStudyDone: async (assessmentId) => unwrap(await apiClient.post(`/academics/assessments/${assessmentId}/self-study-done`)),

  // Staff: a student's peer teaching
  studentPeerTeaching: async (studentId) => unwrap(await apiClient.get(`/students/${studentId}/peer-teaching`)),
};

export const ACTIVITY_TYPE_LABELS = {
  STANDARD: 'Assignment',
  SELF_STUDY: 'Self-study task',
  PROBLEM_SET: 'Problem set',
};

export default learningActivitiesService;
