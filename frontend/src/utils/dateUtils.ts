const BACKEND_FORMAT = 'YYYY-MM-DD HH:mm:ss';
const DATETIME_LOCAL_FORMAT = 'YYYY-MM-DDTHH:mm';

export function datetimeLocalToBackend(val: string | undefined | null): string {
  if (!val || val.trim() === '') {
    return '';
  }
  if (val.includes('T')) {
    const [datePart, timePart] = val.split('T');
    const time = timePart.length === 5 ? `${timePart}:00` : timePart;
    return `${datePart} ${time}`;
  }
  return val;
}

export function backendToDatetimeLocal(val: string | undefined | null): string {
  if (!val || val.trim() === '') return '';
  if (val.includes(' ')) {
    const [datePart, timePart] = val.split(' ');
    const time = timePart.slice(0, 5);
    return `${datePart}T${time}`;
  }
  if (val.includes('T')) {
    return val.slice(0, 16);
  }
  return val;
}

export function formatDisplayDate(val: string | undefined | null): string {
  if (!val || val.trim() === '') return '-';
  let s = val;
  if (s.includes('T')) {
    s = s.replace('T', ' ');
  }
  if (s.length > 16) {
    s = s.slice(0, 16);
  }
  return s;
}
