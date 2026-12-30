import apiClient from './api';

class CareerService {
  async getMyProfile() {
    const res = await apiClient.get('/career/me');
    return res.data || res;
  }

  async getMySummary() {
    const res = await apiClient.get('/career/me/summary');
    return res.data || res;
  }

  async saveMyProfile(payload) {
    const res = await apiClient.put('/career/me', payload);
    return res.data || res;
  }

  async saveMyPortfolioContent(payload) {
    const res = await apiClient.put('/career/me/portfolio-content', payload);
    return res.data || res;
  }

  async generateResumePdf() {
    const res = await apiClient.post('/career/me/generate-resume', {});
    return res.data || res;
  }

  async togglePortfolio(isPublic) {
    const res = await apiClient.patch('/career/me/portfolio', { isPublic });
    return res.data || res;
  }

  async getPublicPortfolio(slug) {
    const res = await apiClient.get(`/career/portfolio/${encodeURIComponent(slug)}`);
    return res.data || res;
  }
}

export const careerService = new CareerService();
export default careerService;
