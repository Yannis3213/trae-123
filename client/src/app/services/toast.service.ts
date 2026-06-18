import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class ToastService {
  messages = signal<Array<{ id: number; type: string; text: string }>>([]);
  private idSeed = 0;

  show(text: string, type: 'success' | 'error' | 'warning' | 'info' = 'info', duration = 2500) {
    const id = ++this.idSeed;
    const entry = { id, type, text };
    this.messages.update(prev => [...prev, entry]);
    if (duration > 0) {
      setTimeout(() => this.remove(id), duration);
    }
    return id;
  }

  success(text: string) { return this.show(text, 'success'); }
  error(text: string) { return this.show(text, 'error', 4000); }
  warning(text: string) { return this.show(text, 'warning'); }
  info(text: string) { return this.show(text, 'info'); }

  remove(id: number) {
    this.messages.update(prev => prev.filter(m => m.id !== id));
  }
}
