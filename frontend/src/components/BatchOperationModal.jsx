import React, { useState, useMemo } from 'react';

const ACTION_CONFIG = {
  教务老师: [
    {
      value: 'submit_verification',
      label: '批量提交核验',
      requiredStage: '登记',
      showFields: ['evidence', 'remark'],
      btnClass: 'btn-primary',
    },
    {
      value: 'correct',
      label: '批量补正后重提',
      requiredStage: '登记',
      requiredReturned: true,
      showFields: ['evidence', 'remark'],
      btnClass: 'btn-warning',
    },
  ],
  班主任: [
    {
      value: 'verify_pass',
      label: '批量核验通过',
      requiredStage: '过程核验',
      showFields: ['evidence', 'remark'],
      btnClass: 'btn-success',
    },
    {
      value: 'verify_exception',
      label: '批量标记异常',
      requiredStage: '过程核验',
      showFields: ['evidence', 'remark', 'exception_reason'],
      requiredFields: ['exception_reason'],
      btnClass: 'btn-danger',
    },
    {
      value: 'return',
      label: '批量退回补正',
      requiredStage: '过程核验',
      showFields: ['evidence', 'remark', 'exception_reason', 'return_reason'],
      requiredFields: ['return_reason'],
      btnClass: 'btn-warning',
    },
  ],
  校区校长: [
    {
      value: 'principal_pass',
      label: '批量复核通过',
      requiredStage: '复核归档',
      showFields: ['evidence', 'remark'],
      btnClass: 'btn-success',
    },
    {
      value: 'principal_exception',
      label: '批量标记异常',
      requiredStage: '复核归档',
      showFields: ['evidence', 'remark', 'exception_reason'],
      requiredFields: ['exception_reason'],
      btnClass: 'btn-danger',
    },
  ],
};

