import os
import django

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "aquaculture.settings")
django.setup()

from django.contrib.auth.models import User
from feeding.models import FeedingRecord, FeedingAttachment, StateTransition, AuditNote

ROLE_USER_MAP = {
    "pond_manager": "zhangwei",
    "water_engineer": "lishui",
    "base_director": "wangchang",
}

for uname, fname in [("zhangwei", "塘口管理员"), ("lishui", "水质工程师"), ("wangchang", "基地负责人")]:
    u, c = User.objects.get_or_create(username=uname, defaults={"first_name": fname})
    if c:
        u.set_password("admin123")
        u.save()
    print(f"{uname}: created={c}")

if FeedingRecord.objects.count() == 0:
    pm = User.objects.get(username="zhangwei")
    we = User.objects.get(username="lishui")
    bd = User.objects.get(username="wangchang")

    seeds = [
        dict(pond_name="1号塘", feeding_date="2026-06-15", feed_type="配合饲料A", feed_quantity=150, category="smooth", status="draft", current_handler_role="pond_manager", current_handler=pm, is_urgent=False, is_overdue=False, feeding_plan_summary="按计划投喂配合饲料A，总量150kg", execution_summary="实际投喂完成率100%", material_summary="用料核算：150kg配合饲料A，成本约4500元", created_by=pm),
        dict(pond_name="2号塘", feeding_date="2026-06-14", feed_type="配合饲料B", feed_quantity=200, category="shortage", status="pending_review", current_handler_role="water_engineer", current_handler=we, is_urgent=True, is_overdue=False, feeding_plan_summary="计划投喂配合饲料B 250kg，因库存不足调整为200kg", execution_summary="缺料50kg，已申请补货", material_summary="用料核算：200kg配合饲料B，缺口50kg待补", created_by=pm),
        dict(pond_name="3号塘", feeding_date="2026-06-13", feed_type="鲜活饵料", feed_quantity=80, category="overtime", status="pending_review", current_handler_role="water_engineer", current_handler=we, is_urgent=False, is_overdue=True, feeding_plan_summary="计划下午2点投喂鲜活饵料80kg", execution_summary="因设备故障延迟至下午5点投喂，超时3小时", material_summary="用料核算：80kg鲜活饵料，成本约6400元", created_by=pm),
        dict(pond_name="4号塘", feeding_date="2026-06-12", feed_type="配合饲料C", feed_quantity=120, category="returned", status="draft", current_handler_role="pond_manager", current_handler=pm, is_urgent=True, is_overdue=False, feeding_plan_summary="投喂计划已退回，需补正后重新提交", execution_summary="水质工程师退回：投喂量与水质监测数据不符", material_summary="用料核算：待补正", created_by=pm),
        dict(pond_name="5号塘", feeding_date="2026-06-11", feed_type="配合饲料A", feed_quantity=180, category="conflict", status="archived", current_handler_role="base_director", current_handler=bd, is_urgent=False, is_overdue=False, feeding_plan_summary="计划投喂配合饲料A 180kg", execution_summary="系统并发操作导致状态冲突，已手动修复", material_summary="用料核算：180kg配合饲料A，成本约5400元", created_by=pm),
    ]

    for data in seeds:
        r = FeedingRecord.objects.create(**data)
        FeedingAttachment.objects.create(record=r, file_name=f"投喂记录_{r.pond_name}_{r.feeding_date}.pdf", file_type="application/pdf", uploaded_by=pm)
        FeedingAttachment.objects.create(record=r, file_name=f"水质报告_{r.pond_name}_{r.feeding_date}.xlsx", file_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", uploaded_by=we if r.status != "draft" else pm)
        AuditNote.objects.create(record=r, role="pond_manager", author=pm, content=f"[创建记录] 塘口{r.pond_name}，{r.feed_type} {r.feed_quantity}kg")
        print(f"Created: {r.pond_name} ({r.category})")

    r1 = FeedingRecord.objects.get(pond_name="1号塘")
    AuditNote.objects.create(record=r1, role="pond_manager", author=pm, content="[草稿编辑] 填写投喂计划和执行登记")

    r2 = FeedingRecord.objects.get(pond_name="2号塘")
    StateTransition.objects.create(record=r2, from_status="draft", to_status="pending_review", handler_role="pond_manager", handler=pm, note="塘口管理员提交处理")
    AuditNote.objects.create(record=r2, role="pond_manager", author=pm, content="[提交处理] 缺料情况已标注，提交水质工程师复核")
    AuditNote.objects.create(record=r2, role="water_engineer", author=we, content="[复核中] 缺料50kg需要确认补货计划")

    r3 = FeedingRecord.objects.get(pond_name="3号塘")
    StateTransition.objects.create(record=r3, from_status="draft", to_status="pending_review", handler_role="pond_manager", handler=pm, note="塘口管理员提交处理")
    AuditNote.objects.create(record=r3, role="pond_manager", author=pm, content="[提交处理] 超时3小时已记录，提交水质工程师复核")
    AuditNote.objects.create(record=r3, role="water_engineer", author=we, content="[复核中] 超时原因需核实，水质影响评估中")

    r4 = FeedingRecord.objects.get(pond_name="4号塘")
    StateTransition.objects.create(record=r4, from_status="draft", to_status="pending_review", handler_role="pond_manager", handler=pm, note="塘口管理员首次提交")
    StateTransition.objects.create(record=r4, from_status="pending_review", to_status="draft", handler_role="water_engineer", handler=we, note="[退回补正] 投喂量与水质监测数据不符，请核实后重新提交")
    AuditNote.objects.create(record=r4, role="pond_manager", author=pm, content="[创建记录] 4号塘投喂配合饲料C 120kg")
    AuditNote.objects.create(record=r4, role="water_engineer", author=we, content="[退回补正] 投喂量与水质监测数据不符，请核实后重新提交")
    AuditNote.objects.create(record=r4, role="pond_manager", author=pm, content="[收到退回] 准备补正投喂数据")

    r5 = FeedingRecord.objects.get(pond_name="5号塘")
    StateTransition.objects.create(record=r5, from_status="draft", to_status="pending_review", handler_role="pond_manager", handler=pm, note="塘口管理员提交处理")
    StateTransition.objects.create(record=r5, from_status="pending_review", to_status="archived", handler_role="water_engineer", handler=we, note="水质工程师复核通过")
    StateTransition.objects.create(record=r5, from_status="archived", to_status="archived", handler_role="base_director", handler=bd, note="基地负责人终审确认")
    AuditNote.objects.create(record=r5, role="pond_manager", author=pm, content="[创建记录] 5号塘投喂配合饲料A 180kg")
    AuditNote.objects.create(record=r5, role="water_engineer", author=we, content="[复核通过] 水质指标正常，投喂量合理")
    AuditNote.objects.create(record=r5, role="water_engineer", author=we, content="[状态冲突修复] 并发操作导致重复提交，已手动修复状态")
    AuditNote.objects.create(record=r5, role="base_director", author=bd, content="[基地负责人终审确认] 确认归档完成，状态冲突已修复")

    for rec, ver in [("1号塘", 2), ("2号塘", 2), ("3号塘", 2), ("4号塘", 3), ("5号塘", 4)]:
        r = FeedingRecord.objects.get(pond_name=rec)
        r.version = ver
        r.save(update_fields=["version"])

    print("Seed data created successfully!")
else:
    print("Data already exists, skipping seed")
