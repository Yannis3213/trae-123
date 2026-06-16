import { createSignal, createEffect, Show } from 'solid-js';

export default function Modal({ open, title, onClose, children, footer }) {
  const [mounted, setMounted] = createSignal(false);

  createEffect(() => {
    if (open) {
      setMounted(true);
    } else {
      const t = setTimeout(() => setMounted(false), 10);
      return () => clearTimeout(t);
    }
  });

  createEffect(() => {
    if (open) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  });

  const onMaskClick = (e) => {
    if (e.target === e.currentTarget) onClose && onClose();
  };

  if (!mounted()) return null;

  return (
    <div class="modal-mask" onClick={onMaskClick}>
      <div class="modal" onClick={e => e.stopPropagation()}>
        <div class="modal-header">
          <div class="modal-title">{title}</div>
          <button class="modal-close" onClick={onClose}>×</button>
        </div>
        <div class="modal-body">{children}</div>
        <Show when={footer}>
          <div class="modal-footer">{footer}</div>
        </Show>
      </div>
    </div>
  );
}
