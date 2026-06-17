import { get, post } from '../client';
import type { LoginPayload, User } from '../../types';

export const authApi = {
  login(payload: LoginPayload) {
    return post<User>('/auth/login', payload);
  },

  getUsers() {
    return get<User[]>('/auth/users');
  },
};
