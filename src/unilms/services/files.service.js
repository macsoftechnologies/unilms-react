import apiClient from './api';

export const filesService = {
  uploadFile: async (file, purpose = 'material') => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('purpose', purpose);
    const res = await apiClient.post('/files', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data?.data ?? res.data;
  },

  downloadFile: async (fileId, fallbackFilename = 'download') => {
    const res = await apiClient.get(`/files/${fileId}`, {
      responseType: 'blob',
    });
    const disposition = res.headers?.['content-disposition'] || '';
    const match = disposition.match(/filename="?([^";\n]+)"?/i);
    const filename = match?.[1] || fallbackFilename;
    const blobUrl = window.URL.createObjectURL(new Blob([res.data]));
    const link = document.createElement('a');
    link.href = blobUrl;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(blobUrl);
  },
};

export default filesService;
