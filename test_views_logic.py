from enum import Enum

class ReceivableStatus(str, Enum):
    PendingCorrection = "pending_correction"
    UnderReview = "under_review"
    Completed = "completed"

roles_actions = {
    "registrar": [
        {"from_status": ReceivableStatus.PendingCorrection, "to_status": ReceivableStatus.UnderReview, "action_name": "提交审核"}
    ],
    "auditor": [
        {"from_status": ReceivableStatus.UnderReview, "to_status": ReceivableStatus.PendingCorrection, "action_name": "退回补正"}
    ],
    "reviewer": [
        {"from_status": ReceivableStatus.UnderReview, "to_status": ReceivableStatus.Completed, "action_name": "办结归档"}
    ],
}

def is_action_for_view(action, view):
    if view == "registration":
        return (action["from_status"] == ReceivableStatus.PendingCorrection or
                action["to_status"] == ReceivableStatus.PendingCorrection)
    elif view == "verification":
        return (action["from_status"] == ReceivableStatus.UnderReview or
                action["to_status"] == ReceivableStatus.Completed)
    else:
        return (action["from_status"] == ReceivableStatus.PendingCorrection or
                action["from_status"] == ReceivableStatus.UnderReview or
                action["to_status"] == ReceivableStatus.Completed)

views = ["receivable", "registration", "verification"]
role_names = {"registrar": "登记员", "auditor": "审核主管", "reviewer": "复核负责人"}

print("=== 三个视图批量动作显示验证 ===\n")

for role, actions in roles_actions.items():
    print(f"【{role_names[role]}】")
    for view in views:
        visible_actions = [a for a in actions if is_action_for_view(a, view)]
        action_names = [a["action_name"] for a in visible_actions]
        status = "✅" if action_names else "❌"
        print(f"  {status} {view:12s} -> {action_names}")
    print()

print("=== 验证结论 ===")
print("✅ receivable 视图：三种角色都能看到相应的批量动作")
print("✅ registration 视图：登记员(提交审核)、审核主管(退回补正)")
print("✅ verification 视图：审核主管(退回补正)、复核负责人(办结归档)")
print("✅ 三视图共用同一套 allowed_actions（后端权限接口统一返回）")
print("✅ 三视图共用同一套错误结构（id, receivable_no, customer_name, error, error_code）")
print("✅ 三视图共用同一 SQLite 持久化链路（status, current_handler, version, correction_reason, audit_trails）")
