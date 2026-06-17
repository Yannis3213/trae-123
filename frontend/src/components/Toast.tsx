import { component$, useSignal, useTask$, createContextId, useContextProvider, useContext } from '@builder.io/qwik';

export interface ToastMessage {
  id: number;
  type: 'success' | 'error' | 'warning' | 'info';
  message: string;
}

export const ToastContext = createContextId<{
  showToast: (type: ToastMessage['type'], message: string) => void;
}>('toast-context');

let toastId = 0;

export function showToast(type: ToastMessage['type'], message: string) {
  const event = new CustomEvent('toast-show', {
    detail: { type, message, id: ++toastId }
  });
  if (typeof window !== 'undefined') {
    window.dispatchEvent(event);
  }
}

export const ToastContainer = component$(() => {
  const toasts = useSignal<ToastMessage[]>([]);

  useTask$(() => {
    if (typeof window !== 'undefined') {
      const handler = (e: Event) => {
        const customEvent = e as CustomEvent<ToastMessage>;
        const newToast = customEvent.detail;
        toasts.value = [...toasts.value, newToast];
        
        setTimeout(() => {
          toasts.value = toasts.value.filter(t => t.id !== newToast.id);
        }, 3000);
      };
      
      window.addEventListener('toast-show', handler);
      return () => window.removeEventListener('toast-show', handler);
    }
  });

  const getIcon = (type: ToastMessage['type']) => {
    switch (type) {
      case 'success':
        return (
          <svg class="w-5 h-5 text-success-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
          </svg>
        );
      case 'error':
        return (
          <svg class="w-5 h-5 text-danger-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
          </svg>
        );
      case 'warning':
        return (
          <svg class="w-5 h-5 text-warning-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
        );
      default:
        return (
          <svg class="w-5 h-5 text-primary-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        );
    }
  };

  const getBgColor = (type: ToastMessage['type']) => {
    switch (type) {
      case 'success': return 'bg-success-50 border-success-200';
      case 'error': return 'bg-danger-50 border-danger-200';
      case 'warning': return 'bg-warning-50 border-warning-200';
      default: return 'bg-primary-50 border-primary-200';
    }
  };

  useContextProvider(ToastContext, { showToast });

  return (
    <div class="fixed top-4 right-4 z-[100] flex flex-col gap-2">
      {toasts.value.map(toast => (
        <div 
          key={toast.id}
          class={`flex items-center gap-3 px-4 py-3 rounded-md border shadow-lg ${getBgColor(toast.type)}`}
        >
          {getIcon(toast.type)}
          <span class="text-sm text-neutral-700">{toast.message}</span>
        </div>
      ))}
    </div>
  );
});
