export enum UserRole {
  RENTAL_CLERK = '租务专员',
  MAINTENANCE_COORDINATOR = '维修协调员',
  STORE_MANAGER = '门店经理',
  ADMIN = '系统管理员',
}

export enum LeaseStatus {
  PENDING = '待审核',
  APPROVED = '审核通过',
  SYNCED = '已同步',
}

export enum ProcessStage {
  TENANT_SIGNING = '租客签约',
  ROOM_STATUS_CONFIRM = '房态确认',
  CHECKIN_HANDOVER = '入住交接',
}

export enum ExceptionType {
  MATERIAL = '材料问题',
  PERMISSION = '权限问题',
  TIMELIMIT = '时限问题',
  STATUS = '状态问题',
}
