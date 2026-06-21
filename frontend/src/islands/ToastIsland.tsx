import { useAppStore } from '../lib/store';

export default function ToastIsland() {
  const toast = useAppStore(s => s.toast);
  if (!toast) return null;
  return <div className={`toast ${toast.type}`}>{toast.message}</div>;
}
