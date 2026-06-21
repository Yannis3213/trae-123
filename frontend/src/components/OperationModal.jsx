import React, { useState } from 'react';

function OperationModal({ title, showEvidence, showRemark, showExceptionReason, showReturnReason, onSubmit, onClose }) {
  const [evidence, setEvidence] = useState('');
  const [remark, setRemark] = useState('');
  const [exceptionReason, setExceptionReason] = useState('');
  const [returnReason, setReturnReason] = useState('');

  const handleSubmit = () => {
    if (showExceptionReason && !exceptionReason) {
      alert('请填写异常原因');
      return;
    }
    if (showReturnReason && !returnReason) {
      alert('请填写退回原因');
      return;
    }
    onSubmit({ evidence, remark, exception_reason: exceptionReason, return_reason: returnReason });
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>{title}</h3>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>
        <div className="modal-body">
          {showEvidence && (
            <div className="form-group">
              <label>证据材料</label>
              <textarea
                value={evidence}
                onChange={(e) => setEvidence(e.target.value)}
                placeholder="请输入证据材料说明（可选）"
              />
            </div>
          )}
          {showRemark && (
            <div className="form-group">
              <label>备注</label>
              <textarea
                value={remark}
                onChange={(e) => setRemark(e.target.value)}
                placeholder="请输入备注信息（可选）"
              />
            </div>
          )}
          {showExceptionReason && (
            <div className="form-group">
              <label>异常原因</label>
              <textarea
                value={exceptionReason}
                onChange={(e) => setExceptionReason(e.target.value)}
                placeholder="请填写异常原因"
              />
            </div>
          )}
          {showReturnReason && (
            <div className="form-group">
              <label>退回原因</label>
              <textarea
                value={returnReason}
                onChange={(e) => setReturnReason(e.target.value)}
                placeholder="请填写退回原因"
              />
            </div>
          )}
        </div>
        <div className="modal-footer">
          <button className="btn btn-default" onClick={onClose}>取消</button>
          <button className="btn btn-primary" onClick={handleSubmit}>确认</button>
        </div>
      </div>
    </div>
  );
}

export default OperationModal;
