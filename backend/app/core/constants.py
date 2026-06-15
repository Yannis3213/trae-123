from enum import Enum


class Role(str, Enum):
    ENTERPRISE_CUSTOMER_SERVICE = "enterprise_customer_service"
    ENGINEERING_SUPERVISOR = "engineering_supervisor"
    PARK_MANAGER = "park_manager"


ROLE_NAMES = {
    Role.ENTERPRISE_CUSTOMER_SERVICE: "企业客服",
    Role.ENGINEERING_SUPERVISOR: "工程主管",
    Role.PARK_MANAGER: "园区经理",
}


class BillStatus(str, Enum):
    PENDING_ASSIGN = "pending_assign"
    ASSIGNED = "assigned"
    IN_PROCESS = "in_process"
    TRANSFERRED = "transferred"
    MATERIALS_MISSING = "materials_missing"
    OVERDUE = "overdue"
    RETURNED = "returned"
    RECTIFIED = "rectified"
    REVIEWED = "reviewed"
    VISITED = "visited"
    APPROVED = "approved"
    REJECTED = "rejected"
    PAID = "paid"
    CANCELLED = "cancelled"


STATUS_NAMES = {
    BillStatus.PENDING_ASSIGN: "待分派",
    BillStatus.ASSIGNED: "已分派",
    BillStatus.IN_PROCESS: "处理中",
    BillStatus.TRANSFERRED: "已转办",
    BillStatus.MATERIALS_MISSING: "缺材料",
    BillStatus.OVERDUE: "已逾期",
    BillStatus.RETURNED: "已退回",
    BillStatus.RECTIFIED: "已补正",
    BillStatus.REVIEWED: "已复核",
    BillStatus.VISITED: "已回访",
    BillStatus.APPROVED: "已通过",
    BillStatus.REJECTED: "已驳回",
    BillStatus.PAID: "已缴费",
    BillStatus.CANCELLED: "已取消",
}


class ProcessModule(str, Enum):
    METER_READING = "meter_reading"
    BILL_GENERATION = "bill_generation"
    PAYMENT_VERIFICATION = "payment_verification"


MODULE_NAMES = {
    ProcessModule.METER_READING: "能耗抄表",
    ProcessModule.BILL_GENERATION: "账单生成",
    ProcessModule.PAYMENT_VERIFICATION: "缴费核销",
}


class OperationType(str, Enum):
    CREATE = "create"
    UPDATE = "update"
    ASSIGN = "assign"
    TRANSFER = "transfer"
    PROCESS = "process"
    RETURN = "return"
    RECTIFY = "rectify"
    REVIEW = "review"
    APPROVE = "approve"
    REJECT = "reject"
    VISIT = "visit"
    PAY = "pay"
    IMPORT = "import"
    EXPORT = "export"
    BATCH_PROCESS = "batch_process"
    MATERIALS_MISSING = "materials_missing"


OPERATION_NAMES = {
    OperationType.CREATE: "创建",
    OperationType.UPDATE: "更新",
    OperationType.ASSIGN: "分派",
    OperationType.TRANSFER: "转办",
    OperationType.PROCESS: "处理",
    OperationType.RETURN: "退回",
    OperationType.RECTIFY: "补正",
    OperationType.REVIEW: "复核",
    OperationType.APPROVE: "通过",
    OperationType.REJECT: "驳回",
    OperationType.VISIT: "回访",
    OperationType.PAY: "缴费",
    OperationType.IMPORT: "导入",
    OperationType.EXPORT: "导出",
    OperationType.BATCH_PROCESS: "批量处理",
    OperationType.MATERIALS_MISSING: "缺材料",
}


class EnergyType(str, Enum):
    ELECTRICITY = "electricity"
    WATER = "water"
    GAS = "gas"
    HEAT = "heat"


ENERGY_TYPE_NAMES = {
    EnergyType.ELECTRICITY: "电费",
    EnergyType.WATER: "水费",
    EnergyType.GAS: "燃气费",
    EnergyType.HEAT: "供暖费",
}


STATUS_TRANSITIONS = {
    Role.ENTERPRISE_CUSTOMER_SERVICE: {
        BillStatus.PENDING_ASSIGN: [BillStatus.ASSIGNED, BillStatus.IN_PROCESS],
        BillStatus.ASSIGNED: [BillStatus.IN_PROCESS, BillStatus.TRANSFERRED, BillStatus.MATERIALS_MISSING, BillStatus.RETURNED],
        BillStatus.IN_PROCESS: [BillStatus.TRANSFERRED, BillStatus.MATERIALS_MISSING, BillStatus.RETURNED],
        BillStatus.RETURNED: [BillStatus.IN_PROCESS, BillStatus.TRANSFERRED],
        BillStatus.MATERIALS_MISSING: [BillStatus.IN_PROCESS, BillStatus.RETURNED],
        BillStatus.RECTIFIED: [BillStatus.IN_PROCESS, BillStatus.TRANSFERRED],
    },
    Role.ENGINEERING_SUPERVISOR: {
        BillStatus.TRANSFERRED: [BillStatus.IN_PROCESS, BillStatus.REVIEWED, BillStatus.MATERIALS_MISSING, BillStatus.RETURNED],
        BillStatus.MATERIALS_MISSING: [BillStatus.IN_PROCESS, BillStatus.REVIEWED, BillStatus.RETURNED],
        BillStatus.IN_PROCESS: [BillStatus.REVIEWED, BillStatus.MATERIALS_MISSING, BillStatus.RETURNED],
        BillStatus.RETURNED: [BillStatus.IN_PROCESS, BillStatus.REVIEWED],
    },
    Role.PARK_MANAGER: {
        BillStatus.REVIEWED: [BillStatus.PAID, BillStatus.RETURNED],
        BillStatus.PAID: [BillStatus.VISITED, BillStatus.RETURNED],
        BillStatus.RETURNED: [BillStatus.IN_PROCESS],
        BillStatus.OVERDUE: [BillStatus.RETURNED, BillStatus.IN_PROCESS],
        BillStatus.VISITED: [],
    },
}

REQUIRED_EVIDENCE = {
    BillStatus.TRANSFERRED: ["transfer_note"],
    BillStatus.MATERIALS_MISSING: ["missing_materials"],
    BillStatus.REVIEWED: ["meter_photo", "onsite_verification"],
    BillStatus.PAID: ["payment_voucher"],
    BillStatus.VISITED: ["visit_record"],
    BillStatus.RETURNED: ["return_reason"],
}
