import { useState } from 'preact/hooks';

export default function Modal({ title, children, onClose, footer, width = 600 }) {
  const [closing, setClosing] = useState(false);

  const handleClose = () => {
    setClosing(true);
    setTimeout(onClose, 150);
  };

  return (
    <div class="modal-overlay" onClick={handleClose}>
      <div
        class="modal"
        style={{ width }}
        onClick={(e) => e.stopPropagation()}
      >
        <div class="modal-header">
          <h3>{title}</h3>
          <button class="modal-close" onClick={handleClose}>×</button>
        </div>
        <div class="modal-body">{children}</div>
        {footer && <div class="modal-footer">{footer}</div>}
      </div>
    </div>
  );
}
