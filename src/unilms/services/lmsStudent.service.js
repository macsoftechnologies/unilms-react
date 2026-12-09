import apiClient from './api';
import parentService from './parent.service';

// In-memory + sessionStorage SWR Cache keyed by active studentId
const _swrCache = new Map();

function getActiveScopeKey() {
  try {
    const stored = localStorage.getItem('unilms_user');
    if (stored) {
      const parsed = JSON.parse(stored);
      if (parsed.studentId) return String(parsed.studentId);
      if (parsed.id) return String(parsed.id);
    }
  } catch (e) { console.debug('swr cache skipped:', e?.message); }
  return 'anon';
}

function getCachedItem(key) {
  const scopedKey = `${getActiveScopeKey()}_${key}`;
  const mem = _swrCache.get(scopedKey);
  if (mem) return mem.data;
  try {
    const raw = sessionStorage.getItem(`unilms_swr_${scopedKey}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      _swrCache.set(scopedKey, { data: parsed, time: Date.now() });
      return parsed;
    }
  } catch (e) { console.debug('swr cache skipped:', e?.message); }
  return null;
}

function setCachedItem(key, data) {
  if (data !== undefined && data !== null) {
    const scopedKey = `${getActiveScopeKey()}_${key}`;
    _swrCache.set(scopedKey, { data, time: Date.now() });
    try {
      sessionStorage.setItem(`unilms_swr_${scopedKey}`, JSON.stringify(data));
    } catch (e) { console.debug('swr cache skipped:', e?.message); }
  }
}

class LmsStudentService {
  clearCache() {
    _swrCache.clear();
    try {
      Object.keys(sessionStorage)
        .filter((k) => k.startsWith('unilms_swr_'))
        .forEach((k) => sessionStorage.removeItem(k));
    } catch (e) { console.debug('swr cache skipped:', e?.message); }
  }
  /**
   * Resolve active student ID from session token context.
   */
  async getActiveStudentId() {
    try {
      const stored = localStorage.getItem('unilms_user');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed.studentId) return parsed.studentId;
        if (parsed.role === 'student' && parsed.id) return parsed.id;
      }
    } catch (e) { console.debug('studentId read fallback:', e?.message); }
    return null;
  }

  // --- SYNCHRONOUS SWR GETTERS FOR INSTANT ZERO-FLICKER RENDERING ---
  getCachedDashboardData() {
    return getCachedItem('dashboard');
  }

  getCachedTimetable() {
    return getCachedItem('timetable');
  }

  getCachedAttendance() {
    return getCachedItem('attendance');
  }

  getCachedFees() {
    return getCachedItem('fees');
  }

  getCachedMarks(semester) {
    return getCachedItem(`marks_${semester || 'all'}`);
  }

  getCachedAssignments() {
    return getCachedItem('assignments');
  }

  /**
   * Get student dashboard overview (Profile, Attendance, Fees, Today's Classes)
   */
  async getDashboardData() {
    const studentId = await this.getActiveStudentId();
    if (!studentId) return getCachedItem('dashboard');

    try {
      const overview = await parentService.getStudentOverview(studentId);
      if (overview) {
        setCachedItem('dashboard', overview);
      }
      return overview || getCachedItem('dashboard');
    } catch (err) {
      console.warn('Failed to fetch student dashboard data:', err);
      return getCachedItem('dashboard');
    }
  }

  /**
   * Get student timetable from database
   */
  async getTimetable() {
    const studentId = await this.getActiveStudentId();
    if (!studentId) return getCachedItem('timetable') || { periods: [], slots: [] };

    try {
      const res = await parentService.getTimetable(studentId);
      const data = (res && res.data) ? res.data : res;
      if (data && data.periods) {
        const payload = {
          periods: Array.isArray(data.periods) ? data.periods : [],
          slots: Array.isArray(data.slots) ? data.slots : [],
          ward: data.ward || null
        };
        setCachedItem('timetable', payload);
        return payload;
      }
      return getCachedItem('timetable') || { periods: [], slots: [] };
    } catch (err) {
      console.warn('Failed to fetch timetable:', err);
      return getCachedItem('timetable') || { periods: [], slots: [] };
    }
  }

  /**
   * Get student attendance records from database
   */
  async getAttendance() {
    const studentId = await this.getActiveStudentId();
    if (!studentId) return getCachedItem('attendance');

    try {
      const res = await parentService.getAttendance(studentId);
      if (res) {
        setCachedItem('attendance', res);
      }
      return res || getCachedItem('attendance');
    } catch (err) {
      console.warn('Failed to fetch attendance:', err);
      return getCachedItem('attendance');
    }
  }

  /**
   * Get student fee invoices and payment receipts from database
   */
  async getFees() {
    const studentId = await this.getActiveStudentId();
    if (!studentId) return getCachedItem('fees');

    try {
      const res = await parentService.getFees(studentId);
      const data = (res && res.data) ? res.data : res;
      if (data) {
        setCachedItem('fees', data);
      }
      return data || getCachedItem('fees');
    } catch (err) {
      console.warn('Failed to fetch fees:', err);
      return getCachedItem('fees');
    }
  }

  /**
   * Get student grade card & examination marks from database
   */
  async getMarks(semester) {
    const studentId = await this.getActiveStudentId();
    const cacheKey = `marks_${semester || 'all'}`;
    if (!studentId) return getCachedItem(cacheKey);

    try {
      const res = await parentService.getMarks(studentId, semester);
      const data = (res && res.data) ? res.data : res;
      if (data) {
        setCachedItem(cacheKey, data);
      }
      return data || getCachedItem(cacheKey);
    } catch (err) {
      console.warn('Failed to fetch marks:', err);
      return getCachedItem(cacheKey);
    }
  }

  /**
   * Get student homework, assignments and learning materials from database
   */
  async getAssignments() {
    const studentId = await this.getActiveStudentId();
    if (!studentId) return getCachedItem('assignments') || { assignments: [], materials: [] };

    try {
      const storedUser = (() => { try { return JSON.parse(localStorage.getItem('unilms_user') || 'null'); } catch { return null; } })();
      const isParent = String(storedUser?.role || '').toUpperCase() === 'PARENT';
      let payload;
      if (isParent) {
        const res = await parentService.getHomework(studentId);
        const data = (res && res.data) ? res.data : res;
        payload = {
          assignments: Array.isArray(data?.assignments) ? data.assignments : [],
          materials: Array.isArray(data?.materials) ? data.materials : []
        };
      } else {
        const [assignRes, matRes] = await Promise.all([
          apiClient.get('/students/me/assignments'),
          apiClient.get('/students/me/materials').catch(() => [])
        ]);
        const aData = (assignRes && assignRes.data) ? assignRes.data : assignRes;
        const mData = (matRes && matRes.data) ? matRes.data : matRes;
        const rawAssignments = Array.isArray(aData) ? aData : (Array.isArray(aData?.assignments) ? aData.assignments : []);
        const normalizedAssignments = rawAssignments.map((a) => ({
          ...a,
          title: a.title || a.name || 'Untitled Assessment',
          courseCode: a.courseCode || a.subject?.code || 'SUB',
          courseName: a.courseName || a.subject?.name || 'Coursework',
          maxScore: a.maxScore ?? a.maxMarks ?? 0,
          dueDate: a.dueDate || a.dueAt || null,
          submissionStatus: a.submissionStatus || a.submission?.status || 'PENDING',
          score: a.score ?? a.submission?.score ?? null,
          isLate: a.isLate ?? Boolean(a.submission?.isLate),
          remarks: a.remarks ?? a.submission?.feedback ?? null,
        }));
        const rawMaterials = Array.isArray(mData) ? mData : (Array.isArray(mData?.materials) ? mData.materials : []);
        payload = {
          assignments: normalizedAssignments,
          materials: rawMaterials,
        };
      }
      setCachedItem('assignments', payload);
      return payload;
    } catch (err) {
      console.warn('Failed to fetch assignments:', err);
      return getCachedItem('assignments') || { assignments: [], materials: [] };
    }
  }
}

export const lmsStudentService = new LmsStudentService();
export default lmsStudentService;
