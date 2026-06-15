const db = require('../utils/db');
const {
  ValidationError,
  validateRolePermission,
  validateStatus,
  validateVersion,
  validateCurrentHandler,
  validateRequiredFields,
  validateAccountPeriodMaterials,
  validateLimitReviewTimeline,
  validateEffectiveConfirmationEvidence,
  validateEvidence,
  validateDuplicateSubmit
} = require('../utils/validator');

const ACTION_CONFIG = {
  SUBMIT: {
    allowedRoles: ['credit_clerk'],
    allowedStatuses: ['DRAFT', 'PENDING_CORRECTION'],
    moduleType: 'account_period',
    checkHandler: false,
    requireVersion: true
  },
  PROCESS_ACCOUNT_PERIOD: {
    allowedRoles: ['credit_supervisor'],
    allowedStatuses: ['PENDING_CONFIRMATION', 'PENDING_CORRECTION', 'RECHECKED'],
    moduleType: 'account_period',
    checkHandler: true,
    requireVersion: true,
    requireEvidence: true,
    evidenceModule: 'account_period',
    materialCheck: 'account_period'
  },
  PROCESS_LIMIT_REVIEW: {
    allowedRoles: ['credit_supervisor'],
    allowedStatuses: ['ACCOUNT_PERIOD_PROCESSING', 'PENDING_REVIEW', 'RECHECKED'],
    moduleType: 'limit_review',
    checkHandler: true,
    requireVersion: true,
    timelineCheck: true
  },
  SUBMIT_FOR_REVIEW: {
    allowedRoles: ['credit_supervisor'],
    allowedStatuses: ['LIMIT_REVIEW_PROCESSING'],
    moduleType: 'effective_confirmation',
    checkHandler: true,
    requireVersion: true
  },
  CONFIRM_EFFECTIVE: {
    allowedRoles: ['platform_reviewer'],
    allowedStatuses: ['PENDING_REVIEW', 'RECHECKED'],
    moduleType: 'effective_confirmation',
    checkHandler: false,
    requireVersion: true,
    requireEvidence: true,
    evidenceModule: 'effective_confirmation'
  },
  ARCHIVE: {
    allowedRoles: ['platform_reviewer'],
    allowedStatuses: ['EFFECTIVE_CONFIRMATION', 'RECHECKED'],
    moduleType: null,
    checkHandler: true,
    requireVersion: true
  },
  RETURN_CORRECTION: {
    allowedRoles: ['credit_supervisor', 'platform_reviewer'],
    allowedStatuses: ['PENDING_CONFIRMATION', 'ACCOUNT_PERIOD_PROCESSING', 'LIMIT_REVIEW_PROCESSING', 'PENDING_REVIEW', 'EFFECTIVE_CONFIRMATION'],
    moduleType: null,
    checkHandler: false,
    requireVersion: true
  },
  MARK_ABNORMAL: {
    allowedRoles: ['credit_supervisor', 'platform_reviewer', 'merchant_operations'],
    allowedStatuses: ['PENDING_CONFIRMATION', 'ACCOUNT_PERIOD_PROCESSING', 'LIMIT_REVIEW_PROCESSING', 'PENDING_REVIEW', 'EFFECTIVE_CONFIRMATION', 'PENDING_CORRECTION'],
    moduleType: null,
    checkHandler: false,
    requireVersion: true
  },
  RECHECK: {
    allowedRoles: ['platform_reviewer', 'merchant_operations'],
    allowedStatuses: ['ABNORMAL'],
    moduleType: null,
    checkHandler: false,
    requireVersion: true
  },
  REJECT: {
    allowedRoles: ['platform_reviewer'],
    allowedStatuses: ['PENDING_REVIEW', 'EFFECTIVE_CONFIRMATION', 'RECHECKED'],
    moduleType: null,
    checkHandler: false,
    requireVersion: true
  },
  RESOLVE_EXCEPTION: {
    allowedRoles: ['merchant_operations', 'platform_reviewer'],
    allowedStatuses: ['ABNORMAL'],
    moduleType: null,
    checkHandler: false,
    requireVersion: true
  }
};

class UnifiedValidationChain {
  constructor(actionKey, req) {
    this.actionKey = actionKey;
    this.req = req;
    this.user = req.user;
    this.config = ACTION_CONFIG[actionKey];
    this.errors = [];
    this.application = null;
  }

