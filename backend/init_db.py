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
                    created_by="张登记"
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
                    abnormal_reason="验收超时",
                    correction_count=1,
                    created_by="张登记"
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
                    status="已回访",
                    current_role="中医馆复核负责人",
                    evidence_complete=False,
                    abnormal_reason="缺少质检报告",
                    correction_count=2,
                    created_by="张登记"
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
                    created_by="张登记"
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
                    created_by="张登记"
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
                    abnormal_reason="供应商资质证明缺失",
                    created_by="张登记"
                ),
            ]
            db.add_all(samples)
            db.commit()
            print("药材验收单样例已创建")

            op_logs = [
                OperationLog(
                    acceptance_id=1,
                    operator_name="赵助理",
                    operator_role="接诊助理",
                    action="提交入库",
                    from_status=None,
                    to_status="待分派",
                    remark="药材入库登记完成"
                ),
                OperationLog(
                    acceptance_id=2,
                    operator_name="赵助理",
                    operator_role="接诊助理",
                    action="提交入库",
                    from_status=None,
                    to_status="待分派",
                    remark="黄芪批次入库"
                ),
                OperationLog(
                    acceptance_id=2,
                    operator_name="张登记",
                    operator_role="药材验收登记员",
                    action="转办",
                    from_status="待分派",
                    to_status="已转办",
                    remark="材料齐全，转审核"
                ),
                OperationLog(
                    acceptance_id=3,
                    operator_name="赵助理",
                    operator_role="接诊助理",
                    action="提交入库",
                    from_status=None,
                    to_status="待分派",
                    remark="枸杞子入库"
                ),
                OperationLog(
                    acceptance_id=3,
                    operator_name="张登记",
                    operator_role="药材验收登记员",
                    action="转办",
                    from_status="待分派",
                    to_status="已转办",
                    remark="初审完成"
                ),
                OperationLog(
                    acceptance_id=3,
                    operator_name="李审核",
                    operator_role="药材验收审核主管",
                    action="退回补正",
                    from_status="已转办",
                    to_status="已转办",
                    remark="缺少质检报告，需补正"
                ),
                OperationLog(
                    acceptance_id=3,
                    operator_name="张登记",
                    operator_role="药材验收登记员",
                    action="补正提交",
                    from_status="已转办",
                    to_status="已转办",
                    remark="补充了部分材料"
                ),
                OperationLog(
                    acceptance_id=3,
                    operator_name="李审核",
                    operator_role="药材验收审核主管",
                    action="回访",
                    from_status="已转办",
                    to_status="已回访",
                    remark="审核通过，待复核归档"
                ),
                OperationLog(
                    acceptance_id=5,
                    operator_name="赵助理",
                    operator_role="接诊助理",
                    action="提交入库",
                    from_status=None,
                    to_status="待分派",
                    remark="白芍入库"
                ),
                OperationLog(
                    acceptance_id=5,
                    operator_name="张登记",
                    operator_role="药材验收登记员",
                    action="转办",
                    from_status="待分派",
                    to_status="已转办",
                    remark="材料转审"
                ),
            ]
            db.add_all(op_logs)
            db.commit()
            print("操作记录已创建")

            corrections = [
                CorrectionRecord(
                    acceptance_id=2,
                    correction_reason="验收逾期，需补正说明",
                    correction_content="已补充逾期说明：因审核人员请假延误",
                    corrector="张登记",
                    corrector_role="药材验收登记员",
                    is_resolved=True,
                    resolved_at=now - timedelta(days=1)
                ),
                CorrectionRecord(
                    acceptance_id=3,
                    correction_reason="缺少质检报告",
                    correction_content="",
                    corrector="李审核",
                    corrector_role="药材验收审核主管",
                    is_resolved=False
                ),
                CorrectionRecord(
                    acceptance_id=3,
                    correction_reason="供应商资质证明不完整",
                    correction_content="已补充营业执照副本",
                    corrector="张登记",
                    corrector_role="药材验收登记员",
                    is_resolved=True,
                    resolved_at=now - timedelta(days=1)
                ),
            ]
            db.add_all(corrections)
            db.commit()
            print("补正记录已创建")

            evidence_list = [
                EvidenceRecord(acceptance_id=1, evidence_type="入库单", evidence_name="当归入库单.pdf", uploader="赵助理"),
                EvidenceRecord(acceptance_id=1, evidence_type="质检报告", evidence_name="DG20260501质检报告.pdf", uploader="张登记"),
                EvidenceRecord(acceptance_id=2, evidence_type="入库单", evidence_name="黄芪入库单.pdf", uploader="赵助理"),
                EvidenceRecord(acceptance_id=2, evidence_type="资质证明", evidence_name="内蒙古黄芪基地资质.pdf", uploader="张登记"),
                EvidenceRecord(acceptance_id=3, evidence_type="入库单", evidence_name="枸杞子入库单.pdf", uploader="赵助理"),
                EvidenceRecord(acceptance_id=4, evidence_type="入库单", evidence_name="川芎入库单.pdf", uploader="赵助理"),
                EvidenceRecord(acceptance_id=4, evidence_type="质检报告", evidence_name="CX20260510质检报告.pdf", uploader="张登记"),
                EvidenceRecord(acceptance_id=5, evidence_type="入库单", evidence_name="白芍入库单.pdf", uploader="赵助理"),
                EvidenceRecord(acceptance_id=6, evidence_type="入库单", evidence_name="熟地黄入库单.pdf", uploader="赵助理"),
            ]
            db.add_all(evidence_list)
            db.commit()
            print("证据记录已创建")

        print("数据库初始化完成！")
    except Exception as e:
        print(f"初始化出错: {e}")
        db.rollback()
    finally:
        db.close()


if __name__ == "__main__":
    init_db()
