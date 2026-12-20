import http from './http'

export const api = {
  login: (username, password) => http.post('/auth/login', { username, password }),
  me: () => http.get('/auth/me'),

  listTraces: () => http.get('/traces'),
  getTrace: (id) => http.get(`/traces/${id}`),
  register: (payload) => http.post('/traces', payload),
  logistics: (id, payload) => http.post(`/traces/${id}/logistics`, payload),
  declare: (id, payload) => http.post(`/traces/${id}/declare`, payload),
  clear: (id, payload) => http.post(`/traces/${id}/clear`, payload),
  audit: (id, payload) => http.post(`/traces/${id}/audit`, payload),
  publicTrace: (id) => http.get(`/traces/public/${id}`),
  publicTraces: () => http.get('/traces/public/list'),

  dashboardStats: () => http.get('/dashboard/stats'),

  explorerNodes: () => http.get('/explorer/nodes'),
  explorerBlocks: (page = 1, size = 10) => http.get('/explorer/blocks', { params: { page, size } }),
  explorerBlock: (height) => http.get(`/explorer/blocks/${height}`),
  explorerTx: (txId) => http.get(`/explorer/tx/${txId}`),
}
