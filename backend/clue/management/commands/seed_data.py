from django.core.management.base import BaseCommand
from clue.models import User, ClueVerificationForm, AuditTrail, Role, FormStatus


class Command(BaseCommand):
    help = "导入演示数据：三个角色用户、四类线索核查单、审计轨迹"

    def handle(self, *args, **options):
        self.stdout.write("正在清除旧数据...")
        AuditTrail.objects.all().delete()
        ClueVerificationForm.objects.all().delete()
        User.objects.all().delete()

        self.stdout.write("创建演示用户...")
        registrar = User.objects.create(
            username="dengjiyuan",
            display_name="张登记",
            role=Role.REGISTRAR,
        )
        supervisor = User.objects.create(
            username="shenhezhuguan",
            display_name="李审核",
            role=Role.SUPERVISOR,
        )
        reviewer = User.objects.create(
            username="fuhefuzeren",
            display_name="王复核",
            role=Role.REVIEWER,
        )
        self.stdout.write(self.style.SUCCESS(f"  用户: {registrar}, {supervisor}, {reviewer}"))

        self.stdout.write("创建四类演示数据...")
        forms_data = [
            {
                "form_number": "XS-2026-001",
                "clue_source": "群众举报",
                "clue_content": "某小区疑似存在传销窝点，涉及多名人员聚集活动",
                "clue_type": "经济犯罪",
                "involved_person": "赵某",
                "involved_location": "幸福小区3栋201室",
                "status": FormStatus.PENDING,
                "current_handler": registrar,
                "correction_note": "",
                "batch_id": "DEMO-BATCH-001",
            },
            {
                "form_number": "XS-2026-002",
                "clue_source": "视频巡查",
                "clue_content": "某路口夜间多次发生电动车电瓶被盗事件",
                "clue_type": "盗窃",
                "involved_person": "不详",
                "involved_location": "人民路与建设路交叉口",
                "status": FormStatus.APPROVED,
                "current_handler": supervisor,
                "correction_note": "",
                "batch_id": "DEMO-BATCH-001",
            },
            {
                "form_number": "XS-2026-003",
                "clue_source": "上级交办",
                "clue_content": "某物流公司涉嫌非法运输违禁物品",
                "clue_type": "违禁品",
                "involved_person": "钱某",
                "involved_location": "顺达物流园B区12号",
                "status": FormStatus.CORRECTING,
                "current_handler": registrar,
                "correction_note": "涉及人员信息不全，需补充身份证号和联系方式",
                "batch_id": "DEMO-BATCH-002",
            },
            {
                "form_number": "XS-2026-004",
                "clue_source": "110接警",
                "clue_content": "某网吧内有人涉嫌网络诈骗活动",
                "clue_type": "网络犯罪",
                "involved_person": "孙某",
                "involved_location": "星际网吧2楼",
                "status": FormStatus.SYNCED,
                "current_handler": reviewer,
                "correction_note": "",
                "batch_id": "DEMO-BATCH-002",
            },
            {
                "form_number": "XS-2026-005",
                "clue_source": "群众举报",
                "clue_content": "某商铺疑似销售假冒注册商标商品",
                "clue_type": "假冒伪劣",
                "involved_person": "周某",
                "involved_location": "步行街18号",
                "status": FormStatus.REJECTED,
                "current_handler": registrar,
                "correction_note": "线索描述过于模糊，无法定位具体违法事实",
                "batch_id": "DEMO-BATCH-003",
            },
            {
                "form_number": "XS-2026-006",
                "clue_source": "110接警",
                "clue_content": "某出租屋深夜有异常噪音和异味，疑似制毒窝点",
                "clue_type": "毒品犯罪",
                "involved_person": "吴某",
                "involved_location": "老城区和平巷7号3楼",
                "status": FormStatus.PENDING,
                "current_handler": registrar,
                "correction_note": "",
                "batch_id": "DEMO-BATCH-003",
            },
        ]
        forms = []
        for fd in forms_data:
            f = ClueVerificationForm.objects.create(**fd)
            forms.append(f)

        self.stdout.write(self.style.SUCCESS(f"  创建了 {len(forms)} 条线索核查单"))

        self.stdout.write("创建审计轨迹...")
        audit_data = [
            (forms[0], registrar, "batch_import", "", FormStatus.PENDING, "批量导入-群众举报线索"),
            (forms[1], registrar, "batch_import", "", FormStatus.PENDING, "批量导入-视频巡查线索"),
            (forms[1], supervisor, "approve", FormStatus.PENDING, FormStatus.APPROVED, "审核通过，线索清晰可查"),
            (forms[2], registrar, "batch_import", "", FormStatus.PENDING, "批量导入-上级交办线索"),
            (forms[2], supervisor, "reject", FormStatus.PENDING, FormStatus.CORRECTING, "人员信息缺失，需补正"),
            (forms[2], registrar, "correct", FormStatus.PENDING, FormStatus.CORRECTING, "补正：补充人员身份证号"),
            (forms[3], registrar, "batch_import", "", FormStatus.PENDING, "批量导入-110接警线索"),
            (forms[3], supervisor, "approve", FormStatus.PENDING, FormStatus.APPROVED, "审核通过"),
            (forms[3], reviewer, "review", FormStatus.APPROVED, FormStatus.SYNCED, "复核完成，已同步归档"),
            (forms[4], registrar, "batch_import", "", FormStatus.PENDING, "批量导入-群众举报线索"),
            (forms[4], supervisor, "reject", FormStatus.PENDING, FormStatus.REJECTED, "线索描述不清晰，驳回补正"),
            (forms[5], registrar, "batch_import", "", FormStatus.PENDING, "批量导入-110接警线索"),
        ]
        for form, operator, action, from_s, to_s, remark in audit_data:
            AuditTrail.objects.create(
                form=form,
                operator=operator,
                action=action,
                from_status=from_s,
                to_status=to_s,
                remark=remark,
                batch_id=form.batch_id,
            )
        self.stdout.write(self.style.SUCCESS(f"  创建了 {len(audit_data)} 条审计轨迹"))
        self.stdout.write(self.style.SUCCESS("Seed 数据导入完成!"))
        self.stdout.write("\n演示账号:")
        self.stdout.write(f"  线索核查登记员: {registrar.username} (ID: {registrar.id})")
        self.stdout.write(f"  线索核查审核主管: {supervisor.username} (ID: {supervisor.id})")
        self.stdout.write(f"  派出所复核负责人: {reviewer.username} (ID: {reviewer.id})")
