import { request } from './request';
import {
  LeaseApplication,
  LeaseFilter,
  PageResult,
  ProcessTrace,
  BatchProcessResult,
  ProcessStage,
} from '@/types';

export interface CreateLeaseParams {
  tenantName: string;
  idCardNo: string;
  phone: string;
  roomNo: string;
  roomType: string;
  monthlyRent: number;
  leaseMonths: number;
  startDate: string;
  endDate: string;
  remark?: string;
  attachments?: Array<{
    fileName: string;
    fileType: string;
    fileSize: number;
  }>;
}

export interface AdvanceStageParams {
  leaseId: string;
  stage: ProcessStage;
  data?: Record<string, any>;
  remark?: string;
  version?: number;
}

export interface ApproveParams {
  remark?: string;
  version?: number;
}

export interface RejectParams {
  rejectionReason: string;
  missingDocList?: string[];
  remark?: string;
  version?: number;
}

export interface SyncParams {
  remark?: string;
  version?: number;
}

export interface BatchProcessParams {
  leaseIds: string[];
  targetStatus: string;
  remark?: string;
}

export interface UploadAttachmentParams {
  leaseApplicationId: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  remark?: string;
}

export const getLeaseList = (params: LeaseFilter) => {
  return request.get<PageResult<LeaseApplication>>('/lease-applications', params);
};

export const getLeaseDetail = (id: string) => {
  return request.get<LeaseApplication>(`/lease-applications/${id}`);
};

export const createLease = (params: CreateLeaseParams) => {
  return request.post<LeaseApplication>('/lease-applications', params);
};

export const advanceStage = (id: string, params: AdvanceStageParams) => {
  return request.patch<LeaseApplication>(`/lease-applications/${id}/advance-stage`, params);
};

export const approveLease = (id: string, params?: ApproveParams) => {
  return request.patch<LeaseApplication>(`/lease-applications/${id}/approve`, params || {});
};

export const rejectLease = (id: string, params: RejectParams) => {
  return request.patch<LeaseApplication>(`/lease-applications/${id}/reject`, params);
};

export const syncLease = (id: string, params?: SyncParams) => {
  return request.patch<LeaseApplication>(`/lease-applications/${id}/sync`, params || {});
};

export const batchProcessLease = (params: BatchProcessParams) => {
  return request.post<BatchProcessResult>('/lease-applications/batch-process', params);
};

export const getLeaseTraces = (id: string) => {
  return request.get<ProcessTrace[]>(`/lease-applications/${id}/traces`);
};

export const uploadAttachment = (params: UploadAttachmentParams) => {
  return request.post<import('@/types').Attachment>('/attachments', params);
};

export const getAttachments = (leaseId: string) => {
  return request.get<import('@/types').Attachment[]>(`/attachments/lease/${leaseId}`);
};

export const deleteAttachment = (id: string) => {
  return request.delete(`/attachments/${id}`);
};
