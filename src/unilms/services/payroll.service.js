import apiClient from './api';

class PayrollService {
  async getPayrollRuns() {
    try {
      const res = await apiClient.get('/payroll/runs');
      return res.data || res;
    } catch (e) {
      console.warn('Backend payroll runs fetch failed:', e.message);
      return [];
    }
  }

  async generatePayrollRun(data) {
    const res = await apiClient.post('/payroll/runs', data);
    return res.data || res;
  }

  async disbursePayroll(runId) {
    const res = await apiClient.post(`/payroll/runs/${runId}/disburse`);
    return res.data || res;
  }

  async getPayslips(query = {}) {
    try {
      const res = await apiClient.get('/payroll/payslips', { params: query });
      return res.data || res;
    } catch (e) {
      console.warn('Backend payslips fetch failed:', e.message);
      return [];
    }
  }

  // Components
  async getComponents() {
    try {
      const res = await apiClient.get('/payroll/components');
      return res.data || res;
    } catch (e) {
      console.warn('Backend payroll components fetch failed:', e.message);
      return [];
    }
  }

  async createComponent(data) {
    const res = await apiClient.post('/payroll/components', data);
    return res.data || res;
  }

  async updateComponent(id, data) {
    const res = await apiClient.put(`/payroll/components/${id}`, data);
    return res.data || res;
  }

  async deleteComponent(id) {
    const res = await apiClient.delete(`/payroll/components/${id}`);
    return res.data || res;
  }

  // Structures
  async getStructures() {
    try {
      const res = await apiClient.get('/payroll/structures');
      return res.data || res;
    } catch (e) {
      console.warn('Backend salary structures fetch failed:', e.message);
      return [];
    }
  }

  async createStructure(data) {
    const res = await apiClient.post('/payroll/structures', data);
    return res.data || res;
  }

  async updateStructure(id, data) {
    const res = await apiClient.put(`/payroll/structures/${id}`, data);
    return res.data || res;
  }

  async deleteStructure(id) {
    const res = await apiClient.delete(`/payroll/structures/${id}`);
    return res.data || res;
  }

  async getDesignations() {
    try {
      const res = await apiClient.get('/hr/designations');
      return Array.isArray(res?.data) ? res.data : (Array.isArray(res) ? res : []);
    } catch (e) {
      console.warn('Designations fetch failed:', e.message);
      return [];
    }
  }

  async getHrPolicies() {
    try {
      const res = await apiClient.get('/hr/policies');
      const d = res?.data && !Array.isArray(res.data) && res.data.employmentTypes ? res.data : res;
      return { employmentTypes: d?.employmentTypes || [], leavePolicies: d?.leavePolicies || [] };
    } catch (e) {
      return { employmentTypes: [], leavePolicies: [] };
    }
  }

  async getLeaveBalance(staffId, year) {
    const res = await apiClient.get('/hr/leave-balance', { params: { staffId, ...(year ? { year } : {}) } });
    return res?.data && res.data.types ? res.data : res;
  }

  async getStatutorySettings(fy) {
    const res = await apiClient.get('/payroll/statutory-settings', { params: fy ? { fy } : {} });
    return res.data || res;
  }

  async saveStatutorySettings(data) {
    const res = await apiClient.put('/payroll/statutory-settings', data);
    return res.data || res;
  }

  async getTaxDeclarations(fy) {
    const res = await apiClient.get('/payroll/tax-declarations', { params: fy ? { fy } : {} });
    return res.data || res;
  }

  async saveTaxDeclaration(data) {
    const res = await apiClient.put('/payroll/tax-declarations', data);
    return res.data || res;
  }

  async updateStaffStatutory(staffId, data) {
    const res = await apiClient.patch(`/payroll/staff/${staffId}/statutory`, data);
    return res.data || res;
  }

  async approveRun(runId) {
    const res = await apiClient.post(`/payroll/runs/${runId}/approve`);
    return res.data || res;
  }

  async getForm16(fy) {
    const res = await apiClient.get('/payroll/form16', { params: fy ? { fy } : {} });
    return res.data || res;
  }

  async downloadRunReport(runId, reportType, defaultFilename) {
    const res = await apiClient.get(`/payroll/runs/${runId}/${reportType}`, { responseType: 'blob' });
    const rawBlob = res?.data instanceof Blob ? res.data : new Blob([res?.data ?? res]);
    const url = window.URL.createObjectURL(rawBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = defaultFilename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
    return res?.headers?.['x-skipped-no-uan'] || '';
  }
}

export const payrollService = new PayrollService();
export default payrollService;
