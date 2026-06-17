export type EventType =
  | 'drill:updated'
  | 'drill:batch:completed'
  | 'list:refresh';

export interface DrillEvent {
  type: EventType;
  businessType?: 'appointment' | 'plan' | 'record';
  id?: string;
  ids?: string[];
}

type Listener = (event: DrillEvent) => void;

const listeners = new Map<EventType, Set<Listener>>();

export function on(event: EventType, listener: Listener): () => void {
  if (!listeners.has(event)) {
    listeners.set(event, new Set());
  }
  listeners.get(event)!.add(listener);
  return () => {
    listeners.get(event)?.delete(listener);
  };
}

export function emit(event: DrillEvent): void {
  const set = listeners.get(event.type);
  if (set) {
    set.forEach((fn) => {
      try {
        fn(event);
      } catch (e) {
        console.error('event listener error', e);
      }
    });
  }
}

export function off(event: EventType, listener: Listener): void {
  listeners.get(event)?.delete(listener);
}
