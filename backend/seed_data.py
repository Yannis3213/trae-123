import os
import sys
from datetime import datetime, timedelta
import uuid

sys.path.insert(0, os.path.dirname(__file__))

from app import create_app, db, update_warning_status
from app.models import (
    User, PowerGenerationAnalysis, Attachment, ProcessingRecord, AuditNote, ExceptionReason,
    ROLE_INSPECTOR, ROLE_ENGINEER, ROLE_MANAGER,
    STATUS_PENDING, STATUS_APPROVED, STATUS_SYNCED,
    NODE_REGISTRATION, NODE_VERIFICATION, NODE_REVIEW, NODE_NAMES,
    EXCEPTION_MISSING_EVIDENCE, EXCEPTION_OVERDUE, EXCEPTION_RETURNED,
    WARNING_NORMAL, WARNING_WARNING, WARNING_OVERDUE,
    ACTION_SUBMIT, ACTION_APPROVE, ACTION_RETURN, ACTION_REVIEW, ACTION_NAMES
)

app = create_app()

def seed_users():
    print('Seeding users...')
    users = [
        {
            'username': 'inspector1',
            'name': '张三',
            'role': ROLE_INSPECTOR,
            'station': '东城区光伏电站',
            'region': '华北区域'
        },
        {
            'username': 'inspector2',
            'name': '李四',
            'role': ROLE_INSPECTOR,
            'station': '西城区光伏电站',
            'region': '华北区域'
        },
        {
            'username': 'engineer1',
            'name': '王五',
            'role': ROLE_ENGINEER,
            'station': '东城区光伏电站',
            'region': '华北区域'
        },
        {
            'username': 'engineer2',
            'name': '赵六',
            'role': ROLE_ENGINEER,
            'station': '西城区光伏电站',
            'region': '华北区域'
        },
        {
            'username': 'manager1',
            'name': '钱七',
            'role': ROLE_MANAGER,
            'station': None,
            'region': '华北区域'
        },
    ]
    created_users = {}
    for u_data in users:
        existing = User.query.filter_by(username=u_data['username']).first()
        if not existing:
            user = User(**u_data)
            db.session.add(user)
            db.session.flush()
            created_users[u_data['username']] = user
            print(f'  Created user: {u_data["name"]} ({u_data["username"]}) - {u_data["role"]}')
        else:
            created_users[u_data['username']] = existing
            print(f'  User exists: {u_data["name"]} ({u_data["username"]})')
    db.session.commit()
    return created_users

