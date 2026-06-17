const API_BASE = '/api';

class ApiClient {
  constructor() {
    this.token = localStorage.getItem('auth_token');
    this.user = localStorage.getItem('auth_user') ? JSON.parse(localStorage.getItem('auth_user')) : null;
  }

  setAuth(token, user) {
    this.token = token;
    this.user = user;
    localStorage.setItem('auth_token', token);
    localStorage.setItem('auth_user', JSON.stringify(user));
  }

  clearAuth() {
    this.token = null;
    this.user = null;
    localStorage.removeItem('auth_token');
    localStorage.removeItem('auth_user');
  }

  isAuthenticated() {
    return !!this.token && !!this.user;
  }

  getHeaders() {
    const headers = {
      'Content-Type': 'application/json'
    };
    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }
    return headers;
  }

  async request(method, url, data = null) {
    const options = {
      method,
      headers: this.getHeaders()
    };

    if (data && method !== 'GET') {
      options.body = JSON.stringify(data);
    }

    try {
      const response = await fetch(`${API_BASE}${url}`, options);

      if (response.status === 401) {
        this.clearAuth();
        window.dispatchEvent(new CustomEvent('auth-required'));
        throw new Error('登录已过期，请重新登录');
      }

      if (response.status === 403) {
        const errData = await response.json().catch(() => ({}));
        throw { status: 403, ...errData };
      }

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || `请求失败: ${response.status}`);
      }

      return await response.json();
    } catch (err) {
      if (err.status === 403) throw err;
      throw new Error(err.message || '网络请求失败');
    }
  }

  get(url) { return this.request('GET', url); }
  post(url, data) { return this.request('POST', url, data); }
  patch(url, data) { return this.request('PATCH', url, data); }
  put(url, data) { return this.request('PUT', url, data); }
  delete(url) { return this.request('DELETE', url); }

  login(username, password) {
    return this.post('/auth/login', { username, password });
  }

  getMe() {
    return this.get('/auth/me');
  }

  getForms(params = {}) {
    const query = new URLSearchParams(params).toString();
    return this.get(`/forms${query ? '?' + query : ''}`);
  }

  getFormStats() {
    return this.get('/forms/stats');
  }

  getForm(id) {
    return this.get(`/forms/${id}`);
  }

  createForm(data) {
    return this.post('/forms', data);
  }

  batchImport(items) {
    return this.post('/forms/batch', { items });
  }

  getBatch(batchId) {
    return this.get(`/forms/batch/${batchId}`);
  }

  getBatchAuditNotes(batchId) {
    return this.get(`/forms/batch/${batchId}/audit-notes`);
  }

  changeFormStatus(id, action, remark) {
    return this.patch(`/forms/${id}/status`, { action, remark });
  }

  submitSupplement(id, remark, attachments) {
    return this.put(`/forms/${id}/supplement`, { remark, attachments });
  }

  getAttachments(formId) {
    return this.get(`/forms/${formId}/attachments`);
  }

  addAttachment(formId, data) {
    return this.post(`/forms/${formId}/attachments`, data);
  }

  getProcessRecords(formId) {
    return this.get(`/forms/${formId}/process-records`);
  }

  getAuditNotes(formId) {
    return this.get(`/forms/${formId}/audit-notes`);
  }

  addAuditNote(formId, content) {
    return this.post(`/forms/${formId}/audit-notes`, { content });
  }

  getExceptions(formId) {
    return this.get(`/forms/${formId}/exceptions`);
  }

  resolveException(formId, exId) {
    return this.patch(`/forms/${formId}/exceptions/${exId}/resolve`, {});
  }
}

export const api = new ApiClient();

export const statusMap = {
  pending_assign: '待派发',
  processing: '处理中',
  closed: '已关闭'
};

export const roleMap = {
  registrar: '抵押资料登记员',
  supervisor: '抵押资料审核主管',
  reviewer: '小贷公司复核负责人',
  credit_officer: '信贷员',
  risk_control: '风控审核',
  loan_supervisor: '贷后主管'
};

export const actionMap = {
  submit: '提交',
  risk_review: '风控审核',
  create: '创建',
  batch_import: '批量导入',
  verify: '审核',
  verify_pass: '审核通过',
  verify_fail: '审核不通过',
  valuation_pass: '估值复核通过',
  valuation_fail: '估值复核不通过',
  archive_confirm: '归档确认',
  archive_pass: '归档通过',
  archive_fail: '归档不通过',
  supplement: '提交补正',
  request_supplement: '发起补正',
  detect_diff: '差异检测'
};

export const errorTypeMap = {
  missing_evidence: '缺证据',
  unauthorized: '越权',
  old_version: '旧版本',
  status_conflict: '状态冲突'
};
