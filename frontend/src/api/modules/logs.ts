import { get } from '../client';
import type { ProcessingLog, BusinessType } from '../../types';

export const logsApi = {
  list(business_type: BusinessType, business_id: string) {
    return get<ProcessingLog[]>(`/logs/${business_type}/${business_id}`);
  },
};
