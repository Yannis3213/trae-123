import { request } from '@/api/client';
import {
  ComplaintListGrouped,
  ComplaintQueryParams,
  UpgradeComplaint,
  UpgradePayload,
  TransferPayload,
  ConfirmPayload,
  RejectPayload,
  ResubmitPayload,
  BatchActionRequest,
  StatResponse,
  OperationLog,
  BatchActionResult,
} from '@/types';

export const list = (
  params?: ComplaintQueryParams,
): Promise<ComplaintListGrouped> => {
  return request<ComplaintListGrouped>({
    url: '/complaints',
    method: 'GET',
    params,
  });
};

export const getStats = (): Promise<StatResponse> => {
  return request<StatResponse>({
    url: '/complaints/stats/overview',
    method: 'GET',
  });
};

export const getDetail = (id: number): Promise<UpgradeComplaint> => {
  return request<UpgradeComplaint>({
    url: `/complaints/${id}`,
    method: 'GET',
  });
};

export const update = (id: number, data: Partial<UpgradeComplaint>): Promise<UpgradeComplaint> => {
  return request<UpgradeComplaint>({
    url: `/complaints/${id}`,
    method: 'PUT',
    data,
  });
};

export const upgrade = (id: number, payload: UpgradePayload): Promise<void> => {
  return request<void>({
    url: `/complaints/${id}/upgrade`,
    method: 'POST',
    data: payload,
  });
};

export const transfer = (id: number, payload: TransferPayload): Promise<void> => {
  return request<void>({
    url: `/complaints/${id}/transfer`,
    method: 'POST',
    data: payload,
  });
};

export const confirm = (id: number, payload: ConfirmPayload): Promise<void> => {
  return request<void>({
    url: `/complaints/${id}/confirm`,
    method: 'POST',
    data: payload,
  });
};

export const reject = (id: number, payload: RejectPayload): Promise<void> => {
  return request<void>({
    url: `/complaints/${id}/reject`,
    method: 'POST',
    data: payload,
  });
};

export const resubmit = (id: number, payload: ResubmitPayload): Promise<void> => {
  return request<void>({
    url: `/complaints/${id}/resubmit`,
    method: 'POST',
    data: payload,
  });
};

export const batchUpgrade = (data: BatchActionRequest): Promise<BatchActionResult> => {
  return request<BatchActionResult>({
    url: '/complaints/batch-upgrade',
    method: 'POST',
    data,
  });
};

export const batchResubmit = (data: BatchActionRequest): Promise<BatchActionResult> => {
  return request<BatchActionResult>({
    url: '/complaints/batch-resubmit',
    method: 'POST',
    data,
  });
};

export const batchTransfer = (data: BatchActionRequest): Promise<BatchActionResult> => {
  return request<BatchActionResult>({
    url: '/complaints/batch-transfer',
    method: 'POST',
    data,
  });
};

export const batchConfirm = (data: BatchActionRequest): Promise<BatchActionResult> => {
  return request<BatchActionResult>({
    url: '/complaints/batch-confirm',
    method: 'POST',
    data,
  });
};

export const batchReject = (data: BatchActionRequest): Promise<BatchActionResult> => {
  return request<BatchActionResult>({
    url: '/complaints/batch-reject',
    method: 'POST',
    data,
  });
};

export const listOperations = (id: number): Promise<OperationLog[]> => {
  return request<OperationLog[]>({
    url: `/complaints/${id}/operations`,
    method: 'GET',
  });
};
