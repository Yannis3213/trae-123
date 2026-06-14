ROLE_ORDER = {
    "scheduler": 1,
    "guide_supervisor": 2,
    "ops_manager": 3,
}

ROLE_DISPLAY = {
    "scheduler": "计调专员",
    "guide_supervisor": "导游主管",
    "ops_manager": "运营负责人",
}

STATUS_DISPLAY = {
    "draft": "草稿",
    "submitted": "已提交",
    "pending_verification": "待核验",
    "verification_failed": "核验失败",
    "verification_passed": "核验完成",
    "pending_review": "待复核",
    "review_rejected": "复核驳回",
    "review_passed": "复核通过",
    "archived": "已归档",
    "returned_for_correction": "退回补正",
}

STATUS_FLOW = {
    "draft": {
        "scheduler": ["submitted"],
    },
    "submitted": {
        "scheduler": ["pending_verification"],
    },
    "pending_verification": {
        "guide_supervisor": ["verification_passed", "verification_failed"],
    },
    "verification_failed": {
        "guide_supervisor": ["pending_verification", "returned_for_correction"],
        "scheduler": ["returned_for_correction"],
    },
    "verification_passed": {
        "guide_supervisor": ["pending_review"],
    },
    "pending_review": {
        "ops_manager": ["review_passed", "review_rejected", "returned_for_correction"],
    },
    "review_rejected": {
        "ops_manager": ["pending_review", "returned_for_correction"],
    },
    "returned_for_correction": {
        "scheduler": ["pending_verification"],
    },
    "review_passed": {
        "ops_manager": ["archived"],
    },
    "archived": {},
}

EXCEPTION_CATEGORIES = {
    "material": "材料问题",
    "permission": "权限问题",
    "deadline": "时限问题",
    "status": "状态问题",
}

REQUIRED_MATERIALS_BY_TYPE = {
    "旅游签证": ["护照原件", "身份证复印件", "银行流水", "行程单"],
    "商务签证": ["护照原件", "身份证复印件", "银行流水", "在职证明", "邀请函"],
    "留学签证": ["护照原件", "身份证复印件", "银行流水", "录取通知书"],
    "工作签证": ["护照原件", "身份证复印件", "银行流水", "工作合同", "邀请函"],
}