function BatchOperationModal({ selectedOrders = [], role, onSubmit, onClose }) {
  const selectedCount = selectedOrders.length;
  const [action, setAction] = useState('');
  const [evidence, setEvidence] = useState('');
  const [remark, setRemark] = useState('');
  const [exceptionReason, setExceptionReason] = useState('');
  const [returnReason, setReturnReason] = useState('');

  const stageStats = useMemo(() => {
    const stats = {};
    const returnedCount = selectedOrders.filter(o => o.is_returned).length;
    selectedOrders.forEach(o => {
      const stage = o.current_stage;
      if (!stats[stage]) stats[stage] = 0;
      stats[stage]++;
    });
    return { stats, returnedCount };
  }, [selectedOrders]);

  const availableActions = useMemo(() => {
    const configs = ACTION_CONFIG[role] || [];
    return configs.filter(cfg => {
      const stageCount = stageStats.stats[cfg.requiredStage] || 0;
      if (stageCount === 0) return false;
      if (cfg.requiredReturned && stageStats.returnedCount === 0) return false;
      return true;
    });
  }, [role, stageStats]);

  React.useEffect(() => {
    if (availableActions.length > 0 && !availableActions.find(a => a.value === action)) {
      setAction(availableActions[0].value);
    }
  }, [availableActions, action]);

  const currentConfig = availableActions.find(a => a.value === action) || { showFields: [] };

  const isFieldRequired = (field) => {
    return currentConfig.requiredFields?.includes(field);
  };

  const validateRequired = () => {
    const required = currentConfig.requiredFields || [];
    for (const field of required) {
      if (field === 'exception_reason' && !exceptionReason.trim()) {
        alert('请填写异常原因');
        return false;
      }
      if (field === 'return_reason' && !returnReason.trim()) {
        alert('请填写退回原因');
        return false;
      }
    }
    return true;
  };

  const handleSubmit = () => {
    if (!validateRequired()) return;
    onSubmit({
      action,
      evidence,
      remark,
      exception_reason: exceptionReason,
      return_reason: returnReason,
    });
  };

  const FIELD_LABEL = {
    evidence: '证据材料',
    remark: '备注说明',
    exception_reason: '异常原因',
    return_reason: '退回原因',
  };

  const FIELD_PLACEHOLDER = {
    evidence: '上传或记录证据材料信息（可选）',
    remark: '批量操作的备注说明（可选）',
    exception_reason: '请详细说明异常原因，将同步记录到服务单和历史记录',
    return_reason: '请详细说明退回原因，教务老师将据此进行补正',
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ minWidth: '560px' }}>
        <div className="modal-header">
          <h3>批量操作</h3>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>
        <div className="modal-body">
          <div style={{ marginBottom: '16px', padding: '12px', background: '#f5f7fa', borderRadius: '4px' }}>
            <p style={{ margin: '0 0 8px 0' }}>已选择 <strong style={{ color: '#1890ff' }}>{selectedCount}</strong> 条服务单</p>
            <div style={{ fontSize: '13px', color: '#666', lineHeight: '1.8' }}>
              <span>阶段分布：</span>
              {Object.entries(stageStats.stats).length > 0 ? (
                Object.entries(stageStats.stats).map(([stage, count]) => (
                  <span key={stage} style={{ marginRight: '16px' }}>
                    <span className="stage-tag" style={{ fontSize: '12px', padding: '2px 8px', marginRight: '4px' }}>{stage}</span>
                    <strong>{count}</strong>条
                  </span>
                ))
              ) : (
                <span>无</span>
              )}
              {stageStats.returnedCount > 0 && (
                <span style={{ marginLeft: '8px', color: '#fa8c16' }}>
                  （含 <strong>{stageStats.returnedCount}</strong> 条已退回待补正）
                </span>
              )}
            </div>
          </div>

          {availableActions.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px', color: '#999' }}>
              当前选中的服务单没有可用的批量操作。<br />
              <span style={{ fontSize: '13px' }}>请检查服务单阶段是否匹配您的角色权限。</span>
            </div>
          ) : (
            <>
              <div className="form-group">
                <label>操作类型 <span style={{ color: '#f5222d' }}>*</span></label>
                <select value={action} onChange={(e) => setAction(e.target.value)}>
                  {availableActions.map(a => {
                    const stageCount = stageStats.stats[a.requiredStage] || 0;
                    const eligibleCount = a.requiredReturned ? stageStats.returnedCount : stageCount;
                    return (
                      <option key={a.value} value={a.value}>
                        {a.label}（匹配 {eligibleCount} 条）
                      </option>
                    );
                  })}
                </select>
              </div>

              {currentConfig.showFields?.map(field => (
                <div className="form-group" key={field}>
                  <label>
                    {FIELD_LABEL[field]}
                    {isFieldRequired(field) && <span style={{ color: '#f5222d' }}> *</span>}
                  </label>
                  {field === 'remark' || field === 'evidence' ? (
                    <textarea
                      value={field === 'remark' ? remark : evidence}
                      onChange={(e) => field === 'remark' ? setRemark(e.target.value) : setEvidence(e.target.value)}
                      placeholder={FIELD_PLACEHOLDER[field]}
                      rows={field === 'evidence' ? 3 : 2}
                    />
                  ) : (
                    <textarea
                      value={field === 'exception_reason' ? exceptionReason : returnReason}
                      onChange={(e) => field === 'exception_reason' ? setExceptionReason(e.target.value) : setReturnReason(e.target.value)}
                      placeholder={FIELD_PLACEHOLDER[field]}
                      rows={3}
                      style={isFieldRequired(field) ? { borderColor: '#faad14' } : {}}
                    />
                  )}
                </div>
              ))}

              <div style={{ fontSize: '12px', color: '#8c8c8c', padding: '8px', background: '#fffbe6', borderRadius: '4px', border: '1px solid #ffe58f' }}>
                <strong>操作说明：</strong>
                <ul style={{ margin: '4px 0 0 16px', padding: 0, lineHeight: '1.6' }}>
                  <li>每条服务单将单独校验阶段和版本号，不匹配的会跳过并返回错误信息</li>
                  <li>操作完成后，所有服务单的版本号会自动递增，防止并发覆盖写入</li>
                  <li>操作证据、异常原因、退回原因会同步持久化到服务单主表和历史记录表</li>
                </ul>
              </div>
            </>
          )}
        </div>
        <div className="modal-footer">
          <button className="btn btn-default" onClick={onClose}>取消</button>
          <button
            className={`btn ${currentConfig.btnClass || 'btn-primary'}`}
            onClick={handleSubmit}
            disabled={availableActions.length === 0}
          >
            确认批量操作
          </button>
        </div>
      </div>
    </div>
  );
}

export default BatchOperationModal;
