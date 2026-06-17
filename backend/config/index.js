module.exports = {
  port: 8009,
  dbPath: './data/vehicle-applications.db',
  cors: {
    origin: 'http://localhost:3009',
    credentials: true
  },
  roles: {
    ADMIN_STAFF: 'admin_staff',
    LOGISTICS_SUPERVISOR: 'logistics_supervisor',
    ADMIN_MANAGER: 'admin_manager'
  },
  status: {
    DRAFT: '草稿',
    PENDING_REVIEW: '待复核',
    ARCHIVED: '已归档',
    RETURNED: '已退回'
  },
  exceptionTypes: {
    MISSING_MATERIALS: '缺材料',
    OVERDUE: '逾期',
    RETURNED: '退回',
    CONFLICT: '并发冲突',
    DATA_MISMATCH: '数据不一致'
  },
  modules: {
    VEHICLE_APPLICATION: '用车申请',
    VEHICLE_DISPATCH: '车辆调度',
    MILEAGE_WRITEBACK: '里程回写'
  }
}
