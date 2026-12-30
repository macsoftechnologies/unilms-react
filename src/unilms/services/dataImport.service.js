import apiClient from './api';

const dataImportService = {
  async downloadTemplate(type) {
    const res = await apiClient.get(`/data-import/${type}/template.csv`, {
      responseType: 'blob',
    });
    const blob = new Blob([res?.data || res], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `unilms-${type}-template.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  async validateFile(type, file) {
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiClient.post(`/data-import/${type}/validate`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res?.data?.data || res?.data || res;
  },

  async commitImport(type, token) {
    const res = await apiClient.post(`/data-import/${type}/commit`, { token });
    return res?.data?.data || res?.data || res;
  },
};

export default dataImportService;
