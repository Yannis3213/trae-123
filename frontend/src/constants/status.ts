export enum InvitationStage {
  MEDIA_INVITATION = 'media_invitation',
  GUEST_CONFIRMATION = 'guest_confirmation',
  INVITATION_REGISTRATION = 'invitation_registration',
}

export enum InvitationStatus {
  DRAFT = 'draft',
  PENDING_SUBMIT = 'pending_submit',
  PENDING_REVIEW = 'pending_review',
  RETURNED_FOR_CORRECTION = 'returned_for_correction',
  IN_PROGRESS = 'in_progress',
  MATERIALS_MISSING = 'materials_missing',
  TIMEOUT = 'timeout',
  STATUS_CONFLICT = 'status_conflict',
  PENDING_FINAL_REVIEW = 'pending_final_review',
  ARCHIVED = 'archived',
  REJECTED = 'rejected',
}

export const STAGE_NAMES: Record<InvitationStage, string> = {
  [InvitationStage.MEDIA_INVITATION]: '媒体邀约',
  [InvitationStage.GUEST_CONFIRMATION]: '嘉宾确认',
  [InvitationStage.INVITATION_REGISTRATION]: '媒体邀约单登记',
};

export const STATUS_NAMES: Record<InvitationStatus, string> = {
  [InvitationStatus.DRAFT]: '草稿',
  [InvitationStatus.PENDING_SUBMIT]: '待提交',
  [InvitationStatus.PENDING_REVIEW]: '待主管审核',
  [InvitationStatus.RETURNED_FOR_CORRECTION]: '退回补正',
  [InvitationStatus.IN_PROGRESS]: '办理中',
  [InvitationStatus.MATERIALS_MISSING]: '缺料待补',
  [InvitationStatus.TIMEOUT]: '超时未处理',
  [InvitationStatus.STATUS_CONFLICT]: '状态冲突',
  [InvitationStatus.PENDING_FINAL_REVIEW]: '待复核归档',
  [InvitationStatus.ARCHIVED]: '已归档',
  [InvitationStatus.REJECTED]: '已驳回',
};

export const STATUS_COLORS: Record<InvitationStatus, string> = {
  [InvitationStatus.DRAFT]: 'default',
  [InvitationStatus.PENDING_SUBMIT]: 'default',
  [InvitationStatus.PENDING_REVIEW]: 'processing',
  [InvitationStatus.RETURNED_FOR_CORRECTION]: 'warning',
  [InvitationStatus.IN_PROGRESS]: 'processing',
  [InvitationStatus.MATERIALS_MISSING]: 'warning',
  [InvitationStatus.TIMEOUT]: 'error',
  [InvitationStatus.STATUS_CONFLICT]: 'error',
  [InvitationStatus.PENDING_FINAL_REVIEW]: 'processing',
  [InvitationStatus.ARCHIVED]: 'success',
  [InvitationStatus.REJECTED]: 'error',
};

export const ATTACHMENT_TYPE_NAMES: Record<string, string> = {
  invitation_letter: '媒体邀请函',
  media_credential: '媒体资质证明',
  guest_confirm_doc: '嘉宾确认函',
  interview_agenda: '采访议程',
  evidence: '证据材料',
  other: '其他附件',
};

export const ACTION_NAMES: Record<string, string> = {
  create: '创建',
  submit: '提交审核',
  review: '审核通过',
  return: '退回补正',
  process: '办理中',
  supplement: '补正材料',
  mark_timeout: '标记超时',
  mark_conflict: '标记冲突',
  submit_final: '提交复核',
  archive: '复核归档',
  reject: '驳回',
  update_evidence: '更新证据',
  update_exception: '更新异常',
};

export const STAGE_STATUS_FLOW: Record<
  InvitationStage,
  InvitationStatus[]
> = {
  [InvitationStage.MEDIA_INVITATION]: [
    InvitationStatus.DRAFT,
    InvitationStatus.PENDING_SUBMIT,
    InvitationStatus.PENDING_REVIEW,
    InvitationStatus.RETURNED_FOR_CORRECTION,
    InvitationStatus.MATERIALS_MISSING,
    InvitationStatus.TIMEOUT,
    InvitationStatus.STATUS_CONFLICT,
  ],
  [InvitationStage.GUEST_CONFIRMATION]: [
    InvitationStatus.IN_PROGRESS,
    InvitationStatus.PENDING_REVIEW,
    InvitationStatus.RETURNED_FOR_CORRECTION,
    InvitationStatus.MATERIALS_MISSING,
    InvitationStatus.TIMEOUT,
    InvitationStatus.STATUS_CONFLICT,
  ],
  [InvitationStage.INVITATION_REGISTRATION]: [
    InvitationStatus.IN_PROGRESS,
    InvitationStatus.PENDING_FINAL_REVIEW,
    InvitationStatus.RETURNED_FOR_CORRECTION,
    InvitationStatus.MATERIALS_MISSING,
    InvitationStatus.ARCHIVED,
    InvitationStatus.REJECTED,
  ],
};
