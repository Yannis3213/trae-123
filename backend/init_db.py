from datetime import datetime, timedelta
from database import engine, SessionLocal, Base
from models import User, HerbAcceptance, OperationLog, CorrectionRecord, EvidenceRecord


def init_db():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()

    try:
        if db.query(User).count() == 0:
            users = [
                User(username="register", password="123456", full_name="张登记", role="药材验收登记员"),
                User(username="auditor", password="123456", full_name="李审核", role="药材验收审核主管"),
                User(username="reviewer", password="123456", full_name="王复核", role="中医馆复核负责人"),
                User(username="assistant", password="123456", full_name="赵助理", role="接诊助理"),
                User(username="doctor", password="123456", full_name="孙医师", role="坐诊医师"),
                User(username="pharmacy", password="123456", full_name="钱药房", role="药房管理员"),
            ]
            db.add_all(users)
            db.commit()
            print("演示账号已创建")

        if db.query(HerbAcceptance).count() == 0:
            now = datetime.now()
            samples = [
                HerbAcceptance(
                    order_no="YA20260601001",
                    herb_name="当归",
                    batch_no="DG20260501",
                    quantity=50,
                    unit="kg",
                    supplier="甘肃岷县药材合作社",
                    incoming_date=now - timedelta(days=5),
                    expected_date=now + timedelta(days=2),
                    status="待分派",
                    current_role="药材验收登记员",
                    is_expiring=True,
                    evidence_complete=True,
                    created_by="赵助理"
                ),
                HerbAcceptance(
                    order_no="YA20260601002",
                    herb_name="黄芪",
                    batch_no="HQ20260415",
                    quantity=80,
                    unit="kg",
                    supplier="内蒙古黄芪基地",
                    incoming_date=now - timedelta(days=15),
                    expected_date=now - timedelta(days=3),
                    status="已转办",
                    current_role="药材验收审核主管",
                    is_overdue=True,
                    evidence_complete=True,
                    abnormal_reason="验收超时；主管退回，需补正：验收逾期，请说明原因",
                    correction_count=1,
                    created_by="赵助理"
                ),
                HerbAcceptance(
                    order_no="YA20260601003",
                    herb_name="枸杞子",
                    batch_no="GQZ20260520",
                    quantity=30,
                    unit="kg",
                    supplier="宁夏中宁枸杞园",
                    incoming_date=now - timedelta(days=2),
                    expected_date=now + timedelta(days=5),
                    status="已转办",
                    current_role="药材验收审核主管",
                    evidence_complete=False,
                    abnormal_reason="缺少：质检报告；主管退回，需补正：药材含水量超标，需重新检测",
                    correction_count=3,
                    created_by="赵助理"
                ),
                HerbAcceptance(
                    order_no="YA20260601004",
                    herb_name="川芎",
                    batch_no="CX20260510",
                    quantity=45,
                    unit="kg",
                    supplier="四川都江堰药材市场",
                    incoming_date=now - timedelta(days=1),
                    expected_date=now + timedelta(days=7),
                    status="待分派",
                    current_role="药材验收登记员",
                    evidence_complete=True,
                    created_by="赵助理"
                ),
                HerbAcceptance(
                    order_no="YA20260601005",
                    herb_name="白芍",
                    batch_no="BS20260428",
                    quantity=60,
                    unit="kg",
                    supplier="安徽亳州药材市场",
                    incoming_date=now - timedelta(days=10),
                    expected_date=now - timedelta(days=1),
                    status="已转办",
                    current_role="药材验收审核主管",
                    is_overdue=True,
                    evidence_complete=True,
                    abnormal_reason="验收超时；主管退回，需补正：验收超时，请说明延误原因",
                    correction_count=1,
                    created_by="赵助理"
                ),
                HerbAcceptance(
                    order_no="YA20260601006",
                    herb_name="熟地黄",
                    batch_no="SDH20260515",
                    quantity=25,
                    unit="kg",
                    supplier="河南焦作四大怀药基地",
                    incoming_date=now - timedelta(days=3),
                    expected_date=now + timedelta(days=4),
                    status="待分派",
                    current_role="药材验收登记员",
                    is_expiring=True,
                    evidence_complete=False,
                    abnormal_reason="缺少：资质证明",
                    created_by="赵助理"
                ),
                HerbAcceptance(
                    order_no="YA20260601007",
                    herb_name="甘草",
                    batch_no="GC20260508",
                    quantity=100,
                    unit="kg",
                    supplier="内蒙古鄂尔多斯甘草基地",
                    incoming_date=now - timedelta(days=8),
                    expected_date=now - timedelta(days=5),
                    status="已转办",
                    current_role="药材验收审核主管",
                    is_overdue=True,
                    evidence_complete=True,
                    abnormal_reason="验收逾期；主管退回，需补正：产地证明不清晰；复核退回，需补正：产地证明二维码无法扫描验证",
                    correction_count=3,
                    created_by="赵助理"
                ),
                HerbAcceptance(
                    order_no="YA20260601008",
                    herb_name="金银花",
                    batch_no="JYH20260525",
                    quantity=20,
                    unit="kg",
                    supplier="山东平邑金银花合作社",
                    incoming_date=now - timedelta(days=12),
                    expected_date=now - timedelta(days=7),
                    status="已回访",
                    current_role="中医馆复核负责人",
                    evidence_complete=True,
                    created_by="赵助理"
                ),
            ]
            db.add_all(samples)
            db.commit()
            print("药材验收单样例已创建（共8条）")

            op_logs = [
                OperationLog(
                    acceptance_id=1, operator_name="赵助理", operator_role="接诊助理",
                    action="提交入库", from_status=None, to_status="待分派",
                    remark="药材入库登记完成，共50kg当归"
                ),
                OperationLog(
                    acceptance_id=1, operator_name="孙医师", operator_role="坐诊医师",
                    action="医师确认", from_status="待分派", to_status="待分派",
                    remark="已确认该批次药材符合处方使用标准，同意验收"
                ),

                OperationLog(
                    acceptance_id=2, operator_name="赵助理", operator_role="接诊助理",
                    action="提交入库", from_status=None, to_status="待分派",
                    remark="黄芪批次入库，80kg，产地内蒙古"
                ),
                OperationLog(
                    acceptance_id=2, operator_name="孙医师", operator_role="坐诊医师",
                    action="医师确认", from_status="待分派", to_status="待分派",
                    remark="确认合格，可用于处方调配"
                ),
                OperationLog(
                    acceptance_id=2, operator_name="张登记", operator_role="药材验收登记员",
                    action="转办", from_status="待分派", to_status="已转办",
                    remark="材料齐全，转审核主管办理"
                ),
                OperationLog(
                    acceptance_id=2, operator_name="李审核", operator_role="药材验收审核主管",
                    action="退回补正", from_status="已转办", to_status="已转办",
                    remark="退回补正：验收逾期，请说明原因"
                ),

                OperationLog(
                    acceptance_id=3, operator_name="赵助理", operator_role="接诊助理",
                    action="提交入库", from_status=None, to_status="待分派",
                    remark="枸杞子入库，30kg，宁夏中宁产"
                ),
                OperationLog(
                    acceptance_id=3, operator_name="孙医师", operator_role="坐诊医师",
                    action="医师确认", from_status="待分派", to_status="待分派",
                    remark="颗粒饱满，色泽正常，确认通过"
                ),
                OperationLog(
                    acceptance_id=3, operator_name="张登记", operator_role="药材验收登记员",
                    action="转办", from_status="待分派", to_status="已转办",
                    remark="初审完成，附入库单"
                ),
                OperationLog(
                    acceptance_id=3, operator_name="李审核", operator_role="药材验收审核主管",
                    action="退回补正", from_status="已转办", to_status="已转办",
                    remark="退回补正：缺少质检报告，需补充"
                ),
                OperationLog(
                    acceptance_id=3, operator_name="张登记", operator_role="药材验收登记员",
                    action="补正提交", from_status="已转办", to_status="已转办",
                    remark="补正提交：已联系供应商，质检报告3日内送达"
                ),
                OperationLog(
                    acceptance_id=3, operator_name="李审核", operator_role="药材验收审核主管",
                    action="退回补正", from_status="已转办", to_status="已转办",
                    remark="退回补正：药材含水量超标，需重新检测"
                ),
                OperationLog(
                    acceptance_id=3, operator_name="钱药房", operator_role="药房管理员",
                    action="药房确认", from_status="已转办", to_status="已转办",
                    remark="已做入库前抽检，等待检测报告"
                ),

                OperationLog(
                    acceptance_id=4, operator_name="赵助理", operator_role="接诊助理",
                    action="提交入库", from_status=None, to_status="待分派",
                    remark="川芎入库，45kg，四川都江堰产"
                ),
                OperationLog(
                    acceptance_id=4, operator_name="孙医师", operator_role="坐诊医师",
                    action="医师确认", from_status="待分派", to_status="待分派",
                    remark="香气浓郁，确认质量合格"
                ),

                OperationLog(
                    acceptance_id=5, operator_name="赵助理", operator_role="接诊助理",
                    action="提交入库", from_status=None, to_status="待分派",
                    remark="白芍入库，60kg，安徽亳州产"
                ),
                OperationLog(
                    acceptance_id=5, operator_name="张登记", operator_role="药材验收登记员",
                    action="转办", from_status="待分派", to_status="已转办",
                    remark="材料转审，入库单齐全"
                ),
                OperationLog(
                    acceptance_id=5, operator_name="李审核", operator_role="药材验收审核主管",
                    action="退回补正", from_status="已转办", to_status="已转办",
                    remark="退回补正：验收超时，请说明延误原因"
                ),

                OperationLog(
                    acceptance_id=6, operator_name="赵助理", operator_role="接诊助理",
                    action="提交入库", from_status=None, to_status="待分派",
                    remark="熟地黄入库，25kg，河南焦作产"
                ),

                OperationLog(
                    acceptance_id=7, operator_name="赵助理", operator_role="接诊助理",
                    action="提交入库", from_status=None, to_status="待分派",
                    remark="甘草入库，100kg，内蒙古鄂尔多斯产"
                ),
                OperationLog(
                    acceptance_id=7, operator_name="张登记", operator_role="药材验收登记员",
                    action="转办", from_status="待分派", to_status="已转办",
                    remark="材料齐全，转审核"
                ),
                OperationLog(
                    acceptance_id=7, operator_name="李审核", operator_role="药材验收审核主管",
                    action="退回补正", from_status="已转办", to_status="已转办",
                    remark="退回补正：产地证明不清晰"
                ),
                OperationLog(
                    acceptance_id=7, operator_name="张登记", operator_role="药材验收登记员",
                    action="补正提交", from_status="已转办", to_status="已转办",
                    remark="补正提交：已更换高清产地证明扫描件"
                ),
                OperationLog(
                    acceptance_id=7, operator_name="李审核", operator_role="药材验收审核主管",
                    action="回访", from_status="已转办", to_status="已回访",
                    remark="审核通过，材料齐全"
                ),
                OperationLog(
                    acceptance_id=7, operator_name="钱药房", operator_role="药房管理员",
                    action="药房确认", from_status="已回访", to_status="已回访",
                    remark="药房已确认入库，货架位A-03-15"
                ),
                OperationLog(
                    acceptance_id=7, operator_name="王复核", operator_role="中医馆复核负责人",
                    action="退回补正", from_status="已回访", to_status="已转办",
                    remark="复核退回，需补正：产地证明二维码无法扫描验证"
                ),

                OperationLog(
                    acceptance_id=8, operator_name="赵助理", operator_role="接诊助理",
                    action="提交入库", from_status=None, to_status="待分派",
                    remark="金银花入库，20kg，山东平邑产"
                ),
                OperationLog(
                    acceptance_id=8, operator_name="孙医师", operator_role="坐诊医师",
                    action="医师确认", from_status="待分派", to_status="待分派",
                    remark="色泽金黄，无虫蛀，确认合格"
                ),
                OperationLog(
                    acceptance_id=8, operator_name="张登记", operator_role="药材验收登记员",
                    action="转办", from_status="待分派", to_status="已转办",
                    remark="材料齐全，入库单、质检报告、资质证明均已上传"
                ),
                OperationLog(
                    acceptance_id=8, operator_name="李审核", operator_role="药材验收审核主管",
                    action="回访", from_status="已转办", to_status="已回访",
                    remark="审核通过，所有材料齐全有效"
                ),
                OperationLog(
                    acceptance_id=8, operator_name="钱药房", operator_role="药房管理员",
                    action="药房确认", from_status="已回访", to_status="已回访",
                    remark="药房已验收入库，货架位B-01-08"
                ),
                OperationLog(
                    acceptance_id=8, operator_name="王复核", operator_role="中医馆复核负责人",
                    action="归档", from_status="已回访", to_status="已回访",
                    remark="全部流程核对无误，正式归档"
                ),
            ]
            db.add_all(op_logs)
            db.commit()
            print("责任链操作记录已创建（共33条，覆盖接诊助理→坐诊医师→药房管理员全链路）")

            corrections = [
                CorrectionRecord(
                    acceptance_id=2,
                    correction_reason="验收逾期，需补正说明延误原因",
                    correction_content="",
                    corrector="李审核",
                    corrector_role="药材验收审核主管",
                    is_resolved=False,
                    created_at=now - timedelta(days=2)
                ),
                CorrectionRecord(
                    acceptance_id=3,
                    correction_reason="缺少质检报告",
                    correction_content="已联系供应商，质检报告3日内送达",
                    corrector="李审核",
                    corrector_role="药材验收审核主管",
                    is_resolved=True,
                    resolved_at=now - timedelta(days=1)
                ),
                CorrectionRecord(
                    acceptance_id=3,
                    correction_reason="药材含水量超标，需重新检测",
                    correction_content="",
                    corrector="李审核",
                    corrector_role="药材验收审核主管",
                    is_resolved=False
                ),
                CorrectionRecord(
                    acceptance_id=5,
                    correction_reason="验收逾期，请说明延误原因",
                    correction_content="已补正说明：因审核人员请假延误3天",
                    corrector="李审核",
                    corrector_role="药材验收审核主管",
                    is_resolved=True,
                    resolved_at=now - timedelta(days=1)
                ),
                CorrectionRecord(
                    acceptance_id=7,
                    correction_reason="产地证明不清晰",
                    correction_content="已更换高清产地证明扫描件",
                    corrector="李审核",
                    corrector_role="药材验收审核主管",
                    is_resolved=True,
                    resolved_at=now - timedelta(days=6)
                ),
                CorrectionRecord(
                    acceptance_id=7,
                    correction_reason="产地证明二维码无法扫描验证",
                    correction_content="",
                    corrector="王复核",
                    corrector_role="中医馆复核负责人",
                    is_resolved=False
                ),
            ]
            db.add_all(corrections)
            db.commit()
            print("补正记录已创建（共6条，含未完成3条）")

            evidence_list = [
                EvidenceRecord(acceptance_id=1, evidence_type="入库单", evidence_name="当归入库单.pdf", uploader="赵助理"),
                EvidenceRecord(acceptance_id=1, evidence_type="质检报告", evidence_name="DG20260501质检报告.pdf", uploader="张登记"),
                EvidenceRecord(acceptance_id=1, evidence_type="资质证明", evidence_name="甘肃岷县合作社资质.pdf", uploader="张登记"),

                EvidenceRecord(acceptance_id=2, evidence_type="入库单", evidence_name="黄芪入库单.pdf", uploader="赵助理"),
                EvidenceRecord(acceptance_id=2, evidence_type="资质证明", evidence_name="内蒙古黄芪基地资质.pdf", uploader="张登记"),

                EvidenceRecord(acceptance_id=3, evidence_type="入库单", evidence_name="枸杞子入库单.pdf", uploader="赵助理"),

                EvidenceRecord(acceptance_id=4, evidence_type="入库单", evidence_name="川芎入库单.pdf", uploader="赵助理"),
                EvidenceRecord(acceptance_id=4, evidence_type="质检报告", evidence_name="CX20260510质检报告.pdf", uploader="张登记"),
                EvidenceRecord(acceptance_id=4, evidence_type="资质证明", evidence_name="都江堰药材市场资质.pdf", uploader="张登记"),

                EvidenceRecord(acceptance_id=5, evidence_type="入库单", evidence_name="白芍入库单.pdf", uploader="赵助理"),
                EvidenceRecord(acceptance_id=5, evidence_type="质检报告", evidence_name="BS20260428质检报告.pdf", uploader="张登记"),
                EvidenceRecord(acceptance_id=5, evidence_type="资质证明", evidence_name="亳州药材市场资质.pdf", uploader="张登记"),

                EvidenceRecord(acceptance_id=6, evidence_type="入库单", evidence_name="熟地黄入库单.pdf", uploader="赵助理"),
                EvidenceRecord(acceptance_id=6, evidence_type="质检报告", evidence_name="SDH20260515质检报告.pdf", uploader="张登记"),

                EvidenceRecord(acceptance_id=7, evidence_type="入库单", evidence_name="甘草入库单.pdf", uploader="赵助理"),
                EvidenceRecord(acceptance_id=7, evidence_type="质检报告", evidence_name="GC20260508质检报告.pdf", uploader="张登记"),
                EvidenceRecord(acceptance_id=7, evidence_type="资质证明", evidence_name="鄂尔多斯甘草基地资质.pdf", uploader="张登记"),

                EvidenceRecord(acceptance_id=8, evidence_type="入库单", evidence_name="金银花入库单.pdf", uploader="赵助理"),
                EvidenceRecord(acceptance_id=8, evidence_type="质检报告", evidence_name="JYH20260525质检报告.pdf", uploader="张登记"),
                EvidenceRecord(acceptance_id=8, evidence_type="资质证明", evidence_name="平邑金银花合作社资质.pdf", uploader="张登记"),
                EvidenceRecord(acceptance_id=8, evidence_type="照片", evidence_name="金银花抽检照片.jpg", uploader="钱药房"),
            ]
            db.add_all(evidence_list)
            db.commit()
            print("证据记录已创建（共20条，YA20260601003/006故意缺少部分材料）")

        print("\n数据库初始化完成！")
        print("责任链追溯：接诊助理(赵助理) → 坐诊医师(孙医师) → 药材验收登记员(张登记) → 药材验收审核主管(李审核) → 中医馆复核负责人(王复核) → 药房管理员(钱药房)")
    except Exception as e:
        print(f"初始化出错: {e}")
        import traceback
        traceback.print_exc()
        db.rollback()
    finally:
        db.close()


if __name__ == "__main__":
    init_db()
