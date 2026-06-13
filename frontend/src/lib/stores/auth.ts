import { writable } from 'svelte/store';

export const currentUser = writable<{ id: string; name: string; role: string }>({
  id: 'u1',
  name: '张监理（进度登记员）',
  role: 'registrar',
});

export const userMap = writable<Record<string, string>>({
  u1: '张监理',
  u2: '李主管',
  u3: '王总监',
});
