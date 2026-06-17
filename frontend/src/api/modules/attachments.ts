import { get, post, del } from '../client';
import type { Attachment, BusinessType, CreateAttachmentRequest } from '../../types';

export const attachmentsApi = {
  list(business_type: BusinessType, business_id: string) {
    return get<Attachment[]>(`/attachments/${business_type}/${business_id}`);
  },

  create(data: CreateAttachmentRequest) {
    return post<Attachment>('/attachments', data);
  },

  remove(id: string) {
    return del<void>(`/attachments/${id}`);
  },
};
