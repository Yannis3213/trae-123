#!/usr/bin/env python3
"""
访客预约系统 - 配置验证脚本
验证所有端口配置、角色权限、状态流转、前后端一致性
"""

import sys
import os

sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'backend'))

def verify_port_config():
    """验证端口配置一致性"""
    print("=" * 60)
    print("端口配置验证")
    print("=" * 60)

    backend_config_path = 'backend/app/config.py'
    frontend_vite_path = 'frontend/vite.config.ts'
    frontend_package_path = 'frontend/package.json'
    frontend_constants_path = 'frontend/app/utils/constants.ts'

    checks = []

    try:
        with open(backend_config_path, 'r') as f:
            content = f.read()
            backend_port = 8006 if 'BACKEND_PORT: int = 8006' in content else None
            cors_3006 = 'http://localhost:3006' in content
            checks.append(('后端配置端口', backend_port == 8006, f'{backend_port}' if backend_port else '未找到'))
            checks.append(('后端CORS白名单', cors_3006, '包含 http://localhost:3006' if cors_3006 else '不包含'))
    except Exception as e:
        checks.append(('后端配置文件', False, str(e)))

    try:
        with open(frontend_vite_path, 'r') as f:
            content = f.read()
            frontend_port = 3006 if 'port: 3006' in content else None
            proxy_8006 = 'http://localhost:8006' in content
            checks.append(('前端Vite端口', frontend_port == 3006, f'{frontend_port}' if frontend_port else '未找到'))
            checks.append(('前端代理配置', proxy_8006, '代理到 8006' if proxy_8006 else '未配置'))
    except Exception as e:
        checks.append(('前端Vite配置', False, str(e)))

    try:
        with open(frontend_package_path, 'r') as f:
            content = f.read()
            has_port_3006 = '--port 3006' in content
            checks.append(('前端启动脚本', has_port_3006, '使用 --port 3006' if has_port_3006 else '未指定端口'))
    except Exception as e:
        checks.append(('前端package配置', False, str(e)))

    try:
        with open(frontend_constants_path, 'r') as f:
            content = f.read()
            api_url_correct = 'http://localhost:8006/api/v1' in content
            checks.append(('前端API地址', api_url_correct, 'http://localhost:8006/api/v1' if api_url_correct else '地址错误'))
    except Exception as e:
        checks.append(('前端常量配置', False, str(e)))

    all_pass = True
    for name, passed, info in checks:
        status = '✓' if passed else '✗'
        color = '\033[92m' if passed else '\033[91m'
        print(f"{color}{status} {name}: {info}\033[0m")
        if not passed:
            all_pass = False

    return all_pass


def verify_backend_imports():
    """验证后端模块导入"""
    print("\n" + "=" * 60)
    print("后端模块验证")
    print("=" * 60)

    modules = [
        ('app.config', '配置模块'),
        ('app.database', '数据库模块'),
        ('app.models', '数据模型'),
        ('app.services.permissions', '权限服务'),
        ('app.services.state_service', '状态服务'),
        ('app.services.auth_service', '认证服务'),
        ('app.services.visitor_service', '访客服务'),
        ('app.services.batch_service', '批量服务'),
        ('app.middleware', '中间件'),
        ('app.schemas', 'DTO定义'),
        ('app.controllers', '控制器'),
    ]

    all_pass = True
    for module_name, description in modules:
        try:
            __import__(module_name)
            print(f"\033[92m✓ {description} ({module_name})\033[0m")
        except Exception as e:
            print(f"\033[91m✗ {description} ({module_name}): {e}\033[0m")
            import traceback
            traceback.print_exc()
            all_pass = False

    return all_pass


