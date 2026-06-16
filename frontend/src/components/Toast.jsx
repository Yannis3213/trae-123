import { useEffect, useState } from 'react';

let toastInstance = null;

export function showToast(message, type = 'success') {
  if (toastInstance) {
    toastInstance.show(message, type);
  }
}

export default function Toast() {
  const [visible, setVisible] = useState(false);
  const [message, setMessage] = useState('');
  const [type, setType] = useState('success');

  useEffect(() => {
    toastInstance = {
      show: (msg, tp) => {
        setMessage(msg);
        setType(tp);
        setVisible(true);
        setTimeout(() => setVisible(false), 3000);
      }
    };
    return () => { toastInstance = null; };
  }, []);

  if (!visible) return null;

  return (
    <div className={`toast ${type}`}>
      {type === 'success' && '✓ '}
      {type === 'error' && '✕ '}
      {type === 'warning' && '⚠ '}
      {message}
    </div>
  );
}
