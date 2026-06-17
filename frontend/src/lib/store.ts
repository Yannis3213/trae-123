import { createSignal } from 'solid-js';

const isBrowser = typeof window !== 'undefined' && typeof localStorage !== 'undefined';

export const [user, setUser] = createSignal(null);
export const [token, setToken] = createSignal(isBrowser ? localStorage.getItem('token') : null);

export function logout() {
  setUser(null);
  setToken(null);
  if (isBrowser) {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
  }
}

export function loginStore(data) {
  setToken(data.token);
  setUser(data.user);
  if (isBrowser) {
    localStorage.setItem('token', data.token);
    localStorage.setItem('user', JSON.stringify(data.user));
  }
}

export function restoreUser() {
  if (!isBrowser) return;
  const u = localStorage.getItem('user');
  if (u) setUser(JSON.parse(u));
}

export const ROLE_LABELS: Record<string, string> = {
  register: '投放计划登记员',
  operator: '运营专员',
  shop_owner: '店铺负责人',
  warehouse_owner: '仓配主管',
  admin: '系统管理员'
};

export const STATUS_COLORS: Record<string, string> = {
  '待接单': '#e6a23c',
  '已接单': '#409eff',
  '验收通过': '#67c23a'
};

export const WARNING_COLORS: Record<string, string> = {
  '正常': '#67c23a',
  '预警': '#e6a23c',
  '紧急': '#f56c6c'
};

export const BUSINESS_LINES = ['广告投放', '预算消耗', '投放计划单登记'];
export const STATUSES = ['待接单', '已接单', '验收通过'];