def verify_business_logic():
    """验证业务逻辑"""
    print("\n" + "=" * 60)
    print("业务逻辑验证")
    print("=" * 60)

    from app.services.permissions import (
        Role, AppointmentStatus, Operation,
        can_transition, can_operate, get_next_handler_role,
        check_evidence_completeness, EvidenceType
    )

    checks = []

    # 状态流转验证
    checks.append(('草稿→待审核', can_transition(AppointmentStatus.DRAFT, AppointmentStatus.PENDING_REVIEW)))
    checks.append(('待审核→审核中', can_transition(AppointmentStatus.PENDING_REVIEW, AppointmentStatus.UNDER_REVIEW)))
    checks.append(('审核中→待复核', can_transition(AppointmentStatus.UNDER_REVIEW, AppointmentStatus.PENDING_FINAL_REVIEW)))
    checks.append(('待复核→审核通过', can_transition(AppointmentStatus.PENDING_FINAL_REVIEW, AppointmentStatus.APPROVED)))
    checks.append(('待审核→审核通过(×)', not can_transition(AppointmentStatus.PENDING_REVIEW, AppointmentStatus.APPROVED)))
    checks.append(('待复核→接待确认(×)', not can_transition(AppointmentStatus.PENDING_FINAL_REVIEW, AppointmentStatus.RECEPTION_CONFIRMED)))

    # 角色权限验证
    checks.append(('登记员可创建', can_operate(Role.REGISTRAR, Operation.CREATE)))
    checks.append(('登记员可提交', can_operate(Role.REGISTRAR, Operation.SUBMIT)))
    checks.append(('登记员不可审核(×)', not can_operate(Role.REGISTRAR, Operation.APPROVE)))
    checks.append(('主管可审核', can_operate(Role.SUPERVISOR, Operation.REVIEW)))
    checks.append(('主管不可复核(×)', not can_operate(Role.SUPERVISOR, Operation.FINAL_APPROVE)))
    checks.append(('复核员可复核', can_operate(Role.REVIEWER, Operation.FINAL_APPROVE)))

    # 处理人角色验证
    checks.append(('草稿处理人=登记员', get_next_handler_role(AppointmentStatus.DRAFT) == Role.REGISTRAR))
    checks.append(('待审核处理人=主管', get_next_handler_role(AppointmentStatus.PENDING_REVIEW) == Role.SUPERVISOR))
    checks.append(('待复核处理人=复核员', get_next_handler_role(AppointmentStatus.PENDING_FINAL_REVIEW) == Role.REVIEWER))

    # 材料完整性验证
    result = check_evidence_completeness([], AppointmentStatus.PENDING_REVIEW)
    checks.append(('待审核材料检查(空)', not result['is_complete']))
    checks.append(('待审核缺少身份证', EvidenceType.ID_CARD in result['missing_evidence']))
    checks.append(('待审核缺少登记表', EvidenceType.VISITOR_FORM in result['missing_evidence']))

    result = check_evidence_completeness(
        [EvidenceType.ID_CARD, EvidenceType.VISITOR_FORM],
        AppointmentStatus.PENDING_REVIEW
    )
    checks.append(('待审核材料检查(齐全)', result['is_complete']))

    all_pass = True
    for name, passed in checks:
        status = '✓' if passed else '✗'
        color = '\033[92m' if passed else '\033[91m'
        print(f"{color}{status} {name}\033[0m")
        if not passed:
            all_pass = False

    return all_pass


def verify_frontend_backend_consistency():
    """验证前后端常量一致性"""
    print("\n" + "=" * 60)
    print("前后端一致性验证")
    print("=" * 60)

    # 后端枚举
    from app.services.permissions import Role as BackendRole
    from app.services.permissions import AppointmentStatus as BackendStatus
    from app.services.permissions import Operation as BackendOperation
    from app.services.permissions import EvidenceType as BackendEvidence
    from app.services.permissions import ExceptionType as BackendException

    backend_roles = set([r.value for r in BackendRole])
    backend_statuses = set([s.value for s in BackendStatus])
    backend_operations = set([o.value for o in BackendOperation])
    backend_evidence = set([e.value for e in BackendEvidence])
    backend_exceptions = set([e.value for e in BackendException])

    # 前端枚举（读取文件）
    import re

    def extract_enum_values(filepath, enum_name):
        try:
            with open(filepath, 'r') as f:
                content = f.read()
            pattern = rf'enum {enum_name}.*?{{(.*?)}}'
            match = re.search(pattern, content, re.DOTALL)
            if not match:
                return set()
            values = set()
            for line in match.group(1).split('\n'):
                line = line.strip()
                if '=' in line:
                    key, val = line.split('=')
                    val = val.strip().strip(',').strip('"').strip("'")
                    if val:
                        values.add(val)
            return values
        except Exception as e:
            print(f"  读取 {enum_name} 失败: {e}")
            return set()

    frontend_file = 'frontend/app/utils/constants.ts'
    frontend_roles = extract_enum_values(frontend_file, 'Role')
    frontend_statuses = extract_enum_values(frontend_file, 'Status')
    frontend_operations = extract_enum_values(frontend_file, 'Action')
    frontend_evidence = extract_enum_values(frontend_file, 'EvidenceType')
    frontend_exceptions = extract_enum_values(frontend_file, 'ExceptionType')

    checks = [
        ('角色枚举', backend_roles, frontend_roles),
        ('状态枚举', backend_statuses, frontend_statuses),
        ('操作枚举', backend_operations, frontend_operations),
        ('证据类型', backend_evidence, frontend_evidence),
        ('异常类型', backend_exceptions, frontend_exceptions),
    ]

    all_pass = True
    for name, backend_set, frontend_set in checks:
        diff_backend = backend_set - frontend_set
        diff_frontend = frontend_set - backend_set
        if not diff_backend and not diff_frontend:
            print(f"\033[92m✓ {name}: 一致 (共{len(backend_set)}项)\033[0m")
        else:
            print(f"\033[91m✗ {name}: 不一致\033[0m")
            if diff_backend:
                print(f"  后端有前端无: {diff_backend}")
            if diff_frontend:
                print(f"  前端有后端无: {diff_frontend}")
            all_pass = False

    return all_pass


