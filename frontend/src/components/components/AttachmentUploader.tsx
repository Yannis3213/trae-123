import React, { useRef, useState, useMemo } from 'react';
import { decorationApi, type Attachment, type ToastType } from '../api';

interface AttachmentUploaderProps {
  orderId: number;
  stage: 'registration' | 'verification' | 'review';
  attachments: Attachment[];
  canUpload: boolean;
  canDelete?: (att: Attachment) => boolean;
  currentUserId?: number;
  onUploaded: () => void;
  showToast: (type: ToastType, message: string) => void;
}

const EVIDENCE_TYPES = [
  { value: 'construction_drawing', label: '施工图纸' },
  { value: 'qualification', label: '资质证明' },
  { value: 'site_photo', label: '现场照片' },
  { value: 'safety_doc', label: '安全资料' },
  { value: 'inspection_report', label: '巡检报告' },
  { value: 'approval_doc', label: '审批文件' },
  { value: 'other', label: '其他材料' },
];

export default function AttachmentUploader({
  orderId,
  stage,
  attachments,
  canUpload,
  canDelete,
  currentUserId,
  onUploaded,
  showToast,
}: AttachmentUploaderProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [evidenceType, setEvidenceType] = useState('other');
  const [description, setDescription] = useState('');

  const authQuery = useMemo(() => {
    const stored = localStorage.getItem('decoration_current_user');
    if (!stored) return '';
    try {
      const u = JSON.parse(stored);
      if (u.id && u.username) {
        return `?uid=${encodeURIComponent(u.id)}&uname=${encodeURIComponent(u.username)}`;
      }
    } catch { /* ignore */ }
    return '';
  }, []);

  const baseUrl = import.meta.env.DEV ? 'http://localhost:8005' : '';

  const downloadUrl = (url: string) => baseUrl + url + authQuery;

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 20 * 1024 * 1024) {
      showToast('error', '文件大小不能超过 20MB');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('stage', stage);
      formData.append('evidence_type', evidenceType);
      if (description.trim()) formData.append('description', description.trim());

      const res: any = await decorationApi.uploadAttachment(orderId, formData);
      if (res.code === 200) {
        showToast('success', res.message || '上传成功');
        setDescription('');
        onUploaded();
      } else {
        showToast('error', res.message || '上传失败');
      }
    } catch (err: any) {
      showToast('error', err.response?.data?.message || err.message || '上传失败');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDelete = async (att: Attachment) => {
    if (!window.confirm(`确定删除附件「${att.file_name}」吗？`)) return;
    try {
      const res: any = await decorationApi.deleteAttachment(orderId, att.id);
      if (res.code === 200) {
        showToast('success', res.message || '已删除');
        onUploaded();
      } else {
        showToast('error', res.message || '删除失败');
      }
    } catch (err: any) {
      showToast('error', err.response?.data?.message || '删除失败');
    }
  };

  return (
    <div style={{ marginTop: 4 }}>
      {canUpload && (
        <div style={{ padding: 12, border: '1px dashed var(--border)', borderRadius: 8, marginBottom: 10, background: '#f8fafc' }}>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 8, fontWeight: 500 }}>
            📤 上传附件/证据材料
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <select
              className="form-control"
              style={{ width: 'auto', minWidth: 140 }}
              value={evidenceType}
              onChange={(e) => setEvidenceType(e.target.value)}
            >
              {EVIDENCE_TYPES.map(t => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
            <input
              type="text"
              className="form-control"
              style={{ width: 'auto', minWidth: 200, flex: 1 }}
              placeholder="说明（可选）"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
            <input
              ref={fileInputRef}
              type="file"
              style={{ display: 'none' }}
              onChange={handleFileSelect}
              accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.zip"
            />
            <button
              className="btn btn-sm btn-primary"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
            >
              {uploading ? '⏳ 上传中...' : '📎 选择文件上传'}
            </button>
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>
            支持图片/PDF/Word/Excel/压缩包，单文件不超过 20MB；上传后自动记录处理记录与审计轨迹
          </div>
        </div>
      )}

      {attachments.length === 0 ? (
        <div style={{ padding: '12px', textAlign: 'center', color: 'var(--text-muted)', background: '#f8fafc', borderRadius: 6, fontSize: 12 }}>
          暂无上传的附件
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {attachments.map(a => {
            const canDel = canDelete ? canDelete(a) : (a.uploaded_by === currentUserId);
            return (
              <div
                key={a.id}
                style={{
                  padding: '8px 12px',
                  background: '#f8fafc',
                  borderRadius: 6,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
                  <span style={{ flexShrink: 0 }}>📄</span>
                  <a
                    href={downloadUrl(a.url || '')}
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      fontWeight: 500,
                      color: 'var(--primary)',
                      textDecoration: 'none',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {a.file_name}
                  </a>
                  {a.evidence_type && (
                    <span className="badge badge-accepted" style={{ flexShrink: 0 }}>
                      {EVIDENCE_TYPES.find(t => t.value === a.evidence_type)?.label || a.evidence_type}
                    </span>
                  )}
                  {a.description && (
                    <span style={{ fontSize: 12, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      · {a.description}
                    </span>
                  )}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {a.uploaded_by_name} · {a.created_at?.slice(5, 16)}
                  </span>
                  {canDel && (
                    <button className="btn btn-sm" style={{ color: 'var(--danger)' }} onClick={() => handleDelete(a)}>
                      🗑 删除
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
