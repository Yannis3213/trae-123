import { request } from '@/api/client';
import { ImportBatch, UpgradeComplaint, ComplaintListGrouped, LedgerRecord } from '@/types';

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

export const importRealFile = (params: {
  source: string;
  file: File;
  remark?: string;
}): Promise<any> => {
  const fd = new FormData();
  fd.append('source', params.source);
  fd.append('remark', params.remark || '');
  fd.append('file', params.file);
  return request({
    url: '/batches/import',
    method: 'POST',
    data: fd,
    headers: { 'Content-Type': 'multipart/form-data' },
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

export const listLedgers = (params?: {
  keyword?: string;
  batchNo?: string;
  source?: string;
  isDuplicate?: boolean;
  hasDifference?: boolean;
  importStatus?: string;
  page?: number;
  pageSize?: number;
}): Promise<{ list: LedgerRecord[]; total: number }> => {
  const qs = new URLSearchParams();
  Object.entries(params || {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') qs.append(k, String(v));
  });
  return request({
    url: '/ledgers' + (qs.toString() ? `?${qs}` : ''),
    method: 'GET',
  });
};
