import { request } from './request';
import { Room } from '@/types';

export const getRoomList = () => {
  return request.get<Room[]>('/rooms');
};
