import { type Component, type ParentComponent, onMount, onCleanup } from 'solid-js';
import { Portal } from 'solid-js/web';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  width?: string;
}

const Modal: ParentComponent<ModalProps> = (props) => {
  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && props.open) {
      props.onClose();
    }
  };

  onMount(() => {
    document.addEventListener('keydown', handleKeyDown);
  });

  onCleanup(() => {
    document.removeEventListener('keydown', handleKeyDown);
  });

  if (!props.open) return null;

  return (
    <Portal>
      <div class="fixed inset-0 z-50 overflow-y-auto">
        <div class="flex min-h-full items-end justify-center p-4 text-center sm:items-center sm:p-0">
          <div 
            class="fixed inset-0 bg-gray-500 bg-opacity-75 transition-opacity" 
            onClick={props.onClose}
          ></div>
          
          <div 
            class={`relative transform overflow-hidden rounded-lg bg-white text-left shadow-xl transition-all sm:my-8 w-full ${props.width || 'max-w-lg'}`}
            style={{ 'margin-top': '10vh' }}
          >
            {props.title && (
              <div class="px-6 py-4 border-b border-gray-200">
                <h3 class="text-lg font-semibold text-gray-900">{props.title}</h3>
              </div>
            )}
            <div class="px-6 py-4">{props.children}</div>
          </div>
        </div>
      </div>
    </Portal>
  );
};

export default Modal;
