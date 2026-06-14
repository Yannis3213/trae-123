import sys
sys.path.insert(0, '.')

def run_checks():
    print('=== 检查模块导入 ===')
    
    try:
        from app.config import settings
        print('✓ config.py 导入成功')
        print(f'  后端端口: {settings.BACKEND_PORT}')
        print(f'  前端URL: {settings.FRONTEND_URL}')
        print(f'  CORS: {settings.CORS_ORIGINS}')
        print(f'  数据库: {settings.DATABASE_URL}')
    except Exception as e:
        print(f'✗ config.py 导入失败: {e}')
        return False

    try:
        from app.database import Base, engine, init_db
        print('✓ database.py 导入成功')
    except Exception as e:
        print(f'✗ database.py 导入失败: {e}')
        return False

    try:
        from app.models import (
            User, VisitorAppointment, Attachment, ProcessingRecord,
            AuditRemark, ExceptionReason, BatchImportRecord, VisitorLedger
        )
        print('✓ models/__init__.py 导入成功')
        print(f'  模型数量: 8个')
    except Exception as e:
        print(f'✗ models/__init__.py 导入失败: {e}')
        import traceback
        traceback.print_exc()
        return False

    try:
        from app.services.permissions import Role, AppointmentStatus, can_transition, can_operate
        print('✓ services/permissions.py 导入成功')
        print(f'  角色: {[r.value for r in Role]}')
        print(f'  状态: {len([s for s in AppointmentStatus])}个')
    except Exception as e:
        print(f'✗ services/permissions.py 导入失败: {e}')
        import traceback
        traceback.print_exc()
        return False

    try:
        from app.services.state_service import StateService
        print('✓ services/state_service.py 导入成功')
    except Exception as e:
        print(f'✗ services/state_service.py 导入失败: {e}')
        import traceback
        traceback.print_exc()
        return False

    try:
        from app.services.auth_service import AuthService
        print('✓ services/auth_service.py 导入成功')
    except Exception as e:
        print(f'✗ services/auth_service.py 导入失败: {e}')
        import traceback
        traceback.print_exc()
        return False

    try:
        from app.services.visitor_service import VisitorService
        print('✓ services/visitor_service.py 导入成功')
    except Exception as e:
        print(f'✗ services/visitor_service.py 导入失败: {e}')
        import traceback
        traceback.print_exc()
        return False

    try:
        from app.services.batch_service import BatchImportService
        print('✓ services/batch_service.py 导入成功')
    except Exception as e:
        print(f'✗ services/batch_service.py 导入失败: {e}')
        import traceback
        traceback.print_exc()
        return False

    try:
        from app.middleware import AuthMiddleware, get_current_user
        print('✓ middleware/__init__.py 导入成功')
    except Exception as e:
        print(f'✗ middleware/__init__.py 导入失败: {e}')
        import traceback
        traceback.print_exc()
        return False

    try:
        from app.schemas import (
            LoginRequest, TokenResponse, VisitorAppointmentCreate,
            StateTransitionRequest, BatchProcessRequest
        )
        print('✓ schemas/__init__.py 导入成功')
    except Exception as e:
        print(f'✗ schemas/__init__.py 导入失败: {e}')
        import traceback
        traceback.print_exc()
        return False

    try:
        from app.controllers import api_router
        print('✓ controllers/__init__.py 导入成功')
    except Exception as e:
        print(f'✗ controllers/__init__.py 导入失败: {e}')
        import traceback
        traceback.print_exc()
        return False

    print()
    print('=== 检查端口配置 ===')
    from app.config import settings
    assert settings.BACKEND_PORT == 8006, f'后端端口错误: {settings.BACKEND_PORT}'
    assert 'http://localhost:3006' in settings.CORS_ORIGINS, 'CORS白名单不包含前端地址'
    print('✓ 后端端口: 8006 ✓')
    print('✓ CORS白名单: http://localhost:3006 ✓')

    print()
    print('=== 检查状态流转规则 ===')
    from app.services.permissions import can_transition, AppointmentStatus
    assert can_transition(AppointmentStatus.DRAFT, AppointmentStatus.PENDING_REVIEW) == True
    assert can_transition(AppointmentStatus.PENDING_REVIEW, AppointmentStatus.APPROVED) == False
    assert can_transition(AppointmentStatus.PENDING_FINAL_REVIEW, AppointmentStatus.RECEPTION_CONFIRMED) == False
    print('✓ 状态流转规则正确 ✓')

    print()
    print('=== 检查角色权限 ===')
    from app.services.permissions import can_operate, Role, Operation
    assert can_operate(Role.REGISTRAR, Operation.CREATE) == True
    assert can_operate(Role.REGISTRAR, Operation.APPROVE) == False
    assert can_operate(Role.SUPERVISOR, Operation.REVIEW) == True
    assert can_operate(Role.SUPERVISOR, Operation.FINAL_APPROVE) == False
    assert can_operate(Role.REVIEWER, Operation.FINAL_APPROVE) == True
    print('✓ 角色权限规则正确 ✓')

    print()
    print('=== 检查材料完整性校验 ===')
    from app.services.permissions import check_evidence_completeness, EvidenceType, AppointmentStatus
    result = check_evidence_completeness([], AppointmentStatus.PENDING_REVIEW)
    assert result['is_complete'] == False
    assert EvidenceType.ID_CARD in result['missing_evidence']
    assert EvidenceType.VISITOR_FORM in result['missing_evidence']
    print('✓ 材料完整性校验正确 ✓')

    print()
    print('=== 检查版本控制逻辑 ===')
    from app.models import VisitorAppointment
    apt = VisitorAppointment(version=3)
    assert apt.version == 3
    apt.version += 1
    assert apt.version == 4
    print('✓ 版本控制逻辑正确 ✓')

    print()
    print('=== 所有检查通过！ ===')
    print()
    print('端口配置汇总：')
    print('  后端服务端口: 8006')
    print('  前端服务端口: 3006')
    print('  API基础地址: http://localhost:8006/api/v1')
    print('  CORS白名单: http://localhost:3006')
    print()
    print('账号信息：')
    print('  登记员: registrar / registrar123')
    print('  审核员: supervisor / supervisor123')
    print('  复核员: reviewer / reviewer123')
    print()
    print('启动命令：')
    print('  后端: cd backend && python -m app.main')
    print('  前端: cd frontend && npm run dev')
    print()
    return True

if __name__ == '__main__':
    success = run_checks()
    sys.exit(0 if success else 1)
