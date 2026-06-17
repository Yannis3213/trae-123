import os
import sys
from datetime import datetime, timedelta, date

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from app import app
from models import db, User, MealConfirmation, MealPlan, AllergyCheck, ParentFeedback, AuditLog


def seed_database():
    with app.app_context():
        db.drop_all()
        db.create_all()

        print("正在创建演示账号...")

        registrar = User(
            username='registrar',
            name='李登记',
            role=User.ROLE_REGISTRAR
        )
        registrar.set_password('123456')
        db.session.add(registrar)

        supervisor = User(
            username='supervisor',
            name='王审核',
            role=User.ROLE_SUPERVISOR
        )
        supervisor.set_password('123456')
        db.session.add(supervisor)

        principal = User(
            username='principal',
            name='张园长',
            role=User.ROLE_PRINCIPAL
        )
        principal.set_password('123456')
        db.session.add(principal)

        db.session.flush()

        print("演示账号创建完成：")
        print("  - 膳食确认登记员: registrar / 123456")
        print("  - 膳食确认审核主管: supervisor / 123456")
        print("  - 幼儿园复核负责人: principal / 123456")

        today = date.today()
        month_str = today.strftime('%Y%m')

        print("\n正在创建四类演示数据...")

        demo_children = [
            {'name': '小明', 'class': '小班1班'},
            {'name': '小红', 'class': '小班2班'},
            {'name': '小刚', 'class': '中班1班'},
            {'name': '小丽', 'class': '中班2班'},
            {'name': '小强', 'class': '大班1班'},
            {'name': '小芳', 'class': '大班2班'},
            {'name': '小军', 'class': '小班1班'},
            {'name': '小燕', 'class': '小班2班'},
            {'name': '小龙', 'class': '中班1班'},
            {'name': '小凤', 'class': '大班1班'},
        ]

        base_deadline = datetime.utcnow()

        confirmations_data = [
            {
                'child': demo_children[0],
                'status': MealConfirmation.STATUS_PENDING,
                'deadline_offset': 5,
                'has_meal_plan': True,
                'has_allergy_check': True,
                'has_parent_feedback': True,
                'allergy_result': AllergyCheck.RESULT_PASS
            },
            {
                'child': demo_children[1],
                'status': MealConfirmation.STATUS_PENDING,
                'deadline_offset': 2,
                'has_meal_plan': True,
                'has_allergy_check': True,
                'has_parent_feedback': False,
                'allergy_result': AllergyCheck.RESULT_PASS
            },
            {
                'child': demo_children[2],
                'status': MealConfirmation.STATUS_PENDING,
                'deadline_offset': -1,
                'has_meal_plan': True,
                'has_allergy_check': False,
                'has_parent_feedback': True,
                'allergy_result': AllergyCheck.RESULT_PENDING
            },
            {
                'child': demo_children[3],
                'status': MealConfirmation.STATUS_CORRECTION_REQUESTED,
                'deadline_offset': 3,
                'has_meal_plan': True,
                'has_allergy_check': True,
                'has_parent_feedback': True,
                'allergy_result': AllergyCheck.RESULT_FAIL,
                'correction_note': '过敏校验不通过，请补充家长签字确认的特殊餐食协议'
            },
            {
                'child': demo_children[4],
                'status': MealConfirmation.STATUS_CORRECTED,
                'deadline_offset': 4,
                'has_meal_plan': True,
                'has_allergy_check': True,
                'has_parent_feedback': True,
                'allergy_result': AllergyCheck.RESULT_PASS,
                'correction_count': 1
            },
            {
                'child': demo_children[5],
                'status': MealConfirmation.STATUS_ABNORMAL,
                'deadline_offset': 1,
                'has_meal_plan': True,
                'has_allergy_check': True,
                'has_parent_feedback': False,
                'allergy_result': AllergyCheck.RESULT_PENDING
            },
            {
                'child': demo_children[6],
                'status': MealConfirmation.STATUS_ABNORMAL,
                'deadline_offset': -2,
                'has_meal_plan': False,
                'has_allergy_check': True,
                'has_parent_feedback': True,
                'allergy_result': AllergyCheck.RESULT_PASS
            },
            {
                'child': demo_children[7],
                'status': MealConfirmation.STATUS_REVIEWED,
                'deadline_offset': 7,
                'has_meal_plan': True,
                'has_allergy_check': True,
                'has_parent_feedback': True,
                'allergy_result': AllergyCheck.RESULT_PASS
            },
            {
                'child': demo_children[8],
                'status': MealConfirmation.STATUS_REVIEWED,
                'deadline_offset': 6,
                'has_meal_plan': True,
                'has_allergy_check': True,
                'has_parent_feedback': True,
                'allergy_result': AllergyCheck.RESULT_PASS
            },
            {
                'child': demo_children[9],
                'status': MealConfirmation.STATUS_ARCHIVED,
                'deadline_offset': 10,
                'has_meal_plan': True,
                'has_allergy_check': True,
                'has_parent_feedback': True,
                'allergy_result': AllergyCheck.RESULT_PASS,
                'archive_note': '资料齐全，符合归档要求'
            },
        ]

        meal_plans_template = [
            {
                'breakfast': '牛奶、鸡蛋、馒头',
                'lunch': '米饭、红烧肉、炒青菜、番茄蛋汤',
                'dinner': '面条、虾仁、西兰花',
                'snacks': '苹果、饼干',
                'notes': '营养均衡，符合幼儿膳食标准'
            },
            {
                'breakfast': '豆浆、包子、玉米',
                'lunch': '米饭、清蒸鱼、胡萝卜、冬瓜汤',
                'dinner': '粥、饺子、凉拌黄瓜',
                'snacks': '香蕉、酸奶',
                'notes': '本周新增鱼类，补充DHA'
            },
            {
                'breakfast': '小米粥、水煮蛋、小面包',
                'lunch': '炒饭、鸡腿、菠菜、紫菜汤',
                'dinner': '米饭、土豆牛肉、豆腐羹',
                'snacks': '橙子、蛋糕',
                'notes': '注意观察孩子对新食材的接受度'
            }
        ]

        for idx, data in enumerate(confirmations_data):
            child = data['child']
            confirmation = MealConfirmation(
                confirmation_no=f"MC-{month_str}-{idx+1:04d}",
                child_name=child['name'],
                child_class=child['class'],
                month=month_str,
                status=data['status'],
                created_by=registrar.id,
                deadline=base_deadline + timedelta(days=data['deadline_offset']),
                correction_count=data.get('correction_count', 0),
                last_correction_note=data.get('correction_note'),
                archive_note=data.get('archive_note')
            )
            confirmation.update_tab_category()
            db.session.add(confirmation)
            db.session.flush()

            if data['has_meal_plan']:
                template = meal_plans_template[idx % len(meal_plans_template)]
                meal_plan = MealPlan(
                    confirmation_id=confirmation.id,
                    **template
                )
                db.session.add(meal_plan)
                db.session.flush()
                confirmation.meal_plan_id = meal_plan.id

            if data['has_allergy_check']:
                allergy_check = AllergyCheck(
                    confirmation_id=confirmation.id,
                    has_allergies=(child['name'] in ['小明', '小刚']),
                    allergies='花生、海鲜' if child['name'] in ['小明', '小刚'] else None,
                    checked_by='李保健',
                    check_date=today,
                    result=data['allergy_result'],
                    notes=f"{child['name']}过敏史排查完成"
                )
                db.session.add(allergy_check)
                db.session.flush()
                confirmation.allergy_check_id = allergy_check.id

            if data['has_parent_feedback']:
                parent_feedback = ParentFeedback(
                    confirmation_id=confirmation.id,
                    parent_name=f"{child['name']}妈妈",
                    feedback_date=today,
                    content=f"对本月餐食安排满意，{child['name']}在园用餐情况良好",
                    satisfaction='satisfied',
                    has_special_request=(child['name'] == '小刚'),
                    special_request='希望能提供不含海鲜的备选餐食' if child['name'] == '小刚' else None
                )
                db.session.add(parent_feedback)
                db.session.flush()
                confirmation.parent_feedback_id = parent_feedback.id

            audit_actions = []
            if data['status'] == MealConfirmation.STATUS_PENDING:
                audit_actions = [
                    ('创建膳食确认单', None, MealConfirmation.STATUS_PENDING, '单据进入「待确认」队列')
                ]
            elif data['status'] == MealConfirmation.STATUS_CORRECTION_REQUESTED:
                audit_actions = [
                    ('创建膳食确认单', None, MealConfirmation.STATUS_PENDING, '单据进入「待确认」队列'),
                    ('发起补正申请', MealConfirmation.STATUS_PENDING, MealConfirmation.STATUS_CORRECTION_REQUESTED, data.get('correction_note', ''))
                ]
            elif data['status'] == MealConfirmation.STATUS_CORRECTED:
                audit_actions = [
                    ('创建膳食确认单', None, MealConfirmation.STATUS_PENDING, '单据进入「待确认」队列'),
                    ('发起补正申请', MealConfirmation.STATUS_PENDING, MealConfirmation.STATUS_CORRECTION_REQUESTED, '餐食计划需要调整'),
                    ('提交补正材料', MealConfirmation.STATUS_CORRECTION_REQUESTED, MealConfirmation.STATUS_CORRECTED, '补正完成，单据留在「待确认」队列，版本更新至 v2')
                ]
            elif data['status'] == MealConfirmation.STATUS_ABNORMAL:
                missing = []
                if not data['has_meal_plan']:
                    missing.append('餐食计划')
                if not data['has_allergy_check']:
                    missing.append('过敏校验')
                if not data['has_parent_feedback']:
                    missing.append('家长反馈')
                missing_str = '、'.join(missing) if missing else '材料'
                audit_actions = [
                    ('创建膳食确认单', None, MealConfirmation.STATUS_PENDING, '单据进入「待确认」队列'),
                    ('标记异常', MealConfirmation.STATUS_PENDING, MealConfirmation.STATUS_ABNORMAL, f'缺少{missing_str}，单据转入「异常」队列')
                ]
            elif data['status'] == MealConfirmation.STATUS_REVIEWED:
                audit_actions = [
                    ('创建膳食确认单', None, MealConfirmation.STATUS_PENDING, '单据进入「待确认」队列'),
                    ('办理膳食确认', MealConfirmation.STATUS_PENDING, MealConfirmation.STATUS_REVIEWED, '材料齐全，单据从「待确认」推进到「已复查」队列')
                ]
            elif data['status'] == MealConfirmation.STATUS_ARCHIVED:
                archive_note = data.get('archive_note', '')
                if archive_note:
                    detail_text = archive_note + '，单据留在「已复查」队列'
                else:
                    detail_text = '单据留在「已复查」队列，归档完成'
                audit_actions = [
                    ('创建膳食确认单', None, MealConfirmation.STATUS_PENDING, '单据进入「待确认」队列'),
                    ('办理膳食确认', MealConfirmation.STATUS_PENDING, MealConfirmation.STATUS_REVIEWED, '材料齐全，单据从「待确认」推进到「已复查」队列'),
                    ('归档膳食确认单', MealConfirmation.STATUS_REVIEWED, MealConfirmation.STATUS_ARCHIVED, detail_text)
                ]

            for action_name, old_status, new_status, details in audit_actions:
                log = AuditLog(
                    confirmation_id=confirmation.id,
                    user_id=registrar.id if '创建' in action_name else (supervisor.id if '办理' in action_name or '标记' in action_name else principal.id),
                    user_name=registrar.name if '创建' in action_name else (supervisor.name if '办理' in action_name or '标记' in action_name else principal.name),
                    user_role=registrar.role if '创建' in action_name else (supervisor.role if '办理' in action_name or '标记' in action_name else principal.role),
                    action=action_name,
                    old_status=old_status,
                    new_status=new_status,
                    details=details,
                    ip_address='127.0.0.1'
                )
                db.session.add(log)

        db.session.commit()

        print("\n四类演示数据创建完成：")
        print("  1. 待确认类 - 可办理、可发起补正")
        print("     - 小明（小班1班）：材料齐全，正常待办")
        print("     - 小红（小班2班）：缺少家长反馈，临期")
        print("     - 小刚（中班1班）：缺少过敏校验，已逾期")
        print("  2. 异常类 - 可复查、可补正")
        print("     - 小丽（中班2班）：「待确认」队列，过敏校验不通过，已发起补正")
        print("     - 小芳（大班2班）：「异常」队列，缺少家长反馈，临期")
        print("     - 小军（小班1班）：「异常」队列，缺少餐食计划，已逾期")
        print("  3. 已复查类 - 可归档")
        print("     - 小强（大班1班）：「待确认」队列，补正后待审核")
        print("     - 小燕（小班2班）：「已复查」队列，待归档")
        print("     - 小龙（中班1班）：「已复查」队列，待归档")
        print("  4. 归档完成类 - 历史记录")
        print("     - 小凤（大班1班）：「已复查」队列，已完成归档")

        print("\n补正入口说明：")
        print("  - 列表页：点击「发起补正」按钮")
        print("  - 详情页：在操作区域点击「发起补正」或「提交补正材料」")
        print("  - 补正后版本号自动递增，保留历史操作记录")

        print("\n✅ 数据库 seed 完成！")
        print(f"   数据库文件: {os.path.join(os.path.dirname(__file__), 'instance', 'kindergarten_meal.db')}")


if __name__ == '__main__':
    seed_database()
