import sys
import os
from datetime import datetime, timedelta
from sqlalchemy.orm import Session
from database import engine, Base, SessionLocal
from models import User, TestReport, Attachment, ProcessTrace
from auth import get_password_hash

Base.metadata.drop_all(bind=engine)
Base.metadata.create_all(bind=engine)

db = SessionLocal()

try:
    users = [
        User(
            username="sampler1",
            password_hash=get_password_hash("123456"),
            real_name="张伟",
            role="sampler",
            department="采样部"
        ),
        User(
            username="sampler2",
            password_hash=get_password_hash("123456"),
            real_name="孙丽",
            role="sampler",
            department="采样部"
        ),
        User(
            username="supervisor1",
            password_hash=get_password_hash("123456"),
            real_name="李主管",
            role="supervisor",
            department="检测部"
        ),
        User(
            username="reviewer1",
            password_hash=get_password_hash("123456"),
            real_name="王负责人",
            role="reviewer",
            department="质量部"
        ),
        User(
            username="tester1",
            password_hash=get_password_hash("123456"),
            real_name="陈实验员",
            role="tester",
            department="实验室"
        ),
        User(
            username="tester2",
            password_hash=get_password_hash("123456"),
            real_name="周实验员",
            role="tester",
            department="实验室"
        ),
        User(
            username="checker1",
            password_hash=get_password_hash("123456"),
            real_name="刘复核员",
            role="checker",
            department="质量部"
        ),
        User(
            username="issuer1",
            password_hash=get_password_hash("123456"),
            real_name="赵出具员",
            role="issuer",
            department="报告部"
        ),
    ]
    db.add_all(users)
    db.flush()

    user_map = {u.username: u for u in users}

    now = datetime.utcnow()

    reports = [
        TestReport(
            report_no="HJ202606001",
            project_name="XX工业园区废水排放检测",
            sample_no="FS-2026-0601",
            test_type="废水检测",
            test_items="pH、COD、BOD5、氨氮、总磷、总氮",
            status="待派发",
            priority="high",
            deadline=now + timedelta(days=3),
            is_overdue=False,
            is_near_deadline=False,
            evidence_missing=False,
            has_correction=False,
            correction_count=0,
            test_data=None,
            review_data=None,
            final_evidence=None,
            remarks="工业园区第三季度例行检测",
            creator_id=user_map["sampler1"].id,
            current_handler_id=None,
            created_at=now - timedelta(hours=2),
            updated_at=now - timedelta(hours=2)
        ),
        TestReport(
            report_no="HJ202606002",
            project_name="XX居住区大气环境检测",
            sample_no="DQ-2026-0602",
            test_type="大气检测",
            test_items="PM2.5、PM10、SO2、NO2、O3、CO",
            status="处理中",
            priority="normal",
            deadline=now + timedelta(days=5),
            is_overdue=False,
            is_near_deadline=False,
            evidence_missing=False,
            has_correction=False,
            correction_count=0,
            test_data='{"PM2.5": "35μg/m³", "PM10": "65μg/m³", "SO2": "0.02mg/m³"}',
            review_data=None,
            final_evidence=None,
            remarks="居住区环境质量评估",
            creator_id=user_map["sampler1"].id,
            current_handler_id=user_map["tester1"].id,
            created_at=now - timedelta(days=1),
            updated_at=now - timedelta(hours=4)
        ),
        TestReport(
            report_no="HJ202606003",
            project_name="XX医院污水检测",
            sample_no="YY-2026-0603",
            test_type="医疗废水",
            test_items="粪大肠菌群、总余氯、COD、BOD5",
            status="处理中",
            priority="high",
            deadline=now - timedelta(days=1),
            is_overdue=True,
            is_near_deadline=True,
            evidence_missing=True,
            has_correction=True,
            correction_count=1,
            fail_reason="缺少消毒记录和采样现场照片",
            test_data='{"粪大肠菌群": "未检出", "总余氯": "2.5mg/L", "COD": "45mg/L"}',
            review_data='{"数据完整性": "待补充", "准确性": "需复核"}',
            final_evidence=None,
            remarks="医院污水处理设施验收检测",
            creator_id=user_map["sampler1"].id,
            current_handler_id=user_map["checker1"].id,
            created_at=now - timedelta(days=5),
            updated_at=now - timedelta(hours=1)
        ),
        TestReport(
            report_no="HJ202606004",
            project_name="XX企业噪声检测",
            sample_no="ZS-2026-0604",
            test_type="噪声检测",
            test_items="昼间等效声级、夜间等效声级",
            status="已关闭",
            priority="low",
            deadline=now - timedelta(days=3),
            is_overdue=False,
            is_near_deadline=False,
            evidence_missing=False,
            has_correction=False,
            correction_count=0,
            test_data='{"昼间": "58dB(A)", "夜间": "48dB(A)"}',
            review_data='{"数据完整性": "完整", "准确性": "符合要求"}',
            final_evidence='{"检测结论": "符合GB12348-2008 2类区标准", "检测人": "陈实验员", "复核人": "刘复核员"}',
            remarks="企业厂界噪声例行检测",
            creator_id=user_map["sampler1"].id,
            current_handler_id=None,
            created_at=now - timedelta(days=7),
            updated_at=now - timedelta(days=2)
        ),
        TestReport(
            report_no="HJ202606005",
            project_name="XX土壤重金属检测",
            sample_no="TR-2026-0605",
            test_type="土壤检测",
            test_items="镉、汞、砷、铅、铬、铜、锌、镍",
            status="处理中",
            priority="normal",
            deadline=now + timedelta(days=1),
            is_overdue=False,
            is_near_deadline=True,
            evidence_missing=False,
            has_correction=False,
            correction_count=0,
            test_data='{"镉": "0.15mg/kg", "汞": "0.08mg/kg", "砷": "12.3mg/kg"}',
            review_data='{"数据完整性": "完整", "准确性": "已复核"}',
            final_evidence=None,
            remarks="农用地土壤环境质量检测",
            creator_id=user_map["sampler1"].id,
            current_handler_id=user_map["issuer1"].id,
            created_at=now - timedelta(days=3),
            updated_at=now - timedelta(hours=6)
        ),
        TestReport(
            report_no="HJ202606006",
            project_name="XX加油站油气回收检测",
            sample_no="YQ-2026-0606",
            test_type="油气检测",
            test_items="液阻、气液比、密闭性",
            status="待派发",
            priority="normal",
            deadline=now + timedelta(days=7),
            is_overdue=False,
            is_near_deadline=False,
            evidence_missing=False,
            has_correction=False,
            correction_count=0,
            test_data=None,
            review_data=None,
            final_evidence=None,
            remarks="加油站年度检测",
            creator_id=user_map["sampler1"].id,
            current_handler_id=None,
            created_at=now - timedelta(minutes=30),
            updated_at=now - timedelta(minutes=30)
        ),
        TestReport(
            report_no="HJ202606007",
            project_name="XX饮用水水质检测",
            sample_no="YS-2026-0607",
            test_type="饮用水",
            test_items="菌落总数、总大肠菌群、色度、浑浊度、pH",
            status="处理中",
            priority="high",
            deadline=now - timedelta(hours=2),
            is_overdue=True,
            is_near_deadline=True,
            evidence_missing=False,
            has_correction=True,
            correction_count=2,
            fail_reason="第一次：菌落总数检测数据异常；第二次：缺少检测仪器校准记录",
            test_data='{"菌落总数": "12CFU/mL", "总大肠菌群": "未检出", "pH": "7.2"}',
            review_data='{"数据完整性": "完整", "准确性": "已复核，仪器校准记录已补充"}',
            final_evidence=None,
            remarks="二次供水水质检测",
            creator_id=user_map["sampler1"].id,
            current_handler_id=user_map["checker1"].id,
            created_at=now - timedelta(days=4),
            updated_at=now - timedelta(hours=3)
        ),
        TestReport(
            report_no="HJ202606008",
            project_name="XX室内空气质量检测",
            sample_no="SN-2026-0608",
            test_type="室内空气",
            test_items="甲醛、苯、甲苯、二甲苯、TVOC",
            status="已关闭",
            priority="normal",
            deadline=now - timedelta(days=5),
            is_overdue=False,
            is_near_deadline=False,
            evidence_missing=False,
            has_correction=False,
            correction_count=0,
            test_data='{"甲醛": "0.05mg/m³", "苯": "0.01mg/m³", "TVOC": "0.4mg/m³"}',
            review_data='{"数据完整性": "完整", "准确性": "符合要求"}',
            final_evidence='{"检测结论": "符合GB50325-2020 Ⅰ类民用建筑标准", "检测人": "陈实验员", "复核人": "刘复核员"}',
            remarks="新装修办公室空气质量验收",
            creator_id=user_map["sampler1"].id,
            current_handler_id=None,
            created_at=now - timedelta(days=10),
            updated_at=now - timedelta(days=4)
        ),
        TestReport(
            report_no="HJ202606009",
            project_name="XX工业废气检测",
            sample_no="FQ-2026-0609",
            test_type="废气检测",
            test_items="颗粒物、SO2、NOx、VOCs",
            status="处理中",
            priority="high",
            deadline=now + timedelta(days=2),
            is_overdue=False,
            is_near_deadline=False,
            evidence_missing=True,
            has_correction=True,
            correction_count=1,
            fail_reason="状态冲突演示：检测员和复核员同时操作",
            test_data='{"颗粒物": "15mg/m³", "SO2": "100mg/m³", "NOx": "80mg/m³"}',
            review_data=None,
            final_evidence=None,
            remarks="【状态冲突演示】检测员正在补正，复核员同时尝试复核",
            creator_id=user_map["sampler1"].id,
            current_handler_id=user_map["tester1"].id,
            created_at=now - timedelta(days=2),
            updated_at=now - timedelta(minutes=10)
        ),
        TestReport(
            report_no="HJ202606010",
            project_name="XX河流地表水检测",
            sample_no="DB-2026-0610",
            test_type="废水检测",
            test_items="pH、COD、氨氮、总磷、溶解氧",
            status="待派发",
            priority="normal",
            deadline=now + timedelta(days=5),
            is_overdue=False,
            is_near_deadline=False,
            evidence_missing=False,
            has_correction=False,
            correction_count=0,
            test_data=None,
            review_data=None,
            final_evidence=None,
            remarks="【跨采样员权限】sampler2创建，sampler1尝试上传应被拒",
            creator_id=user_map["sampler2"].id,
            current_handler_id=None,
            created_at=now - timedelta(hours=1),
            updated_at=now - timedelta(hours=1)
        ),
        TestReport(
            report_no="HJ202606011",
            project_name="XX化工厂废水检测",
            sample_no="FS-2026-0611",
            test_type="废水检测",
            test_items="COD、BOD5、挥发酚、氰化物",
            status="处理中",
            priority="high",
            deadline=now + timedelta(days=3),
            is_overdue=False,
            is_near_deadline=False,
            evidence_missing=False,
            has_correction=False,
            correction_count=0,
            test_data='{"COD": "120mg/L", "BOD5": "35mg/L", "挥发酚": "0.5mg/L"}',
            review_data=None,
            final_evidence=None,
            remarks="【非当前处理人权限】tester2非处理人，上传应被拒",
            creator_id=user_map["sampler1"].id,
            current_handler_id=user_map["tester1"].id,
            created_at=now - timedelta(days=1),
            updated_at=now - timedelta(hours=2)
        ),
        TestReport(
            report_no="HJ202606012",
            project_name="XX养殖场废水检测",
            sample_no="FS-2026-0612",
            test_type="废水检测",
            test_items="COD、氨氮、总磷、粪大肠菌群",
            status="已关闭",
            priority="normal",
            deadline=now - timedelta(days=2),
            is_overdue=False,
            is_near_deadline=False,
            evidence_missing=False,
            has_correction=False,
            correction_count=0,
            test_data='{"COD": "85mg/L", "氨氮": "12mg/L", "总磷": "1.5mg/L"}',
            review_data='{"数据完整性": "完整", "准确性": "符合要求"}',
            final_evidence='{"检测结论": "符合GB18596-2001标准", "检测人": "陈实验员", "复核人": "刘复核员"}',
            remarks="【已关闭只读】任何角色上传/删除附件应被拒",
            creator_id=user_map["sampler2"].id,
            current_handler_id=None,
            created_at=now - timedelta(days=8),
            updated_at=now - timedelta(days=1)
        ),
    ]
    db.add_all(reports)
    db.flush()

    report_map = {r.report_no: r for r in reports}

    traces = [
        ProcessTrace(
            report_id=report_map["HJ202606002"].id,
            operator_id=user_map["sampler1"].id,
            action="创建报告单",
            from_status=None,
            to_status="待派发",
            stage="登记",
            remarks="采样完成，提交检测申请",
            created_at=now - timedelta(days=1)
        ),
        ProcessTrace(
            report_id=report_map["HJ202606002"].id,
            operator_id=user_map["supervisor1"].id,
            action="派发任务",
            from_status="待派发",
            to_status="处理中",
            stage="实验检测",
            remarks="派发至实验室进行检测",
            created_at=now - timedelta(hours=8)
        ),
        ProcessTrace(
            report_id=report_map["HJ202606002"].id,
            operator_id=user_map["tester1"].id,
            action="录入检测数据",
            from_status="处理中",
            to_status="处理中",
            stage="实验检测",
            remarks="完成大气样本检测，录入原始数据",
            created_at=now - timedelta(hours=4)
        ),
        ProcessTrace(
            report_id=report_map["HJ202606003"].id,
            operator_id=user_map["sampler1"].id,
            action="创建报告单",
            from_status=None,
            to_status="待派发",
            stage="登记",
            remarks="医院污水采样完成",
            created_at=now - timedelta(days=5)
        ),
        ProcessTrace(
            report_id=report_map["HJ202606003"].id,
            operator_id=user_map["supervisor1"].id,
            action="派发任务",
            from_status="待派发",
            to_status="处理中",
            stage="实验检测",
            remarks="加急处理",
            created_at=now - timedelta(days=4)
        ),
        ProcessTrace(
            report_id=report_map["HJ202606003"].id,
            operator_id=user_map["tester1"].id,
            action="录入检测数据",
            from_status="处理中",
            to_status="处理中",
            stage="实验检测",
            remarks="完成检测数据录入",
            created_at=now - timedelta(days=3)
        ),
        ProcessTrace(
            report_id=report_map["HJ202606003"].id,
            operator_id=user_map["checker1"].id,
            action="退回补正",
            from_status="处理中",
            to_status="处理中",
            stage="数据复核",
            fail_reason="缺少消毒记录和采样现场照片",
            correction_content="请补充消毒处理记录和采样时的现场照片作为佐证材料",
            remarks="证据不齐全，需补充",
            created_at=now - timedelta(days=2)
        ),
        ProcessTrace(
            report_id=report_map["HJ202606003"].id,
            operator_id=user_map["tester1"].id,
            action="补正后重新提交",
            from_status="处理中",
            to_status="处理中",
            stage="数据复核",
            correction_content="已补充消毒记录和现场照片，详见附件",
            remarks="补正材料已上传",
            created_at=now - timedelta(hours=1)
        ),
        ProcessTrace(
            report_id=report_map["HJ202606004"].id,
            operator_id=user_map["sampler1"].id,
            action="创建报告单",
            from_status=None,
            to_status="待派发",
            stage="登记",
            remarks="企业噪声监测采样完成",
            created_at=now - timedelta(days=7)
        ),
        ProcessTrace(
            report_id=report_map["HJ202606004"].id,
            operator_id=user_map["supervisor1"].id,
            action="派发任务",
            from_status="待派发",
            to_status="处理中",
            stage="实验检测",
            remarks="安排实验室检测",
            created_at=now - timedelta(days=6)
        ),
        ProcessTrace(
            report_id=report_map["HJ202606004"].id,
            operator_id=user_map["tester1"].id,
            action="录入检测数据",
            from_status="处理中",
            to_status="处理中",
            stage="实验检测",
            remarks="噪声检测数据已录入",
            created_at=now - timedelta(days=5)
        ),
        ProcessTrace(
            report_id=report_map["HJ202606004"].id,
            operator_id=user_map["checker1"].id,
            action="复核通过",
            from_status="处理中",
            to_status="处理中",
            stage="数据复核",
            remarks="数据完整准确，符合检测规范",
            created_at=now - timedelta(days=4)
        ),
        ProcessTrace(
            report_id=report_map["HJ202606004"].id,
            operator_id=user_map["issuer1"].id,
            action="出具报告",
            from_status="处理中",
            to_status="已关闭",
            stage="报告出具",
            remarks="检测报告已出具，流程结束",
            created_at=now - timedelta(days=2)
        ),
        ProcessTrace(
            report_id=report_map["HJ202606005"].id,
            operator_id=user_map["sampler1"].id,
            action="创建报告单",
            from_status=None,
            to_status="待派发",
            stage="登记",
            remarks="土壤采样完成，共采集5个样本",
            created_at=now - timedelta(days=3)
        ),
        ProcessTrace(
            report_id=report_map["HJ202606005"].id,
            operator_id=user_map["supervisor1"].id,
            action="派发任务",
            from_status="待派发",
            to_status="处理中",
            stage="实验检测",
            remarks="请尽快检测，临近截止日期",
            created_at=now - timedelta(days=2)
        ),
        ProcessTrace(
            report_id=report_map["HJ202606005"].id,
            operator_id=user_map["tester1"].id,
            action="录入检测数据",
            from_status="处理中",
            to_status="处理中",
            stage="实验检测",
            remarks="重金属检测数据已录入",
            created_at=now - timedelta(days=1)
        ),
        ProcessTrace(
            report_id=report_map["HJ202606005"].id,
            operator_id=user_map["checker1"].id,
            action="复核通过",
            from_status="处理中",
            to_status="处理中",
            stage="数据复核",
            remarks="检测数据完整，平行样符合要求",
            created_at=now - timedelta(hours=6)
        ),
        ProcessTrace(
            report_id=report_map["HJ202606007"].id,
            operator_id=user_map["sampler1"].id,
            action="创建报告单",
            from_status=None,
            to_status="待派发",
            stage="登记",
            remarks="二次供水采样完成",
            created_at=now - timedelta(days=4)
        ),
        ProcessTrace(
            report_id=report_map["HJ202606007"].id,
            operator_id=user_map["supervisor1"].id,
            action="派发任务",
            from_status="待派发",
            to_status="处理中",
            stage="实验检测",
            remarks="饮用水检测，加急处理",
            created_at=now - timedelta(days=3, hours=20)
        ),
        ProcessTrace(
            report_id=report_map["HJ202606007"].id,
            operator_id=user_map["tester1"].id,
            action="录入检测数据",
            from_status="处理中",
            to_status="处理中",
            stage="实验检测",
            remarks="水质检测数据已录入",
            created_at=now - timedelta(days=3)
        ),
        ProcessTrace(
            report_id=report_map["HJ202606007"].id,
            operator_id=user_map["checker1"].id,
            action="退回补正",
            from_status="处理中",
            to_status="处理中",
            stage="数据复核",
            fail_reason="菌落总数检测数据异常，与历史数据偏差较大",
            correction_content="请重新检测菌落总数项目，并说明偏差原因",
            remarks="数据异常需复检",
            created_at=now - timedelta(days=2)
        ),
        ProcessTrace(
            report_id=report_map["HJ202606007"].id,
            operator_id=user_map["tester1"].id,
            action="补正后重新提交",
            from_status="处理中",
            to_status="处理中",
            stage="数据复核",
            correction_content="已重新检测，确认数据准确，偏差原因是样本保存条件差异",
            remarks="复检完成，数据已更新",
            created_at=now - timedelta(days=1)
        ),
        ProcessTrace(
            report_id=report_map["HJ202606007"].id,
            operator_id=user_map["checker1"].id,
            action="退回补正",
            from_status="处理中",
            to_status="处理中",
            stage="数据复核",
            fail_reason="缺少检测仪器校准记录",
            correction_content="请补充检测所用仪器的近期校准记录",
            remarks="佐证材料不全",
            created_at=now - timedelta(hours=5)
        ),
        ProcessTrace(
            report_id=report_map["HJ202606007"].id,
            operator_id=user_map["tester1"].id,
            action="补正后重新提交",
            from_status="处理中",
            to_status="处理中",
            stage="数据复核",
            correction_content="已补充仪器校准证书，详见附件",
            remarks="校准记录已上传",
            created_at=now - timedelta(hours=3)
        ),
        ProcessTrace(
            report_id=report_map["HJ202606008"].id,
            operator_id=user_map["sampler1"].id,
            action="创建报告单",
            from_status=None,
            to_status="待派发",
            stage="登记",
            remarks="办公室空气采样完成，共3个检测点",
            created_at=now - timedelta(days=10)
        ),
        ProcessTrace(
            report_id=report_map["HJ202606008"].id,
            operator_id=user_map["supervisor1"].id,
            action="派发任务",
            from_status="待派发",
            to_status="处理中",
            stage="实验检测",
            remarks="按常规流程处理",
            created_at=now - timedelta(days=9)
        ),
        ProcessTrace(
            report_id=report_map["HJ202606008"].id,
            operator_id=user_map["tester1"].id,
            action="录入检测数据",
            from_status="处理中",
            to_status="处理中",
            stage="实验检测",
            remarks="空气质量检测数据已录入",
            created_at=now - timedelta(days=7)
        ),
        ProcessTrace(
            report_id=report_map["HJ202606008"].id,
            operator_id=user_map["checker1"].id,
            action="复核通过",
            from_status="处理中",
            to_status="处理中",
            stage="数据复核",
            remarks="各项指标均符合标准要求",
            created_at=now - timedelta(days=6)
        ),
        ProcessTrace(
            report_id=report_map["HJ202606008"].id,
            operator_id=user_map["issuer1"].id,
            action="出具报告",
            from_status="处理中",
            to_status="已关闭",
            stage="报告出具",
            remarks="检测报告已出具并归档",
            created_at=now - timedelta(days=4)
        ),
        ProcessTrace(
            report_id=report_map["HJ202606009"].id,
            operator_id=user_map["sampler1"].id,
            action="创建报告单",
            from_status=None,
            to_status="待派发",
            stage="登记",
            remarks="工业废气采样完成",
            created_at=now - timedelta(days=2)
        ),
        ProcessTrace(
            report_id=report_map["HJ202606009"].id,
            operator_id=user_map["supervisor1"].id,
            action="派发任务",
            from_status="待派发",
            to_status="处理中",
            stage="实验检测",
            remarks="加急处理，月底前需完成",
            created_at=now - timedelta(days=1, hours=20)
        ),
        ProcessTrace(
            report_id=report_map["HJ202606009"].id,
            operator_id=user_map["tester1"].id,
            action="录入检测数据",
            from_status="处理中",
            to_status="处理中",
            stage="实验检测",
            remarks="废气检测数据已录入",
            created_at=now - timedelta(days=1)
        ),
        ProcessTrace(
            report_id=report_map["HJ202606009"].id,
            operator_id=user_map["checker1"].id,
            action="退回补正",
            from_status="处理中",
            to_status="处理中",
            stage="数据复核",
            fail_reason="缺少检测方法验证记录和质控样数据",
            correction_content="请补充检测方法验证记录、平行样数据和质控样分析结果",
            remarks="【状态冲突演示】检测员正在补正数据",
            created_at=now - timedelta(minutes=30)
        ),
        ProcessTrace(
            report_id=report_map["HJ202606010"].id,
            operator_id=user_map["sampler2"].id,
            action="创建报告单",
            from_status=None,
            to_status="待派发",
            stage="登记",
            remarks="地表水采样完成，仅创建人sampler2可上传附件",
            created_at=now - timedelta(hours=1)
        ),
        ProcessTrace(
            report_id=report_map["HJ202606011"].id,
            operator_id=user_map["sampler1"].id,
            action="创建报告单",
            from_status=None,
            to_status="待派发",
            stage="登记",
            remarks="化工厂废水采样完成",
            created_at=now - timedelta(days=1)
        ),
        ProcessTrace(
            report_id=report_map["HJ202606011"].id,
            operator_id=user_map["supervisor1"].id,
            action="派发任务",
            from_status="待派发",
            to_status="处理中",
            stage="实验检测",
            remarks="派发给陈实验员，tester2非处理人无权上传",
            created_at=now - timedelta(hours=20)
        ),
        ProcessTrace(
            report_id=report_map["HJ202606011"].id,
            operator_id=user_map["tester1"].id,
            action="录入检测数据",
            from_status="处理中",
            to_status="处理中",
            stage="实验检测",
            remarks="废水检测数据已录入",
            created_at=now - timedelta(hours=2)
        ),
        ProcessTrace(
            report_id=report_map["HJ202606011"].id,
            operator_id=user_map["tester1"].id,
            action="上传附件",
            from_status="处理中",
            to_status="处理中",
            stage=None,
            remarks="上传附件: 化工厂废水检测原始数据.xlsx",
            created_at=now - timedelta(hours=2)
        ),
        ProcessTrace(
            report_id=report_map["HJ202606012"].id,
            operator_id=user_map["sampler2"].id,
            action="创建报告单",
            from_status=None,
            to_status="待派发",
            stage="登记",
            remarks="养殖场废水采样完成",
            created_at=now - timedelta(days=8)
        ),
        ProcessTrace(
            report_id=report_map["HJ202606012"].id,
            operator_id=user_map["supervisor1"].id,
            action="派发任务",
            from_status="待派发",
            to_status="处理中",
            stage="实验检测",
            remarks="安排实验室检测",
            created_at=now - timedelta(days=7)
        ),
        ProcessTrace(
            report_id=report_map["HJ202606012"].id,
            operator_id=user_map["tester1"].id,
            action="录入检测数据",
            from_status="处理中",
            to_status="处理中",
            stage="实验检测",
            remarks="养殖场废水检测数据已录入",
            created_at=now - timedelta(days=5)
        ),
        ProcessTrace(
            report_id=report_map["HJ202606012"].id,
            operator_id=user_map["checker1"].id,
            action="复核通过",
            from_status="处理中",
            to_status="处理中",
            stage="数据复核",
            remarks="数据完整准确",
            created_at=now - timedelta(days=3)
        ),
        ProcessTrace(
            report_id=report_map["HJ202606012"].id,
            operator_id=user_map["issuer1"].id,
            action="出具报告",
            from_status="处理中",
            to_status="已关闭",
            stage="报告出具",
            remarks="报告已出具并归档，已关闭只读不可操作附件",
            created_at=now - timedelta(days=1)
        ),
    ]
    db.add_all(traces)

    attachments = [
        Attachment(
            report_id=report_map["HJ202606001"].id,
            file_name="采样记录表.pdf",
            file_path="/uploads/HJ202606001_sampling_record.pdf",
            file_type="application/pdf",
            file_size=512000,
            uploaded_by=user_map["sampler1"].id,
            description="废水采样现场记录单"
        ),
        Attachment(
            report_id=report_map["HJ202606002"].id,
            file_name="大气检测原始数据.xlsx",
            file_path="/uploads/HJ202606002_atmosphere_raw.xlsx",
            file_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            file_size=768000,
            uploaded_by=user_map["tester1"].id,
            description="大气污染物检测原始数据"
        ),
        Attachment(
            report_id=report_map["HJ202606002"].id,
            file_name="仪器使用记录.jpg",
            file_path="/uploads/HJ202606002_instrument_log.jpg",
            file_type="image/jpeg",
            file_size=1536000,
            uploaded_by=user_map["tester1"].id,
            description="检测仪器使用记录照片"
        ),
        Attachment(
            report_id=report_map["HJ202606003"].id,
            file_name="消毒处理记录.pdf",
            file_path="/uploads/HJ202606003_disinfection.pdf",
            file_type="application/pdf",
            file_size=1024000,
            uploaded_by=user_map["tester1"].id,
            description="污水处理设施消毒运行记录"
        ),
        Attachment(
            report_id=report_map["HJ202606003"].id,
            file_name="采样现场照片.jpg",
            file_path="/uploads/HJ202606003_sampling_photo.jpg",
            file_type="image/jpeg",
            file_size=2048000,
            uploaded_by=user_map["tester1"].id,
            description="采样时的现场照片"
        ),
        Attachment(
            report_id=report_map["HJ202606004"].id,
            file_name="噪声检测原始记录.xlsx",
            file_path="/uploads/HJ202606004_noise_raw.xlsx",
            file_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            file_size=512000,
            uploaded_by=user_map["tester1"].id,
            description="噪声检测原始数据记录"
        ),
        Attachment(
            report_id=report_map["HJ202606004"].id,
            file_name="检测报告正式版.pdf",
            file_path="/uploads/HJ202606004_final_report.pdf",
            file_type="application/pdf",
            file_size=2560000,
            uploaded_by=user_map["issuer1"].id,
            description="加盖CMA章的正式检测报告"
        ),
        Attachment(
            report_id=report_map["HJ202606005"].id,
            file_name="土壤检测原始数据.xlsx",
            file_path="/uploads/HJ202606005_soil_raw.xlsx",
            file_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            file_size=896000,
            uploaded_by=user_map["tester1"].id,
            description="土壤重金属检测原始数据"
        ),
        Attachment(
            report_id=report_map["HJ202606005"].id,
            file_name="复核意见.pdf",
            file_path="/uploads/HJ202606005_review.pdf",
            file_type="application/pdf",
            file_size=640000,
            uploaded_by=user_map["checker1"].id,
            description="数据复核意见书"
        ),
        Attachment(
            report_id=report_map["HJ202606007"].id,
            file_name="仪器校准证书.pdf",
            file_path="/uploads/HJ202606007_calibration.pdf",
            file_type="application/pdf",
            file_size=1536000,
            uploaded_by=user_map["tester1"].id,
            description="检测仪器的校准证书"
        ),
        Attachment(
            report_id=report_map["HJ202606007"].id,
            file_name="第一次补正说明.docx",
            file_path="/uploads/HJ202606007_correction1.docx",
            file_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            file_size=320000,
            uploaded_by=user_map["tester1"].id,
            description="第一次补正说明文档"
        ),
        Attachment(
            report_id=report_map["HJ202606008"].id,
            file_name="检测报告正式版.pdf",
            file_path="/uploads/HJ202606008_final_report.pdf",
            file_type="application/pdf",
            file_size=3072000,
            uploaded_by=user_map["issuer1"].id,
            description="加盖CMA章的正式检测报告"
        ),
        Attachment(
            report_id=report_map["HJ202606009"].id,
            file_name="废气检测原始数据.xlsx",
            file_path="/uploads/HJ202606009_exhaust_raw.xlsx",
            file_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            file_size=768000,
            uploaded_by=user_map["tester1"].id,
            description="废气检测原始数据记录"
        ),
        Attachment(
            report_id=report_map["HJ202606009"].id,
            file_name="采样点位示意图.png",
            file_path="/uploads/HJ202606009_sampling_points.png",
            file_type="image/png",
            file_size=1280000,
            uploaded_by=user_map["sampler1"].id,
            description="废气采样点位示意图"
        ),
        Attachment(
            report_id=report_map["HJ202606010"].id,
            file_name="地表水采样记录.pdf",
            file_path="/uploads/HJ202606010_surface_water.pdf",
            file_type="application/pdf",
            file_size=640000,
            uploaded_by=user_map["sampler2"].id,
            description="地表水采样现场记录（sampler2上传，sampler1无权操作）"
        ),
        Attachment(
            report_id=report_map["HJ202606011"].id,
            file_name="化工厂废水检测原始数据.xlsx",
            file_path="/uploads/HJ202606011_chemical_raw.xlsx",
            file_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            file_size=768000,
            uploaded_by=user_map["tester1"].id,
            description="化工厂废水检测原始数据（仅tester1当前处理人可上传，tester2被拒）"
        ),
        Attachment(
            report_id=report_map["HJ202606012"].id,
            file_name="养殖场废水检测报告.pdf",
            file_path="/uploads/HJ202606012_farm_report.pdf",
            file_type="application/pdf",
            file_size=2048000,
            uploaded_by=user_map["issuer1"].id,
            description="已关闭报告附件，任何角色上传/删除应被拒"
        ),
    ]
    db.add_all(attachments)

    db.commit()
    print("数据库初始化完成！")
    print("\n=== 演示账号 ===")
    print("采样员1: sampler1 / 123456 (张伟)")
    print("采样员2: sampler2 / 123456 (孙丽)")
    print("检测主管: supervisor1 / 123456 (李主管)")
    print("项目负责人: reviewer1 / 123456 (王负责人)")
    print("实验检测员1: tester1 / 123456 (陈实验员)")
    print("实验检测员2: tester2 / 123456 (周实验员)")
    print("数据复核员: checker1 / 123456 (刘复核员)")
    print("报告出具员: issuer1 / 123456 (赵出具员)")
    print("\n=== 附件权限场景演示 ===")
    print("1. 跨采样员越权: HJ202606010 (sampler2创建，sampler1上传应被拒)")
    print("2. 非当前处理人越权: HJ202606011 (tester1处理，tester2上传应被拒)")
    print("3. 已关闭只读: HJ202606012 (任何角色上传/删除附件应被拒)")
    print("\n=== 其他演示数据 ===")
    print("缺证据: HJ202606009 (工业废气，待补正)")
    print("逾期: HJ202606003 (医院污水)、HJ202606007 (饮用水)")
    print("退回补正: HJ202606003 (1次)、HJ202606007 (2次)")
    print("状态冲突: HJ202606009")
    print("正常流程: HJ202606002 (大气检测)")
    print("临期待出具: HJ202606005 (土壤检测)")
    print("已完成归档: HJ202606004 (噪声)、HJ202606008 (室内空气)、HJ202606012 (养殖场废水)")
    print("待派发: HJ202606001 (废水)、HJ202606006 (油气)、HJ202606010 (地表水)")

except Exception as e:
    db.rollback()
    print(f"初始化失败: {e}")
    import traceback
    traceback.print_exc()
finally:
    db.close()
