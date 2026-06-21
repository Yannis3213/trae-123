import React, { useState } from 'react';

function BatchOperationModal({ selectedCount, role, onSubmit, onClose }) {
  const [action, setAction] = useState('submit_verification');
  const [remark, setRemark] = useState('');

  const actions = [
    { value: 'submit_verification', label: '批量提交核验', roles: ['教务老师'] },
  ];

  const availableActions = actions.filter(a => a.roles.includes(role));

  const handleSubmit = () => {
    onSubmit(action, remark);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>批量操作</h3>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>
        <div className="modal-body">
          <p style={{ marginBottom: '16px' }}>已选择 <strong>{selectedCount}</strong> 条服务单</p>
          <div className="form-group">
            <label>操作类型</label>
            <select value={action} onChange={(e) => setAction(e.target.value)}>
              {availableActions.map(a => (
                <option key={a.value} value={a.value}>{a.label}</option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label>备注</label>
            <textarea
              value={remark}
              onChange={(e) => setRemark(e.target.value)}
              placeholder="请输入备注信息（可选）"
            />
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn btn-default" onClick={onClose}>取消</button>
          <button className="btn btn-primary" onClick={handleSubmit}>确认</button>
        </div>
      </div>
    </div>
  );
}

export default BatchOperationModal;
