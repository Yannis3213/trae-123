type EventDetail = {
  action: 'order_updated' | 'order_created' | 'order_assigned' | 'order_processed' | 'order_corrected' | 'order_rejected';
  orderId?: number;
  version?: number;
  status?: string;
  handler?: string | null;
  exceptionCleared?: boolean;
};

const EVENT_NAME = 'deviation-order-change';

export function emitOrderChange(detail: EventDetail) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail }));
  }
}

export function onOrderChange(callback: (detail: EventDetail) => void) {
  if (typeof window === 'undefined') return () => {};
  const handler = (e: Event) => {
    const customEvent = e as CustomEvent<EventDetail>;
    callback(customEvent.detail);
  };
  window.addEventListener(EVENT_NAME, handler);
  return () => window.removeEventListener(EVENT_NAME, handler);
}
