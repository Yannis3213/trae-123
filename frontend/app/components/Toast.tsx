import { useEffect, useState } from 'react';

export interface ToastMessage {
  id: number;
  type: 'success' | 'error' | 'info' | 'warning';
  text: string;
}

let _toastCallback: ((msg: Omit<ToastMessage, 'id'>) => void) | null = null;
let _id = 0;

export const toast = {
  show(type: ToastMessage['type'], text: string) {
    if (_toastCallback) _toastCallback({ type, text });
  },
  success(text: string) { this.show('success', text); },
  error(text: string) { this.show('error', text); },
  info(text: string) { this.show('info', text); },
  warning(text: string) { this.show('warning', text); },
};

export default function ToastContainer() {
  const [list, setList] = useState<ToastMessage[]>([]);

  useEffect(() => {
    _toastCallback = (msg) => {
      const id = ++_id;
      setList(prev => [...prev, { ...msg, id }]);
      setTimeout(() => {
        setList(prev => prev.filter(x => x.id !== id));
      }, 3500);
    };
    return () => { _toastCallback = null; };
  }, []);

  const colors = {
    success: 'bg-emerald-500',
    error: 'bg-red-500',
    info: 'bg-blue-500',
    warning: 'bg-amber-500',
  };
  const icons = {
    success: '✓',
    error: '✕',
    info: 'ⓘ',
    warning: '!',
  };

  return (
    <div className="fixed top-4 right-4 z-[9999] flex flex-col gap-2 pointer-events-none">
      {list.map(m => (
        <div key={m.id}
          className={`pointer-events-auto min-w-[240px] ${colors[m.type]} text-white px-4 py-3 rounded-lg shadow-lg
            flex items-start gap-3 animate-[fadeIn_.2s_ease]`}>
          <span className="font-bold w-5 h-5 rounded-full bg-white/25 flex items-center justify-center text-xs flex-shrink-0">
            {icons[m.type]}
          </span>
          <span className="text-sm leading-5">{m.text}</span>
        </div>
      ))}
      <style>{`@keyframes fadeIn {from {opacity:0; transform:translateX(20px);} to {opacity:1; transform:none;}}`}</style>
    </div>
  );
}

export interface ConfirmProps {
  open: boolean;
  title?: string;
  content?: string;
  confirmText?: string;
  cancelText?: string;
  type?: 'default' | 'danger';
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  open, title = '确认操作', content, confirmText = '确定', cancelText = '取消',
  type = 'default', onConfirm, onCancel
}: ConfirmProps) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[9998] flex items-center justify-center bg-black/40" onClick={onCancel}>
      <div className="bg-white rounded-xl shadow-2xl w-[420px] p-6" onClick={e => e.stopPropagation()}>
        <h3 className="text-lg font-semibold text-slate-800 mb-3">{title}</h3>
        {content && <p className="text-sm text-slate-600 leading-6 mb-5 whitespace-pre-line">{content}</p>}
        <div className="flex justify-end gap-3">
          <button className="btn-default" onClick={onCancel}>{cancelText}</button>
          <button
            className={type === 'danger' ? 'btn-danger' : 'btn-primary'}
            onClick={() => { onConfirm(); onCancel(); }}
          >{confirmText}</button>
        </div>
      </div>
    </div>
  );
}

export interface ModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  width?: string;
  footer?: React.ReactNode;
}

export function Modal({ open, title, onClose, children, width = 'w-[560px]', footer }: ModalProps) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className={`bg-white rounded-xl shadow-2xl ${width} max-h-[85vh] flex flex-col overflow-hidden`}
        onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 flex-shrink-0">
          <h3 className="text-base font-semibold text-slate-800">{title}</h3>
          <button className="text-slate-400 hover:text-slate-600 text-xl leading-none" onClick={onClose}>×</button>
        </div>
        <div className="flex-1 overflow-y-auto p-6">{children}</div>
        {footer && <div className="px-6 py-4 border-t border-slate-200 flex justify-end gap-3 flex-shrink-0">{footer}</div>}
      </div>
    </div>
  );
}