def verify_database_models():
    """验证数据库模型"""
    print("\n" + "=" * 60)
    print("数据库模型验证")
    print("=" * 60)

    from app.models import (
        User, VisitorAppointment, Attachment, ProcessingRecord,
        AuditRemark, ExceptionReason, BatchImportRecord, VisitorLedger
    )

    models = [
        (User, '用户表'),
        (VisitorAppointment, '访客预约表'),
        (Attachment, '附件表'),
        (ProcessingRecord, '处理记录表'),
        (AuditRemark, '审计备注表'),
        (ExceptionReason, '异常原因表'),
        (BatchImportRecord, '批量导入记录表'),
        (VisitorLedger, '访客台账表'),
    ]

    all_pass = True
    for model, name in models:
        try:
            table_name = model.__tablename__
            columns = [c.name for c in model.__table__.columns]
            print(f"\033[92m✓ {name} ({table_name}): {len(columns)}个字段\033[0m")
        except Exception as e:
            print(f"\033[91m✗ {name}: {e}\033[0m")
            all_pass = False

    # 验证关键字段
    va_columns = [c.name for c in VisitorAppointment.__table__.columns]
    required_fields = [
        'appointment_no', 'batch_no', 'visitor_name', 'visitor_phone',
        'host_department', 'host_name', 'visit_date', 'status', 'version',
        'is_overdue', 'deadline', 'current_handler_role'
    ]
    for field in required_fields:
        if field in va_columns:
            print(f"\033[92m  ✓ 包含字段: {field}\033[0m")
        else:
            print(f"\033[91m  ✗ 缺少字段: {field}\033[0m")
            all_pass = False

    return all_pass


def main():
    print("\n访客预约系统 - 完整验证报告")
    print("项目: 行政后勤中心-批量导入后校验访客预约系统")
    print("技术栈: Remix + Litestar + SQLite")
    print()

    results = []
    results.append(('端口配置', verify_port_config()))
    results.append(('后端模块', verify_backend_imports()))
    results.append(('业务逻辑', verify_business_logic()))
    results.append(('前后端一致', verify_frontend_backend_consistency()))
    results.append(('数据库模型', verify_database_models()))

    print("\n" + "=" * 60)
    print("验证总结")
    print("=" * 60)

    all_pass = True
    for name, passed in results:
        status = '✓ 通过' if passed else '✗ 失败'
        color = '\033[92m' if passed else '\033[91m'
        print(f"{color}{name}: {status}\033[0m")
        if not passed:
            all_pass = False

    print("\n" + "=" * 60)
    if all_pass:
        print("\033[92m所有验证通过！系统配置正确。\033[0m")
        print()
        print("端口配置:")
        print("  ✓ 前端端口: 3006")
        print("  ✓ 后端端口: 8006")
        print("  ✓ CORS白名单: http://localhost:3006")
        print("  ✓ API地址: http://localhost:8006/api/v1")
        print()
        print("启动命令:")
        print("  后端: cd backend && python -m app.main")
        print("  前端: cd frontend && npm run dev")
        print()
        print("演示账号:")
        print("  登记员: registrar / registrar123")
        print("  审核员: supervisor / supervisor123")
        print("  复核员: reviewer / reviewer123")
        print()
        print("初始化数据:")
        print("  cd backend && python init_demo_data.py")
        return 0
    else:
        print("\033[91m存在验证失败项，请检查并修复。\033[0m")
        return 1


if __name__ == '__main__':
    sys.exit(main())
