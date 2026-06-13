import { OrderStatus, WarningLevel, Role } from '@/types';

export const statusColorMap: Record<OrderStatus, string> = {
  草稿: 'bg-gray-100 text-gray-700 border-gray-200',
  待接单: 'bg-yellow-50 text-yellow-700 border-yellow-200',
  已接单: 'bg-blue-50 text-blue-700 border-blue-200',
  使用中: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  待验收: 'bg-purple-50 text-purple-700 border-purple-200',
  验收通过: 'bg-green-50 text-green-700 border-green-200',
  已退回: 'bg-orange-50 text-orange-700 border-orange-200',
  已拒绝: 'bg-red-50 text-red-700 border-red-200',
  已取消: 'bg-gray-200 text-gray-600 border-gray-300',
  已逾期: 'bg-red-100 text-red-800 border-red-300',
};

export const warningColorMap: Record<WarningLevel, string> = {
  正常: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  临期: 'bg-amber-50 text-amber-700 border-amber-200',
  逾期: 'bg-rose-50 text-rose-700 border-rose-200',
};

export const warningTextMap: Record<WarningLevel, string> = {
  正常: 'text-emerald-700',
  临期: 'text-amber-600',
  逾期: 'text-rose-700 font-semibold',
};

export const roleColorMap: Record<Role, string> = {
  招生顾问: 'bg-sky-50 text-sky-700 border-sky-200',
  教务主管: 'bg-violet-50 text-violet-700 border-violet-200',
  校务负责人: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

export function formatDateTime(dt?: string) {
  if (!dt) return '-';
  try {
    const d = new Date(dt);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
      d.getHours(),
    )}:${pad(d.getMinutes())}`;
  } catch {
    return dt;
  }
}

export function formatDate(dt?: string) {
  if (!dt) return '-';
  try {
    const d = new Date(dt);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  } catch {
    return dt;
  }
}

export function daysBetween(a: string, b: string) {
  return Math.floor(
    (new Date(b).getTime() - new Date(a).getTime()) / 86400000,
  );
}

export const DEMO_ACCOUNTS: {
  username: string;
  password: string;
  full_name: string;
  role: Role;
  tip: string;
}[] = [
  {
    username: 'zs01',
    password: 'zs123456',
    full_name: '张招生',
    role: '招生顾问',
    tip: '发起借用、补正重提、撤销、查看我的单据',
  },
  {
    username: 'jw01',
    password: 'jw123456',
    full_name: '王教务',
    role: '教务主管',
    tip: '接单、确认取用、归还登记、批量处理',
  },
  {
    username: 'jw02',
    password: 'jw123456',
    full_name: '刘教务',
    role: '教务主管',
    tip: '同角色第二位，验证非当前处理人拦截',
  },
  {
    username: 'xw01',
    password: 'xw123456',
    full_name: '赵校长',
    role: '校务负责人',
    tip: '验收通过/退回、审计、查看预警队列',
  },
  {
    username: 'xw02',
    password: 'xw123456',
    full_name: '钱副校长',
    role: '校务负责人',
    tip: '同角色第二位，验证非当前处理人拦截',
  },
];