def seed_analyses(users):
    print('Seeding power generation analyses...')
    inspector1 = users['inspector1']
    inspector2 = users['inspector2']
    engineer1 = users['engineer1']
    engineer2 = users['engineer2']
    manager1 = users['manager1']
    current_month = datetime.utcnow().strftime('%Y-%m')
    last_month = (datetime.utcnow().replace(day=1) - timedelta(days=1)).strftime('%Y-%m')
    analyses_data = [
        {
            'type': 'normal_flow',
            'name': '【正常流转】东城区电站-本月',
            'analysis_no': f'PV-{current_month}-NORMAL01',
            'station_name': '东城区光伏电站',
            'month': current_month,
            'power_generation': 450000,
            'theoretical_power': 500000,
            'efficiency': 90.0,
            'abnormal_loss': 5000,
            'status': STATUS_APPROVED,
            'current_node': NODE_REVIEW,
            'current_handler_id': None,
            'registration_user_id': inspector1.id,
            'verification_user_id': engineer1.id,
            'review_user_id': manager1.id,
            'deadline_days': 10,
            'has_all_evidence': True,
            'is_overdue': False,
        },
        {
            'type': 'normal_flow',
            'name': '【正常流转】西城区电站-核验中',
            'analysis_no': f'PV-{current_month}-NORMAL02',
            'station_name': '西城区光伏电站',
            'month': current_month,
            'power_generation': 380000,
            'theoretical_power': 420000,
            'efficiency': 90.5,
            'abnormal_loss': 2000,
            'status': STATUS_PENDING,
            'current_node': NODE_VERIFICATION,
            'current_handler_id': engineer2.id,
            'registration_user_id': inspector2.id,
            'verification_user_id': None,
            'review_user_id': None,
            'deadline_days': 7,
            'has_all_evidence': True,
            'is_overdue': False,
        },
        {
            'type': 'missing_evidence',
            'name': '【缺材料】东城区电站-证据不全',
            'analysis_no': f'PV-{current_month}-MISSING01',
            'station_name': '东城区光伏电站',
            'month': current_month,
            'power_generation': 420000,
            'theoretical_power': 480000,
            'efficiency': 87.5,
            'abnormal_loss': 8000,
            'status': STATUS_PENDING,
            'current_node': NODE_REGISTRATION,
            'current_handler_id': inspector1.id,
            'registration_user_id': inspector1.id,
            'verification_user_id': None,
            'review_user_id': None,
            'deadline_days': 5,
            'has_all_evidence': False,
            'is_overdue': False,
            'missing_categories': ['abnormal_report'],
        },
        {
            'type': 'missing_evidence',
            'name': '【缺材料】西城区电站-多证据缺失',
            'analysis_no': f'PV-{current_month}-MISSING02',
            'station_name': '西城区光伏电站',
            'month': current_month,
            'power_generation': 350000,
            'theoretical_power': 400000,
            'efficiency': 87.5,
            'abnormal_loss': 12000,
            'status': STATUS_PENDING,
            'current_node': NODE_REGISTRATION,
            'current_handler_id': inspector2.id,
            'registration_user_id': inspector2.id,
            'verification_user_id': None,
            'review_user_id': None,
            'deadline_days': 3,
            'has_all_evidence': False,
            'is_overdue': False,
            'missing_categories': ['meter_reading', 'abnormal_report'],
        },
        {
            'type': 'overdue',
            'name': '【已逾期】东城区电站-上月遗留',
            'analysis_no': f'PV-{last_month}-OVERDUE01',
            'station_name': '东城区光伏电站',
            'month': last_month,
            'power_generation': 410000,
            'theoretical_power': 460000,
            'efficiency': 89.1,
            'abnormal_loss': 6000,
            'status': STATUS_PENDING,
            'current_node': NODE_VERIFICATION,
            'current_handler_id': engineer1.id,
            'registration_user_id': inspector1.id,
            'verification_user_id': None,
            'review_user_id': None,
            'deadline_days': -2,
            'has_all_evidence': True,
            'is_overdue': True,
        },
        {
            'type': 'overdue',
            'name': '【已逾期】东城区电站-复核节点逾期',
            'analysis_no': f'PV-{last_month}-OVERDUE03',
            'station_name': '东城区光伏电站',
            'month': last_month,
            'power_generation': 405000,
            'theoretical_power': 455000,
            'efficiency': 89.0,
            'abnormal_loss': 7000,
            'status': STATUS_PENDING,
            'current_node': NODE_REVIEW,
            'current_handler_id': manager1.id,
            'registration_user_id': inspector1.id,
            'verification_user_id': engineer1.id,
            'review_user_id': None,
            'deadline_days': -3,
            'has_all_evidence': True,
            'is_overdue': True,
        },
        {
            'type': 'overdue',
            'name': '【已逾期】西城区电站-审核通过逾期',
            'analysis_no': f'PV-{last_month}-OVERDUE04',
            'station_name': '西城区光伏电站',
            'month': last_month,
            'power_generation': 385000,
            'theoretical_power': 435000,
            'efficiency': 88.5,
            'abnormal_loss': 5500,
            'status': STATUS_APPROVED,
            'current_node': NODE_REVIEW,
            'current_handler_id': None,
            'registration_user_id': inspector2.id,
            'verification_user_id': engineer2.id,
            'review_user_id': manager1.id,
            'deadline_days': -5,
            'has_all_evidence': True,
            'is_overdue': True,
        },
        {
            'type': 'overdue',
            'name': '【临期】西城区电站-即将到期',
            'analysis_no': f'PV-{current_month}-OVERDUE02',
            'station_name': '西城区光伏电站',
            'month': current_month,
            'power_generation': 390000,
            'theoretical_power': 440000,
            'efficiency': 88.6,
            'abnormal_loss': 4000,
            'status': STATUS_PENDING,
            'current_node': NODE_REGISTRATION,
            'current_handler_id': inspector2.id,
            'registration_user_id': inspector2.id,
            'verification_user_id': None,
            'review_user_id': None,
            'deadline_days': 1,
            'has_all_evidence': True,
            'is_overdue': False,
        },
        {
            'type': 'returned',
            'name': '【退回补正】东城区电站-核验退回',
            'analysis_no': f'PV-{current_month}-RETURN01',
            'station_name': '东城区光伏电站',
            'month': current_month,
            'power_generation': 430000,
            'theoretical_power': 470000,
            'efficiency': 91.5,
            'abnormal_loss': 3000,
            'status': STATUS_PENDING,
            'current_node': NODE_REGISTRATION,
            'current_handler_id': inspector1.id,
            'registration_user_id': inspector1.id,
            'verification_user_id': None,
            'review_user_id': None,
            'deadline_days': 5,
            'has_all_evidence': True,
            'is_overdue': False,
            'return_reason': '数据异常：发电量与理论值偏差超过合理范围，请重新核对数据并补充说明。',
        },
        {
            'type': 'returned',
            'name': '【退回补正】西城区电站-复核退回',
            'analysis_no': f'PV-{last_month}-RETURN02',
            'station_name': '西城区光伏电站',
            'month': last_month,
            'power_generation': 370000,
            'theoretical_power': 410000,
            'efficiency': 90.2,
            'abnormal_loss': 5000,
            'status': STATUS_PENDING,
            'current_node': NODE_VERIFICATION,
            'current_handler_id': engineer2.id,
            'registration_user_id': inspector2.id,
            'verification_user_id': engineer2.id,
            'review_user_id': None,
            'deadline_days': 4,
            'has_all_evidence': True,
            'is_overdue': False,
            'return_reason': '异常损失说明不完整，请补充具体异常原因分析和整改措施。',
            'return_from_review': True,
        },
        {
            'type': 'returned',
            'name': '【复核退回后补正】东城区电站-工程师重新核验中',
            'analysis_no': f'PV-{current_month}-RETURN03',
            'station_name': '东城区光伏电站',
            'month': current_month,
            'power_generation': 415000,
            'theoretical_power': 460000,
            'efficiency': 90.2,
            'abnormal_loss': 4500,
            'status': STATUS_PENDING,
            'current_node': NODE_VERIFICATION,
            'current_handler_id': engineer1.id,
            'registration_user_id': inspector1.id,
            'verification_user_id': engineer1.id,
            'review_user_id': None,
            'deadline_days': 6,
            'has_all_evidence': True,
            'is_overdue': False,
            'return_reason': '发电效率与异常损失数据存在矛盾，请重新核实后补充说明。',
            'return_from_review': True,
            'correction_done': True,
            'correction_reason': '已重新核对数据，修正了异常损失计算口径，详见补正说明。',
        },
        {
            'type': 'version_test',
            'name': '【旧版本提交】西城区电站-登记中',
            'analysis_no': f'PV-{current_month}-VERSION01',
            'station_name': '西城区光伏电站',
            'month': current_month,
            'power_generation': 395000,
            'theoretical_power': 445000,
            'efficiency': 88.8,
            'abnormal_loss': 5500,
            'status': STATUS_PENDING,
            'current_node': NODE_REGISTRATION,
            'current_handler_id': inspector2.id,
            'registration_user_id': inspector2.id,
            'verification_user_id': None,
            'review_user_id': None,
            'deadline_days': 5,
            'has_all_evidence': True,
            'is_overdue': False,
        },
        {
            'type': 'permission_test',
            'name': '【负责人越权】东城区电站-核验节点',
            'analysis_no': f'PV-{current_month}-PERM01',
            'station_name': '东城区光伏电站',
            'month': current_month,
            'power_generation': 425000,
            'theoretical_power': 475000,
            'efficiency': 89.5,
            'abnormal_loss': 6000,
            'status': STATUS_PENDING,
            'current_node': NODE_VERIFICATION,
            'current_handler_id': engineer1.id,
            'registration_user_id': inspector1.id,
            'verification_user_id': None,
            'review_user_id': None,
            'deadline_days': 8,
            'has_all_evidence': True,
            'is_overdue': False,
        },
        {
            'type': 'completed',
            'name': '【已完成】东城区电站-上月归档',
            'analysis_no': f'PV-{last_month}-COMPLETE01',
            'station_name': '东城区光伏电站',
            'month': last_month,
            'power_generation': 440000,
            'theoretical_power': 490000,
            'efficiency': 89.8,
            'abnormal_loss': 2500,
            'status': STATUS_SYNCED,
            'current_node': NODE_REVIEW,
            'current_handler_id': None,
            'registration_user_id': inspector1.id,
            'verification_user_id': engineer1.id,
            'review_user_id': manager1.id,
            'deadline_days': 20,
            'has_all_evidence': True,
            'is_overdue': False,
        },
    ]
    category_names = {
        'operation_log': '运行日志',
        'meter_reading': '电表读数',
        'abnormal_report': '异常报告',
    }
    for data in analyses_data:
        existing = PowerGenerationAnalysis.query.filter_by(analysis_no=data['analysis_no']).first()
        if existing:
            print(f'  Analysis exists: {data["name"]}')
            continue
        now = datetime.utcnow()
        deadline = now + timedelta(days=data['deadline_days'])
        analysis = PowerGenerationAnalysis(
            analysis_no=data['analysis_no'],
            station_name=data['station_name'],
            month=data['month'],
            power_generation=data['power_generation'],
            theoretical_power=data['theoretical_power'],
            efficiency=data['efficiency'],
            abnormal_loss=data['abnormal_loss'],
            status=data['status'],
            current_node=data['current_node'],
            current_handler_id=data['current_handler_id'],
            registration_user_id=data['registration_user_id'],
            verification_user_id=data['verification_user_id'],
            review_user_id=data['review_user_id'],
            deadline=deadline,
            version=1,
            registration_at=now - timedelta(days=5) if data.get('registration_user_id') else None,
            verification_at=now - timedelta(days=3) if data.get('verification_user_id') else None,
            review_at=now - timedelta(days=1) if data.get('review_user_id') else None,
        )
        update_warning_status(analysis)
        db.session.add(analysis)
        db.session.flush()
        print(f'  Created: {data["name"]}')
        if data['has_all_evidence']:
            for cat in ['operation_log', 'meter_reading', 'abnormal_report']:
                attachment = Attachment(
                    analysis_id=analysis.id,
                    file_name=f'{category_names[cat]}_{data["station_name"]}_{data["month"]}.pdf',
                    file_path=f'/tmp/{cat}_{data["analysis_no"]}.pdf',
                    file_type='pdf',
                    file_size=102400,
                    category=cat,
                    uploaded_by=data['registration_user_id'],
                )
                db.session.add(attachment)
        else:
            missing = set(data.get('missing_categories', []))
            for cat in ['operation_log', 'meter_reading', 'abnormal_report']:
                if cat not in missing:
                    attachment = Attachment(
                        analysis_id=analysis.id,
                        file_name=f'{category_names[cat]}_{data["station_name"]}_{data["month"]}.pdf',
                        file_path=f'/tmp/{cat}_{data["analysis_no"]}.pdf',
                        file_type='pdf',
                        file_size=102400,
                        category=cat,
                        uploaded_by=data['registration_user_id'],
                    )
                    db.session.add(attachment)
        registration_record = ProcessingRecord(
            analysis_id=analysis.id,
            node=NODE_REGISTRATION,
            node_name=NODE_NAMES[NODE_REGISTRATION],
            action=ACTION_SUBMIT,
            action_name=ACTION_NAMES[ACTION_SUBMIT],
            user_id=data['registration_user_id'],
            previous_status=None,
            new_status=STATUS_PENDING,
            previous_handler_id=None,
            new_handler_id=data['registration_user_id'],
            version_before=None,
            version_after=1,
            comment='初始登记提交',
            processing_time=now - timedelta(days=5),
        )
        db.session.add(registration_record)
        db.session.flush()
        audit = AuditNote(
            analysis_id=analysis.id,
            user_id=data['registration_user_id'],
            note_type='create',
            content=f'创建发电分析单：{data["analysis_no"]}',
            reference_record_id=registration_record.id,
        )
        db.session.add(audit)
        if data['current_node'] == NODE_VERIFICATION or data.get('verification_user_id'):
            analysis.version = 2
            verification_record = ProcessingRecord(
                analysis_id=analysis.id,
                node=NODE_REGISTRATION,
                node_name=NODE_NAMES[NODE_REGISTRATION],
                action=ACTION_SUBMIT,
                action_name=ACTION_NAMES[ACTION_SUBMIT],
                user_id=data['registration_user_id'],
                previous_status=STATUS_PENDING,
                new_status=STATUS_PENDING,
                previous_handler_id=data['registration_user_id'],
                new_handler_id=data.get('current_handler_id') or engineer1.id,
                version_before=1,
                version_after=2,
                comment='提交至过程核验',
                processing_time=now - timedelta(days=4),
            )
            db.session.add(verification_record)
        if data.get('verification_user_id') and data['current_node'] != NODE_VERIFICATION:
            analysis.version = 3
            approve_record = ProcessingRecord(
                analysis_id=analysis.id,
                node=NODE_VERIFICATION,
                node_name=NODE_NAMES[NODE_VERIFICATION],
                action=ACTION_APPROVE,
                action_name=ACTION_NAMES[ACTION_APPROVE],
                user_id=data['verification_user_id'],
                previous_status=STATUS_PENDING,
                new_status=STATUS_PENDING,
                previous_handler_id=data.get('current_handler_id') or engineer1.id,
                new_handler_id=manager1.id,
                version_before=2,
                version_after=3,
                comment='核验通过，提交复核',
                processing_time=now - timedelta(days=3),
            )
            db.session.add(approve_record)
        if data.get('review_user_id') and data['status'] == STATUS_APPROVED:
            analysis.version = 4
            review_record = ProcessingRecord(
                analysis_id=analysis.id,
                node=NODE_REVIEW,
                node_name=NODE_NAMES[NODE_REVIEW],
                action=ACTION_REVIEW,
                action_name=ACTION_NAMES[ACTION_REVIEW],
                user_id=data['review_user_id'],
                previous_status=STATUS_PENDING,
                new_status=STATUS_APPROVED,
                previous_handler_id=manager1.id,
                new_handler_id=None,
                version_before=3,
                version_after=4,
                comment='复核通过',
                processing_time=now - timedelta(days=2),
            )
            db.session.add(review_record)
        if data['status'] == STATUS_SYNCED:
            analysis.version = 5
            sync_record = ProcessingRecord(
                analysis_id=analysis.id,
                node=NODE_REVIEW,
                node_name=NODE_NAMES[NODE_REVIEW],
                action='sync',
                action_name='同步归档',
                user_id=manager1.id,
                previous_status=STATUS_APPROVED,
                new_status=STATUS_SYNCED,
                previous_handler_id=None,
                new_handler_id=None,
                version_before=4,
                version_after=5,
                comment='同步归档完成',
                processing_time=now - timedelta(days=1),
            )
            db.session.add(sync_record)
        if data['type'] == 'missing_evidence':
            exception = ExceptionReason(
                analysis_id=analysis.id,
                exception_type=EXCEPTION_MISSING_EVIDENCE,
                exception_type_name='缺少证据材料',
                description=f'缺少必备证据材料：{", ".join([category_names.get(c, c) for c in data.get("missing_categories", [])])}',
                user_id=data['registration_user_id'],
            )
            db.session.add(exception)
        if data['type'] == 'overdue' and data['is_overdue']:
            exception = ExceptionReason(
                analysis_id=analysis.id,
                exception_type=EXCEPTION_OVERDUE,
                exception_type_name='单据逾期',
                description='单据已超过办理期限，请尽快处理或联系区域负责人延期。',
                user_id=data.get('current_handler_id'),
            )
            db.session.add(exception)
        if data['type'] == 'returned':
            return_action = ACTION_RETURN
            return_node = NODE_VERIFICATION if data.get('return_from_review') else NODE_REGISTRATION
            analysis.version = analysis.version + 1
            return_user = engineer2.id if data.get('return_from_review') else engineer1.id
            target_handler = engineer2.id if data.get('return_from_review') else data['registration_user_id']
            return_record = ProcessingRecord(
                analysis_id=analysis.id,
                node=NODE_REVIEW if data.get('return_from_review') else NODE_VERIFICATION,
                node_name=NODE_NAMES[NODE_REVIEW if data.get('return_from_review') else NODE_VERIFICATION],
                action=return_action,
                action_name=ACTION_NAMES[return_action],
                user_id=return_user,
                previous_status=STATUS_PENDING,
                new_status=STATUS_PENDING,
                previous_handler_id=manager1.id if data.get('return_from_review') else engineer1.id,
                new_handler_id=target_handler,
                version_before=analysis.version - 1,
                version_after=analysis.version,
                return_opinion=data['return_reason'],
                comment='退回补正',
                processing_time=now - timedelta(days=1),
            )
            db.session.add(return_record)
            db.session.flush()
            exception = ExceptionReason(
                analysis_id=analysis.id,
                exception_type=EXCEPTION_RETURNED,
                exception_type_name='退回补正',
                description=data['return_reason'],
                user_id=return_user,
                processing_record_id=return_record.id,
            )
            db.session.add(exception)
        if data['type'] == 'returned' and data.get('correction_done'):
            prev_version = analysis.version
            analysis.version = prev_version + 1
            correction_record = ProcessingRecord(
                analysis_id=analysis.id,
                node=NODE_REGISTRATION if not data.get('return_from_review') else NODE_VERIFICATION,
                node_name=NODE_NAMES[NODE_REGISTRATION if not data.get('return_from_review') else NODE_VERIFICATION],
                action=ACTION_SUBMIT,
                action_name='补正提交',
                user_id=data['registration_user_id'],
                previous_status=STATUS_PENDING,
                new_status=STATUS_PENDING,
                previous_handler_id=data['registration_user_id'],
                new_handler_id=engineer1.id,
                version_before=prev_version,
                version_after=analysis.version,
                correction_reason=data.get('correction_reason', '已补正'),
                comment='补正后重新提交',
                processing_time=now - timedelta(hours=12),
            )
            db.session.add(correction_record)
            db.session.flush()
            audit = AuditNote(
                analysis_id=analysis.id,
                user_id=data['registration_user_id'],
                note_type='node_transition',
                content=f'补正提交：{data.get("correction_reason", "已补正")}',
                reference_record_id=correction_record.id,
            )
            db.session.add(audit)
    db.session.commit()
    print('Seeding completed!')

