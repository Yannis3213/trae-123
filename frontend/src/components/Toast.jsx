import { useState, useCallback, useEffect } from 'preact/hooks'

let toastFn = null

export function ToastContainer() {
  const [toasts, setToasts] = useState([])

  const showToast = useCallback((message, type = 'info') => {
    const id = Date.now()
    setToasts((prev) => [...prev, { id, message, type }])
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, 3000)
  }, [])

  useEffect(() => {
    toastFn = showToast
  }, [showToast])

  return (
    <div style={{ position: 'fixed', top: 20, right: 20, zIndex: 9999, display: 'flex', flexDirection: 'column', gap: 8 }}>
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.type}`} style={{ position: 'relative' }}>
          {t.message}
        </div>
      ))}
    </div>
  )
}

export function toast(message, type = 'info') {
  if (toastFn) {
    toastFn(message, type)
  }
}
