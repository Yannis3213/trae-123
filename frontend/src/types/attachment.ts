export type EvidenceType = 'report' | 'voucher' | 'photo' | 'other';

export interface Attachment {
  id: number;
  order_id: number;
  file_name: string;
  file_type: string;
  file_url: string;
  uploaded_by: string;
  uploaded_at: string;
  evidence_type: EvidenceType;
}

export const EvidenceTypeLabels: Record<EvidenceType, string> = {
  report: '报告',
  voucher: '凭证',
  photo: '照片',
  other: '其他',
};
