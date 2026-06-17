import { request } from '@/api/client';
import { ImportBatch, UpgradeComplaint, ComplaintListGrouped } from '@/types';

export const list = (params?: {
  page?: number;
  pageSize?: number;
  source?: string;
}): Promise<ImportBatch[]> => {
  return request<ImportBatch[]>({
    url: '/batches',
    method: 'GET',
    params,
  });
};

export const importData = (payload: {
  source: string;
  fileName: string;
  items: any[];
}): Promise<ImportBatch> => {
  return request<ImportBatch>({
    url: '/batches/import',
    method: 'POST',
    data: payload,
  });
};

export const getDetail = (id: number): Promise<ImportBatch> => {
  return request<ImportBatch>({
    url: `/batches/${id}`,
    method: 'GET',
  });
};

export const listLedger = (params?: {
  page?: number;
  pageSize?: number;
  batchId?: number;
  isDuplicate?: boolean;
  hasDifference?: boolean;
}): Promise<UpgradeComplaint[]> => {
  return Promise.resolve([]);
};
