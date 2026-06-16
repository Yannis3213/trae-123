import { h } from 'preact';
import { useState, useEffect } from 'preact/hooks';
import { apiGet, apiPost, apiPut } from '../hooks/useApi';
import { useAuth } from '../hooks/useAuth';
import { StatusBadge } from '../components/StatusBadge';
import { AlertBadge } from '../components/AlertBadge';
import { ReturnModal } from '../components/ReturnModal';
import { AddUsageRecordModal } from '../components/AddUsageRecordModal';
import type { CalibrationFormDetail, UserRole, AuditNote, ExceptionRecord } from '@shared/types';
import { ROLE_LABELS } from '@shared/types';

type TabKey = 'calibration' | 'usage' | 'exception';

export function CalibrationDetail({ id }: { id: string }) {
  const { currentUser, role } = useAuth();
  const [detail, setDetail] = useState<CalibrationFormDetail | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>('calibration');
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [showUsageModal, setShowUsageModal] = useState(false);
  const [newExceptionReason, setNewExceptionReason] = useState('');
  const [newExceptionCategory, setNewExceptionCategory] = useState('');
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    fetchDetail();
  }, [id]);

  async function fetchDetail() {
    setLoading(true);
    try {
      const data = await apiGet<CalibrationFormDetail>(`/api/calibrations/${id}`);
      setDetail(data);
    } catch {
      setDetail(null);
    } finally {
      setLoading(false);
    }
  }

  async function handleStatusChange(status: '待确认' | '异常' | '已复查', reason?: string) {
    if (!detail) return;
    setActionLoading(true);
    try {
      await apiPut(`/api/calibrations/${detail.id}/status`, { status, reason });
      await fetchDetail();
    } catch (err) {
      alert(err instanceof Error ? err.message : '操作失败');
    } finally {
      setActionLoading(false);
    }
  }

  async function handleCollectorSupplement() {
    if (!detail) return;
    setActionLoading(true);
    try {
      await apiPut(`/api/calibrations/${detail.id}`, {
        alertLevel: '正常',
        action: '补齐材料',
      });
      await fetchDetail();
    } catch (err) {
      alert(err instanceof Error ? err.message : '操作失败');
    } finally {
      setActionLoading(false);
    }
  }

  async function handleCollectorResubmit() {
    if (!detail) return;
    setActionLoading(true);
    try {
      const engineerUser = await apiGet<Array<{id: number; name: string}>>('/api/users?role=engineer');
      if (engineerUser.length > 0) {
        await apiPut(`/api/calibrations/${detail.id}`, {
          responsiblePersonId: engineerUser[0].id,
          responsiblePersonName: engineerUser[0].name,
          alertLevel: '正常',
          action: '重新提交',
        });
      }
      await fetchDetail();
    } catch (err) {
      alert(err instanceof Error ? err.message : '操作失败');
    } finally {
      setActionLoading(false);
    }
  }

  async function handleEngineerProcess() {
    if (!detail) return;
    setActionLoading(true);
    try {
      await apiPost(`/api/calibrations/${detail.id}/process-records`, {
        action: '开始办理',
        content: '检测工程师开始办理校准单',
        status: detail.status,
      });
      await fetchDetail();
    } catch (err) {
      alert(err instanceof Error ? err.message : '操作失败');
    } finally {
      setActionLoading(false);
    }
  }

  async function handleDirectorConfirm() {
    await handleStatusChange('已复查');
  }

  async function handleDirectorMarkReviewed() {
    await handleStatusChange('已复查');
  }

  async function handleAddException() {
    if (!detail || !newExceptionReason.trim() || !newExceptionCategory.trim()) return;
    setActionLoading(true);
    try {
      await apiPost(`/api/calibrations/${detail.id}/exceptions`, {
        reason: newExceptionReason,
        category: newExceptionCategory,
      });
      setNewExceptionReason('');
      setNewExceptionCategory('');
      await fetchDetail();
    } catch (err) {
      alert(err instanceof Error ? err.message : '操作失败');
    } finally {
      setActionLoading(false);
    }
  }

  async function handleUploadAttachment(e: Event) {
    const input = e.target as HTMLInputElement;
    if (!input.files?.length || !detail) return;
    const formData = new FormData();
    formData.append('file', input.files[0]);
    setActionLoading(true);
    try {
      await apiPost(`/api/calibrations/${detail.id}/attachments`, formData);
      await fetchDetail();
    } catch (err) {
      alert(err instanceof Error ? err.message : '上传失败');
    } finally {
      setActionLoading(false);
      input.value = '';
    }
  }

  if (loading) {
    return <div class="text-center py-12 text-slate-400">加载中...</div>;
  }

  if (!detail) {
    return <div class="text-center py-12 text-slate-400">未找到该校准单</div>;
  }

  const tabs: Array<{ key: TabKey; label: string }> = [
    { key: 'calibration', label: '设备校准' },
    { key: 'usage', label: '使用记录' },
    { key: 'exception', label: '异常维护' },
  ];

  const canMarkException = role === 'engineer' && ROLE_TRANSITIONS.engineer?.[detail.status]?.includes('异常');
  const canSubmitReview = role === 'engineer' && ROLE_TRANSITIONS.engineer?.[detail.status]?.includes('已复查');
  const canConfirmClose = role === 'director' && ROLE_TRANSITIONS.director?.[detail.status]?.includes('已复查');
  const canReturn = role === 'director' && detail.status !== '已复查';

  return (
    <div>
      <div class="flex items-center gap-3 mb-6">
        <button class="btn-secondary text-sm" onClick={() => { location.href = '/'; }}>
          ← 返回列表
        </button>
        <h2 class="text-xl font-bold text-slate-800">{detail.formNo}</h2>
        <StatusBadge status={detail.status} />
        <AlertBadge level={detail.alertLevel} />
      </div>

      <div class="card-base p-6 mb-6">
        <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4 text-sm">
          <InfoItem label="单号" value={detail.formNo} />
          <InfoItem label="设备名称" value={detail.equipmentName} />
          <InfoItem label="设备型号" value={detail.equipmentModel} />
          <InfoItem label="校准日期" value={detail.calibrationDate} />
          <InfoItem label="校准结果" value={detail.calibrationResult} />
          <div>
            <span class="text-slate-400">状态</span>
            <div class="mt-1"><StatusBadge status={detail.status} /></div>
          </div>
          <div>
            <span class="text-slate-400">告警等级</span>
            <div class="mt-1"><AlertBadge level={detail.alertLevel} /></div>
          </div>
          <InfoItem label="负责人" value={detail.responsiblePersonName} />
          <InfoItem label="截止日期" value={detail.deadline} />
          <InfoItem label="创建时间" value={new Date(detail.createdAt).toLocaleString('zh-CN')} />
        </div>
      </div>

      <div class="flex gap-6">
        <div class="flex-1 min-w-0">
          <div class="border-b border-slate-200 mb-4">
            <div class="flex gap-0">
              {tabs.map((tab) => (
                <button
                  key={tab.key}
                  class={`px-4 py-2 text-sm ${activeTab === tab.key ? 'tab-active' : 'tab-inactive'}`}
                  onClick={() => setActiveTab(tab.key)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {activeTab === 'calibration' && (
            <div class="card-base p-5">
              <div class="grid grid-cols-2 gap-4 text-sm mb-4">
                <InfoItem label="校准日期" value={detail.calibrationDate} />
                <InfoItem label="校准结果" value={detail.calibrationResult} />
              </div>
              <div class="border-t border-slate-100 pt-4">
                <div class="flex items-center justify-between mb-3">
                  <h4 class="text-sm font-medium text-slate-700">附件</h4>
                  <label class="btn-secondary text-xs cursor-pointer">
                    上传附件
                    <input type="file" class="hidden" onChange={handleUploadAttachment} />
                  </label>
                </div>
                {detail.attachments.length === 0 ? (
                  <p class="text-xs text-slate-400">暂无附件</p>
                ) : (
                  <ul class="space-y-2">
                    {detail.attachments.map((att) => (
                      <li key={att.id} class="flex items-center justify-between text-sm p-2 bg-slate-50 rounded">
                        <span class="text-slate-700">{att.filename}</span>
                        <span class="text-xs text-slate-400">{att.uploadedBy} · {new Date(att.uploadedAt).toLocaleString('zh-CN')}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {activeTab === 'usage' && (
            <div class="card-base p-5">
              <div class="flex items-center justify-between mb-4">
                <h4 class="text-sm font-medium text-slate-700">使用记录</h4>
                {role === 'engineer' && (
                  <button class="btn-secondary text-xs" onClick={() => setShowUsageModal(true)}>
                    + 添加记录
                  </button>
                )}
              </div>
              {detail.usageRecords.length === 0 ? (
                <p class="text-xs text-slate-400">暂无使用记录</p>
              ) : (
                <table class="w-full text-sm">
                  <thead>
                    <tr class="text-left text-xs text-slate-400 border-b border-slate-200">
                      <th class="pb-2 font-medium">使用日期</th>
                      <th class="pb-2 font-medium">使用人</th>
                      <th class="pb-2 font-medium">说明</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.usageRecords.map((r) => (
                      <tr key={r.id} class="border-b border-slate-100">
                        <td class="py-2 text-slate-600">{r.usageDate}</td>
                        <td class="py-2 text-slate-600">{r.usagePerson}</td>
                        <td class="py-2 text-slate-600">{r.usageDescription}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {activeTab === 'exception' && (
            <div class="card-base p-5">
              <div class="flex items-center justify-between mb-4">
                <h4 class="text-sm font-medium text-slate-700">异常原因</h4>
              </div>
              {detail.exceptionReasons.length === 0 ? (
                <p class="text-xs text-slate-400 mb-4">暂无异常记录</p>
              ) : (
                <ul class="space-y-2 mb-4">
                  {detail.exceptionReasons.map((r) => (
                    <li key={r.id} class="p-3 bg-red-50 border border-red-100 rounded text-sm">
                      <div class="flex items-center justify-between">
                        <span class="text-red-700 font-medium">{r.category}</span>
                        <span class="text-xs text-slate-400">{r.createdBy} · {new Date(r.createdAt).toLocaleString('zh-CN')}</span>
                      </div>
                      <p class="text-red-600 mt-1">{r.reason}</p>
                    </li>
                  ))}
                </ul>
              )}
              <div class="border-t border-slate-100 pt-4">
                <p class="text-sm font-medium text-slate-700 mb-2">添加异常原因</p>
                <div class="flex gap-2 mb-2">
                  <input
                    type="text"
                    value={newExceptionCategory}
                    onInput={(e) => setNewExceptionCategory((e.target as HTMLInputElement).value)}
                    placeholder="异常分类"
                    class="input-base text-sm"
                    style="max-width: 200px"
                  />
                  <input
                    type="text"
                    value={newExceptionReason}
                    onInput={(e) => setNewExceptionReason((e.target as HTMLInputElement).value)}
                    placeholder="异常原因描述"
                    class="input-base text-sm flex-1"
                  />
                </div>
                <button
                  class="btn-warning text-xs"
                  disabled={!newExceptionReason.trim() || !newExceptionCategory.trim() || actionLoading}
                  onClick={handleAddException}
                >
                  添加
                </button>
              </div>
            </div>
          )}
        </div>

        <div class="w-72 flex-shrink-0">
          <div class="card-base p-5">
            <h4 class="text-sm font-medium text-slate-700 mb-4">审核记录</h4>
            {detail.auditNotes.length === 0 ? (
              <p class="text-xs text-slate-400">暂无审核记录</p>
            ) : (
              <div>
                {detail.auditNotes.map((note) => (
                  <AuditNoteItem key={note.id} note={note} />
                ))}
              </div>
            )}
          </div>

          {detail.processRecords.length > 0 && (
            <div class="card-base p-5 mt-4">
              <h4 class="text-sm font-medium text-slate-700 mb-4">处理记录</h4>
              <div class="space-y-3">
                {detail.processRecords.map((record) => (
                  <div key={record.id} class="text-sm border-b border-slate-100 pb-2 last:border-0">
                    <div class="flex items-center justify-between">
                      <span class="font-medium text-slate-700">{record.action}</span>
                      <span class="text-xs text-slate-400">{ROLE_LABELS[record.operatorRole as UserRole]}</span>
                    </div>
                    <p class="text-xs text-slate-500 mt-0.5">{record.content}</p>
                    <p class="text-xs text-slate-400 mt-0.5">{record.operatorName} · {new Date(record.createdAt).toLocaleString('zh-CN')}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <div class="card-base mt-6 p-4">
        <div class="flex items-center gap-2 flex-wrap">
          <span class="text-sm text-slate-500 mr-2">操作:</span>
          {role === 'collector' && (
            <>
              <button class="btn-secondary text-sm" disabled={actionLoading} onClick={handleCollectorSupplement}>
                补齐材料
              </button>
              <button class="btn-primary text-sm" disabled={actionLoading} onClick={handleCollectorResubmit}>
                重新提交
              </button>
            </>
          )}
          {role === 'engineer' && (
            <>
              <button class="btn-primary text-sm" disabled={actionLoading} onClick={handleEngineerProcess}>
                办理
              </button>
              {canMarkException && (
                <button class="btn-danger text-sm" disabled={actionLoading} onClick={() => handleStatusChange('异常', '检测工程师标记异常')}>
                  标记异常
                </button>
              )}
              {canSubmitReview && (
                <button class="btn-warning text-sm" disabled={actionLoading} onClick={() => handleStatusChange('已复查')}>
                  提交复核
                </button>
              )}
              <button class="btn-secondary text-sm" disabled={actionLoading} onClick={() => setShowUsageModal(true)}>
                添加使用记录
              </button>
            </>
          )}
          {role === 'director' && (
            <>
              {canConfirmClose && (
                <button class="btn-primary text-sm" disabled={actionLoading} onClick={handleDirectorConfirm}>
                  确认收口
                </button>
              )}
              {canReturn && (
                <button class="btn-secondary text-sm" disabled={actionLoading} onClick={() => setShowReturnModal(true)}>
                  退回补正
                </button>
              )}
              {detail.status === '异常' && (
                <button class="btn-primary text-sm" disabled={actionLoading} onClick={handleDirectorMarkReviewed}>
                  标记已复查
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {showReturnModal && detail && (
        <ReturnModal
          formId={detail.id}
          onClose={() => setShowReturnModal(false)}
          onDone={() => { setShowReturnModal(false); fetchDetail(); }}
        />
      )}

      {showUsageModal && detail && (
        <AddUsageRecordModal
          formId={detail.id}
          onClose={() => setShowUsageModal(false)}
          onDone={() => { setShowUsageModal(false); fetchDetail(); }}
        />
      )}
    </div>
  );
}

const ROLE_TRANSITIONS: Record<string, Record<string, string[]>> = {
  collector: {
    '待确认': ['异常'],
    '异常': [],
    '已复查': [],
  },
  engineer: {
    '待确认': ['异常', '已复查'],
    '异常': ['已复查'],
    '已复查': [],
  },
  director: {
    '待确认': ['异常', '已复查'],
    '异常': ['待确认', '已复查'],
    '已复查': [],
  },
};

function InfoItem({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <span class="text-slate-400">{label}</span>
      <div class="mt-1 text-slate-700 font-medium">{value || '-'}</div>
    </div>
  );
}

function AuditNoteItem({ note }: { note: AuditNote }) {
  return (
    <div class={`timeline-item timeline-item-status-${note.status}`}>
      <div class="text-xs text-slate-400 mb-0.5">{new Date(note.createdAt).toLocaleString('zh-CN')}</div>
      <div class="text-sm text-slate-700">{note.note}</div>
      <div class="flex items-center gap-2 mt-1">
        <StatusBadge status={note.status} />
        <span class="text-xs text-slate-400">{note.createdBy}</span>
      </div>
    </div>
  );
}
