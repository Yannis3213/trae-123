import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import 'dayjs/locale/zh-cn';

dayjs.extend(relativeTime);
dayjs.locale('zh-cn');

export const formatDate = (date, format = 'YYYY-MM-DD HH:mm:ss') => {
  if (!date) return '-';
  return dayjs(date).format(format);
};

export const formatDateShort = (date) => {
  if (!date) return '-';
  return dayjs(date).format('YYYY-MM-DD');
};

export const fromNow = (date) => {
  if (!date) return '-';
  return dayjs(date).fromNow();
};

export const getDueStatus = (deadline) => {
  if (!deadline) return 'normal';
  
  const now = dayjs();
  const dueDate = dayjs(deadline);
  const diffDays = dueDate.diff(now, 'day');
  
  if (diffDays < 0) return 'overdue';
  if (diffDays <= 3) return 'warning';
  return 'normal';
};

export const isOverdue = (date) => {
  if (!date) return false;
  return dayjs().isAfter(dayjs(date));
};

export const isWarning = (date, days = 3) => {
  if (!date) return false;
  const diff = dayjs(date).diff(dayjs(), 'day');
  return diff >= 0 && diff <= days;
};

export const getToday = () => {
  return dayjs().format('YYYY-MM-DD');
};

export const DUE_STATUS_LABELS = {
  'normal': '正常',
  'warning': '临期',
  'overdue': '逾期'
};

export default dayjs;
