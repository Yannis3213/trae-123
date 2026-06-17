import { component$, Slot } from '@builder.io/qwik';

interface ModalProps {
  show: boolean;
  onClose$: () => void;
  title: string;
  width?: string;
}

export const Modal = component$<ModalProps>(({ show, onClose$, title, width = 'max-w-2xl' }) => {
  if (!show) return null;

  return (
    <div class="modal-overlay" onClick$={onClose$}>
      <div 
        class={`modal-content ${width}`}
        onClick$={(e) => e.stopPropagation()}
      >
        <div class="flex items-center justify-between px-6 py-4 border-b border-neutral-200">
          <h3 class="text-lg font-semibold text-neutral-700">{title}</h3>
          <button 
            onClick$={onClose$}
            class="p-1 rounded-md hover:bg-neutral-100 transition-colors"
          >
            <svg class="w-5 h-5 text-neutral-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div class="p-6">
          <Slot />
        </div>
      </div>
    </div>
  );
});
