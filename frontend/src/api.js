const BASE = '/api';

/**
 * @template T
 * @typedef {Object} ApiResponse
 * @property {T} [ok] - 成功时返回业务数据
 * @property {string} [err] - 失败时返回错误信息
 * @property {string} [err_code] - 错误码（可选）
 */

/**
 * @typedef {Object} User
 * @property {string} id
 * @property {string} username
 * @property {string} display_name
 * @property {string} role
 * @property {string} [store_name]
 */

/**
 * @typedef {Object} LoginResponse
 * @property {User} user
 * @property {string} token
 */

/**
 * @typedef {Object} Requisition
 * @property {string} id
 * @property {string} title
 * @property {string} store_name
 * @property {string} responsible_person
 * @property {string} responsible_person_id
 * @property {string} priority
 * @property {string} deadline
 * @property {string} status
 * @property {string} stage
 * @property {string} inspection_category
 * @property {string} inspection_items
 * @property {string} rectification_items
 * @property {string} review_items
 * @property {string} evidence_urls
 * @property {string} [rejection_reason]
 * @property {number} version
 * @property {string} created_at
 * @property {string} updated_at
 */

/**
 * @typedef {Object} OperationLog
 * @property {string} id
 * @property {string} requisition_id
 * @property {string} action
 * @property {string} operator
 * @property {string} operator_role
 * @property {string} detail
 * @property {string} created_at
 * @property {number} [version]
 * @property {string} [err_code]
 */

/**
 * @typedef {Object} CreateRequisitionInput
 * @property {string} title
 * @property {string} store_name
 * @property {string} responsible_person
 * @property {string} responsible_person_id
 * @property {string} priority
 * @property {string} deadline
 * @property {string} inspection_category
 * @property {string} inspection_items
 * @property {string} rectification_items
 * @property {string} review_items
 * @property {string} evidence_urls
 */

/**
 * @typedef {Object} UpdateRequisitionInput
 * @property {string} [title]
 * @property {string} [store_name]
 * @property {string} [responsible_person]
 * @property {string} [responsible_person_id]
 * @property {string} [priority]
 * @property {string} [deadline]
 * @property {string} [inspection_category]
 * @property {string} [inspection_items]
 * @property {string} [rectification_items]
 * @property {string} [review_items]
 * @property {string} [evidence_urls]
 * @property {number} version
 */

/**
 * @typedef {Object} StatusChangeInput
 * @property {string} action
 * @property {string} [reason]
 * @property {string} operator_id
 * @property {string} operator_name
 * @property {string} operator_role
 * @property {number} version
 */

/**
 * @typedef {Object} BatchItemInput
 * @property {string} id - 整改单 ID
 * @property {number} version - 整改单当前版本号
 */

/**
 * @typedef {Object} BatchActionInput
 * @property {BatchItemInput[]} items - 逐单携带 id + version
 * @property {string} action
 * @property {string} operator_id
 * @property {string} operator_name
 * @property {string} operator_role
 */

/**
 * @typedef {Object} BatchFailure
 * @property {string} requisition_id
 * @property {string} reason
 * @property {string} err_code
 */

/**
 * @typedef {Object} BatchResult
 * @property {string[]} success_ids
 * @property {BatchFailure[]} failed
 */

/**
 * @typedef {Object} StatsResponse
 * @property {number} total
 * @property {Record<string, number>} by_status
 * @property {Record<string, number>} by_stage
 * @property {Record<string, number>} by_priority
 * @property {number} overdue_count
 * @property {number} near_due_count
 * @property {number} normal_count
 */

/**
 * @template T
 * @param {string} path
 * @param {RequestInit} [options]
 * @returns {Promise<ApiResponse<T>>}
 */
async function request(path, options = {}) {
  const url = `${BASE}${path}`;
  const headers = { 'Content-Type': 'application/json', ...options.headers };
  const config = { ...options, headers };
  if (config.body && typeof config.body === 'object') {
    config.body = JSON.stringify(config.body);
  }
  const res = await fetch(url, config);
  const data = await res.json();
  return data;
}

export const api = {
  /**
   * @param {string} username
   * @param {string} password
   * @returns {Promise<ApiResponse<LoginResponse>>}
   */
  login: async (username, password) => {
    const data = await request('/auth/login', { method: 'POST', body: { username, password } });
    return data;
  },

  /**
   * @returns {Promise<ApiResponse<User[]>>}
   */
  getUsers: async () => {
    return request('/users');
  },

  /**
   * @param {Object} [params]
   * @returns {Promise<ApiResponse<Requisition[]>>}
   */
  listRequisitions: async (params = {}) => {
    const qs = new URLSearchParams();
    if (params.status) qs.set('status', params.status);
    if (params.stage) qs.set('stage', params.stage);
    if (params.responsible_person) qs.set('responsible_person', params.responsible_person);
    if (params.priority) qs.set('priority', params.priority);
    if (params.deadline_from) qs.set('deadline_from', params.deadline_from);
    if (params.deadline_to) qs.set('deadline_to', params.deadline_to);
    if (params.store_name) qs.set('store_name', params.store_name);
    if (params.keyword) qs.set('keyword', params.keyword);
    const query = qs.toString();
    return request(`/requisitions${query ? '?' + query : ''}`);
  },

  /**
   * @param {string} id
   * @returns {Promise<ApiResponse<Requisition>>}
   */
  getRequisition: async (id) => {
    return request(`/requisitions/${id}`);
  },

  /**
   * @param {CreateRequisitionInput} data
   * @returns {Promise<ApiResponse<Requisition>>}
   */
  createRequisition: async (data) => {
    return request('/requisitions', { method: 'POST', body: data });
  },

  /**
   * @param {string} id
   * @param {UpdateRequisitionInput} data
   * @returns {Promise<ApiResponse<Requisition>>}
   */
  updateRequisition: async (id, data) => {
    return request(`/requisitions/${id}`, { method: 'PUT', body: data });
  },

  /**
   * @param {string} id
   * @param {StatusChangeInput} data
   * @returns {Promise<ApiResponse<Requisition>>}
   */
  changeStatus: async (id, data) => {
    return request(`/requisitions/${id}/action`, { method: 'POST', body: data });
  },

  /**
   * @param {BatchActionInput} data
   * @returns {Promise<ApiResponse<BatchResult>>}
   */
  batchAction: async (data) => {
    return request('/requisitions/batch', { method: 'POST', body: data });
  },

  /**
   * @param {string} id
   * @returns {Promise<ApiResponse<OperationLog[]>>}
   */
  getOperationLogs: async (id) => {
    return request(`/requisitions/${id}/logs`);
  },

  /**
   * @returns {Promise<ApiResponse<StatsResponse>>}
   */
  getStats: async () => {
    return request('/requisitions/stats');
  },

  /**
   * @returns {Promise<ApiResponse<string>>}
   */
  resetSeed: async () => {
    return request('/seed/reset', { method: 'POST' });
  },
};
