import { useState } from "react";

interface ModalProps {
  title: string;
  open: boolean;
  onClose: () => void;
  onOk?: () => void;
  okText?: string;
  cancelText?: string;
  width?: number;
  children: React.ReactNode;
  footer?: React.ReactNode;
  okDisabled?: boolean;
}

export default function Modal({
  title,
  open,
  onClose,
  onOk,
  okText = "确定",
  cancelText = "取消",
  width = 600,
  children,
  footer,
  okDisabled = false,
}: ModalProps) {
  if (!open) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal"
        style={{ width: `${width}px` }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div className="modal-title">{title}</div>
          <button className="modal-close" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer === undefined ? (
          <div className="modal-footer">
            <button className="btn" onClick={onClose}>
              {cancelText}
            </button>
            {onOk && (
              <button
                className="btn btn-primary"
                onClick={onOk}
                disabled={okDisabled}
              >
                {okText}
              </button>
            )}
          </div>
        ) : (
          footer
        )}
      </div>
    </div>
  );
}
