import { request } from './request';
import { User } from '@/types';

export const getProfile = () => {
  return request.get<User>('/users/profile');
};

export const getUserList = () => {
  return request.get<User[]>('/users');
};
