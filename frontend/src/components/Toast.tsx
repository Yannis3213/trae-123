import { useState, useEffect, createContext, useContext } from 'preact/compat';
import type { ComponentChildren } from 'preact';

type ToastType = 'success' | 'error' | 'info' | 'warning';

interface ToastMessage {
  id: number;
  type: ToastType;
  message: string;
}

interface ToastContextValue {
  showToast: (message: string, type?: ToastType) => void;
  showSuccess: (message: string) => void;
  showError: (message: string) => void;
}

const ToastContext = createContext<ToastContextValue>({
  showToast: () => {},
  showSuccess: () => {},
  showError: () => {},
});

export function useToast() {
  return useContext(ToastContext);
}

let toastCounter = 0;

export function ToastProvider({ children }: { children: ComponentChildren }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const showToast = (message: string, type: ToastType = 'info') => {
    const id = ++toastCounter;
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3000);
  };

  const showSuccess = (message: string) => showToast(message, 'success');
  const showError = (message: string) => showToast(message, 'error');

  return (
    <ToastContext.Provider value={{ showToast, showSuccess, showError }}>
      {children}
      <div style="position:fixed;top:80px;right:24px;z-index:9999;display:flex;flex-direction:column;gap:8px;">
        {toasts.map((t) => (
          <div
            key={t.id}
            style={`
              padding:12px 20px;border-radius:8px;font-size:14px;font-weight:500;
              box-shadow:0 4px 12px rgba(0,0,0,0.15);min-width:240px;animation:toastIn 0.2s ease;
              background:${
                t.type === 'success' ? '#059669'
                : t.type === 'error' ? '#dc2626'
                : t.type === 'warning' ? '#f59e0b'
                : '#1a56db'
              };color:#fff;
            `}
          >
            {t.message}
          </div>
        ))}
      </div>
      <style>{`
        @keyframes toastIn {
          from { opacity: 0; transform: translateX(20px); }
          to { opacity: 1; transform: translateX(0); }
        }
      `}</style>
    </ToastContext.Provider>
  );
}
