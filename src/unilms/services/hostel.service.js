import apiClient from './api';

class HostelService {
  async getHostels() {
    try {
      const res = await apiClient.get('/hostel');
      return Array.isArray(res) ? res : (res?.data || []);
    } catch (e) {
      console.warn('Backend hostels fetch failed:', e.message);
      return [];
    }
  }

  async createHostel(data) {
    const res = await apiClient.post('/hostel', data);
    return res?.data || res;
  }

  async updateHostel(id, data) {
    const res = await apiClient.put(`/hostel/${id}`, data);
    return res?.data || res;
  }

  async deleteHostel(id) {
    const res = await apiClient.delete(`/hostel/${id}`);
    return res?.data || res;
  }

  async getRooms(hostelId) {
    try {
      const res = await apiClient.get('/hostel/rooms', {
        params: hostelId && hostelId !== 'all' ? { hostelId } : {},
      });
      return Array.isArray(res) ? res : (res?.data || []);
    } catch (e) {
      console.warn('Backend hostel rooms fetch failed:', e.message);
      return [];
    }
  }

  async createRoom(data) {
    const res = await apiClient.post('/hostel/rooms', data);
    return res?.data || res;
  }

  async updateRoom(id, data) {
    const res = await apiClient.put(`/hostel/rooms/${id}`, data);
    return res?.data || res;
  }

  async deleteRoom(id) {
    const res = await apiClient.delete(`/hostel/rooms/${id}`);
    return res?.data || res;
  }

  async getAllocations(roomIdOrParams) {
    try {
      const params = typeof roomIdOrParams === 'object' ? (roomIdOrParams || {}) : (roomIdOrParams ? { roomId: roomIdOrParams } : {});
      const res = await apiClient.get('/hostel/allocations', { params });
      return res?.data?.data ?? res?.data ?? res ?? [];
    } catch (e) {
      console.warn('Backend hostel allocations fetch failed:', e.message);
      return [];
    }
  }

  async createAllocation(data) {
    const res = await apiClient.post('/hostel/allocations', data);
    return res?.data || res;
  }

  async deleteAllocation(id) {
    const res = await apiClient.delete(`/hostel/allocations/${id}`);
    return res?.data || res;
  }

  async getOutings(statusOrParams) {
    try {
      const params = typeof statusOrParams === 'object'
        ? (statusOrParams || {})
        : (statusOrParams && statusOrParams !== 'all' ? { status: statusOrParams } : {});
      const res = await apiClient.get('/hostel/outings', { params });
      return res?.data?.data ?? res?.data ?? res ?? [];
    } catch (e) {
      console.warn('Backend hostel outings fetch failed:', e.message);
      return [];
    }
  }

  async createOuting(data) {
    const res = await apiClient.post('/hostel/outings', data);
    return res?.data || res;
  }

  async updateOutingStatus(id, status) {
    const res = await apiClient.put(`/hostel/outings/${id}/status`, { status });
    return res?.data || res;
  }

  async getMyRequests() {
    const res = await apiClient.get('/hostel/my-requests');
    return Array.isArray(res) ? res : (res?.data || []);
  }

  // D5: room types from the college's own hostel rooms.
  async getRoomOptions() {
    const res = await apiClient.get('/hostel/room-options');
    return Array.isArray(res) ? res : (res?.data || []);
  }

  async createRequest(data) {
    const res = await apiClient.post('/hostel/requests', data);
    return res?.data || res;
  }

  async cancelRequest(id) {
    const res = await apiClient.patch(`/hostel/requests/${id}/cancel`);
    return res?.data || res;
  }

  async getRequests(params = {}) {
    const res = await apiClient.get('/hostel/requests', { params });
    return Array.isArray(res) ? res : (res?.data || []);
  }

  async decideRequest(id, data) {
    const res = await apiClient.patch(`/hostel/requests/${id}/decide`, data);
    return res?.data || res;
  }

  async deleteOuting(id) {
    const res = await apiClient.delete(`/hostel/outings/${id}`);
    return res?.data || res;
  }
}

export const hostelService = new HostelService();
export default hostelService;
