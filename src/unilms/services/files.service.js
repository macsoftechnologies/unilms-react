import apiClient from './api';

export const filesService = {
  uploadFile: async (file, purpose = 'material') => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('purpose', purpose);
    const res = await apiClient.post('/files', formData);
    return res?.data?.data ?? res?.data ?? res;
  },

  getFileBlobUrl: async (fileId, fallbackFilename = 'document.pdf', fallbackType = 'application/pdf') => {
    const res = await apiClient.get(`/files/${fileId}`, {
      responseType: 'blob',
    });
    const disposition = res.headers?.['content-disposition'] || '';
    const match = disposition.match(/filename="?([^";\n]+)"?/i);
    const filename = match?.[1] || fallbackFilename;
    const contentType = res.headers?.['content-type'] || fallbackType;
    const url = window.URL.createObjectURL(new Blob([res.data], { type: contentType }));
    return { url, filename, contentType };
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