  loadApplication(id) {
    this.application = db.prepare('SELECT * FROM credit_applications WHERE id = ?').get(id);
    if (!this.application) {
      this.applicationId = id;
    }
    return this;
  }

  checkApplicationExists() {
    if (!this.application) {
      throw new ValidationError('授信申请不存在', 'NOT_FOUND');
    }
    return this;
  }

  checkRole() {
    const allowedRoles = this.config.allowedRoles;
    validateRolePermission(this.user.role, allowedRoles);
    return this;
  }

  checkCreator() {
    if (this.actionKey === 'SUBMIT' && this.user.role === 'credit_clerk') {
      if (this.application.created_by !== this.user.username) {
        throw new ValidationError('只能提交自己创建的申请', 'PERMISSION_DENIED');
      }
    }
    return this;
  }

  checkStatus() {
    validateStatus(this.application, this.config.allowedStatuses);
    return this;
  }

  checkVersion() {
    if (this.config.requireVersion) {
      const clientVersion = this.req.body.version;
      if (clientVersion === undefined || clientVersion === null || clientVersion === '') {
        throw new ValidationError('缺少版本号，请刷新页面后重试', 'MISSING_VERSION');
      }
      validateVersion(this.application, parseInt(clientVersion, 10));
    }
    return this;
  }

  checkCurrentHandler() {
    if (this.config.checkHandler) {
      validateCurrentHandler(this.application, this.user.username);
    }
    return this;
  }

  checkDuplicateSubmit() {
    validateDuplicateSubmit(this.application, this.actionKey);
    return this;
  }

  checkEvidence() {
    if (this.config.requireEvidence) {
      validateEvidence(this.application.id, this.config.evidenceModule);
    }
    return this;
  }

  checkMaterials() {
    if (this.config.materialCheck === 'account_period') {
      validateAccountPeriodMaterials(this.application.id);
    }
    if (this.config.evidenceModule === 'effective_confirmation') {
      validateEffectiveConfirmationEvidence(this.application.id);
    }
    return this;
  }

  checkTimeline() {
    if (this.config.timelineCheck) {
      validateLimitReviewTimeline(this.application);
    }
    return this;
  }

  checkRequiredFields(fields) {
    validateRequiredFields(this.req.body, fields);
    return this;
  }

  checkReturnCorrectionNeedReason() {
    if (this.actionKey === 'RETURN_CORRECTION' && !this.req.body.reason) {
      throw new ValidationError('退回补正必须填写原因', 'MISSING_REASON');
    }
    return this;
  }

  execute() {
    const auditDetail = [];

    try {
      auditDetail.push(`操作: ${this.actionKey}`);
      auditDetail.push(`操作人: ${this.user.username}(${this.user.role}`);

      this.checkRole();
      this.checkCreator();
      this.checkStatus();
      this.checkCurrentHandler();
      this.checkDuplicateSubmit();
      this.checkEvidence();
      this.checkMaterials();
      this.checkTimeline();

      return {
        ok: true,
        application: this.application,
        auditDetail: auditDetail.join('; ')
      };
    } catch (e) {
      if (e instanceof ValidationError) {
        if (this.application && e.code !== 'NOT_FOUND') {
          try {
            const persistFailTx = db.transaction(() => {
              db.prepare(`
                INSERT INTO exception_reasons (application_id, module_type, reason_type, description, reported_by)
                VALUES (?, ?, ?, ?, ?)
              `).run(
                this.application.id,
                this.application.current_module || this.config.moduleType || 'system',
                e.code,
                e.message,
                this.user.username
              );

              db.prepare(`
                INSERT INTO audit_notes (application_id, action, operator, operator_role, detail)
                VALUES (?, ?, ?, ?, ?)
              `).run(
                this.application.id,
                `VALIDATION_FAIL_${this.actionKey}`,
                this.user.username,
                this.user.role,
                `校验失败[${e.code}]: ${e.message}`
              );
            });
            persistFailTx();
          } catch (inner) {
            console.error('异常记录失败:', inner);
          }
        }
      }
      throw e;
    }
  }
}

function createValidationChain(actionKey) {
  return (req, res, next) => {
    req.validation = new UnifiedValidationChain(actionKey, req);
    next();
  };
}

module.exports = {
  UnifiedValidationChain,
  createValidationChain,
  ACTION_CONFIG
};