def main():
    with app.app_context():
        db.create_all()
        users = seed_users()
        seed_analyses(users)
        print('\n=== Demo Accounts ===')
        role_names = {
            ROLE_INSPECTOR: '站点巡检员',
            ROLE_ENGINEER: '运维工程师',
            ROLE_MANAGER: '区域负责人',
        }
        for username, user in users.items():
            print(f'  {role_names[user.role]}: {user.name}')
            print(f'    Username: {username}')
            print(f'    User ID: {user.id}')
            print()
        print('=== Seed Data Summary ===')
        print(f'  Total users: {User.query.count()}')
        print(f'  Total analyses: {PowerGenerationAnalysis.query.count()}')
        print(f'    - 待审核: {PowerGenerationAnalysis.query.filter_by(status=STATUS_PENDING).count()}')
        print(f'    - 审核通过: {PowerGenerationAnalysis.query.filter_by(status=STATUS_APPROVED).count()}')
        print(f'    - 已同步: {PowerGenerationAnalysis.query.filter_by(status=STATUS_SYNCED).count()}')
        print(f'  Total attachments: {Attachment.query.count()}')
        print(f'  Total processing records: {ProcessingRecord.query.count()}')
        print(f'  Total audit notes: {AuditNote.query.count()}')
        print(f'  Total exceptions: {ExceptionReason.query.count()}')

if __name__ == '__main__':
    main()
