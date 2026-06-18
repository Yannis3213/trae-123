import axios from 'axios'

const API_BASE = '/api'

export const api = {
  login: (username, password) =>
    axios.post(`${API_BASE}/login`, { username, password }),

  getReviews: (params = {}) =>
    axios.get(`${API_BASE}/reviews`, { params }),

  getReview: (id) =>
    axios.get(`${API_BASE}/reviews/${id}`),

  createReview: (data) =>
    axios.post(`${API_BASE}/reviews`, data),

  updateReviewStatus: (id, data) =>
    axios.put(`${API_BASE}/reviews/${id}/status`, data),

  addCorrection: (id, data) =>
    axios.post(`${API_BASE}/reviews/${id}/corrections`, data),

  resolveCorrection: (correctionId, data) =>
    axios.post(`${API_BASE}/corrections/${correctionId}/resolve`, data),

  addEvidence: (id, data) =>
    axios.post(`${API_BASE}/reviews/${id}/evidence`, data),

  resubmitReview: (id, data) =>
    axios.post(`${API_BASE}/reviews/${id}/resubmit`, data),

  getStats: () =>
    axios.get(`${API_BASE}/stats`),
}
