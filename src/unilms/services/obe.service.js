import apiClient from './api';

let _cachedPos = null;
try {
  const stored = sessionStorage.getItem('unilms_swr_pos');
  if (stored) _cachedPos = JSON.parse(stored);
} catch (e) { console.debug('obe cache skipped:', e?.message); }

class ObeService {
  getCachedPos() {
    return _cachedPos;
  }

  async getCos(subjectId) {
    try {
      const res = await apiClient.get('/obe/cos', { params: subjectId ? { subjectId } : {} });
      return res.data || res;
    } catch (e) {
      console.warn('Backend COs fetch failed:', e.message);
      return [];
    }
  }

  async createCo(data) {
    const res = await apiClient.post('/obe/cos', data);
    return res.data || res;
  }

  async updateCo(id, data) {
    const res = await apiClient.put(`/obe/cos/${id}`, data);
    return res.data || res;
  }

  async deleteCo(id) {
    const res = await apiClient.delete(`/obe/cos/${id}`);
    return res.data || res;
  }

  async getPos(programId) {
    try {
      const res = await apiClient.get('/obe/pos', { params: programId ? { programId } : {} });
      const data = res.data || res;
      if (!programId && Array.isArray(data)) {
        _cachedPos = data;
        try {
          sessionStorage.setItem('unilms_swr_pos', JSON.stringify(data));
        } catch (e) { console.debug('obe cache skipped:', e?.message); }
      }
      return data;
    } catch (e) {
      console.warn('Backend POs fetch failed:', e.message);
      return (!programId && _cachedPos) ? _cachedPos : [];
    }
  }

  async createPo(data) {
    const res = await apiClient.post('/obe/pos', data);
    return res.data || res;
  }

  async updatePo(id, data) {
    const res = await apiClient.put(`/obe/pos/${id}`, data);
    return res.data || res;
  }

  async deletePo(id) {
    const res = await apiClient.delete(`/obe/pos/${id}`);
    return res.data || res;
  }

  async importCos(payload) {
    const res = await apiClient.post('/obe/import/cos', payload);
    return res.data || res;
  }

  async importMappings(payload) {
    const res = await apiClient.post('/obe/import/mappings', payload);
    return res.data || res;
  }

  async createExitSurvey(subjectId, academicYear) {
    const res = await apiClient.post('/obe/exit-survey', { subjectId, academicYear });
    return res.data || res;
  }

  async freezeAttainment(subjectId, academicYear) {
    const res = await apiClient.post('/obe/attainment/freeze', { subjectId, academicYear });
    return res.data || res;
  }

  async freezePoAttainment(programId, academicYear) {
    const res = await apiClient.post('/obe/po-attainment/freeze', { programId, academicYear });
    return res.data || res;
  }

  async seedStandardPos(programId, force = false) {
    const res = await apiClient.post(`/obe/pos/seed/${programId}${force ? '?force=true' : ''}`);
    return res.data || res;
  }

  async getMatrix(subjectId) {
    try {
      const res = await apiClient.get(`/obe/matrix/${subjectId}`);
      return res.data || res;
    } catch (e) {
      console.warn('Backend CO-PO matrix fetch failed:', e.message);
      return { subject: null, cos: [], pos: [], mappings: {} };
    }
  }

  async saveMapping(data) {
    const res = await apiClient.post('/obe/matrix/mapping', data);
    return res.data || res;
  }

  async getAttainmentReport(subjectId, academicYear) {
    try {
      const res = await apiClient.get('/obe/attainment-report', {
        params: { subjectId, academicYear },
      });
      return res.data || res;
    } catch (e) {
      console.warn('Backend attainment report fetch failed:', e.message);
      return { attainments: [], poAttainments: {} };
    }
  }

  async getPoAttainment(programId, academicYear) {
    const res = await apiClient.get('/obe/po-attainment', {
      params: {
        ...(programId ? { programId } : {}),
        ...(academicYear ? { academicYear } : {}),
      },
    });
    return res.data || res;
  }
}

export const obeService = new ObeService();
export default obeService;
