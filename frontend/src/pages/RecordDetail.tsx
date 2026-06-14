import { createSignal, createMemo, onMount, For, Show, createEffect } from 'solid-js';
import { useParams, useNavigate, A } from '@solidjs/router';
import {
  currentUser,
  setCurrentUser,
  logout,
  normalizeUser,
} from '../lib/store';
import { get, post } from '../lib/api';
import type {
  PickupRecord,
  ProcessLog,
  RecordStatus,
  UserRole,
  Attachment,
  AuditRemark,
  AbnormalReason,
  PickupType,
  DueStatus,
} from '../types';
import {
  STATUS_LABEL,
  STATUS_CATEGORY,
  DUE_STATUS_LABEL,
  ROLE_LABEL,
} from '../types';

const ALL_SWITCHABLE_USERS: { username: string; realName: string; role: UserRole; label: string }[] = [
  { username: 'registrar01', realName: '王小芳', role: 'registrar', label: '王小芳·登记员' },
  { username: 'registrar02', realName: '李小梅', role: 'registrar', label: '李小梅·登记员' },
  { username: 'auditor01',   realName: '张丽华', role: 'auditor_supervisor', label: '张丽华·审核主管' },
  { username: 'auditor02',   realName: '陈大伟', role: 'auditor_supervisor', label: '陈大伟·审核主管' },
  { username: 'principal01', realName: '赵园长', role: 'kindergarten_principal', label: '赵园长·园长' },
];

const STATUS_TAG_CLASS: Record<RecordStatus, string> = {
  pending_review: 'tag-pending_review',
  review_passed: 'tag-review_passed',
  returned_for_correction: 'tag-returned_for_correction',
  abnormal_leave_trace: 'tag-abnormal_leave_trace',
  synced: 'tag-synced',
  archived: 'tag-archived',
  overdue: 'tag-overdue',
};

interface RecordDetailData {
  record: PickupRecord;
  processing_records: ProcessLog[];
  audit_remarks: AuditRemark[];
  abnormal_reasons: AbnormalReason[];
  attachments: Attachment[];
}

function resolve<T>(obj: any, camel: string, snake: string, fallback?: T): T {
  const v = obj?.[camel] ?? obj?.[snake];
  return (v === undefined || v === null ? (fallback as any) : v) as T;
}

function normalizeRecord(r: any): PickupRecord {
  return {
    ...r,
    id: r.id,
    recordNo: resolve<string>(r, 'recordNo', 'record_no', ''),
    childId: resolve<string>(r, 'childId', 'child_id', ''),
    childName: resolve<string>(r, 'childName', 'child_name', ''),
    childClass: resolve<string>(r, 'childClass', 'child_class', ''),
    kindergartenId: resolve<string>(r, 'kindergartenId', 'kindergarten_id', ''),
    kindergartenName: resolve<string>(r, 'kindergartenName', 'kindergarten_name', ''),
    pickupDate: resolve<string>(r, 'pickupDate', 'pickup_date', ''),
    pickupType: (resolve<string>(r, 'pickupType', 'pickup_type', '入园') as PickupType),
    authorizedPersonName: resolve<string>(r, 'authorizedPersonName', 'authorized_person_name', ''),
    actualPickupPerson: resolve<string>(r, 'actualPickupPerson', 'actual_pickup_person', ''),
    actualPickupPhone: resolve<string>(r, 'actualPickupPhone', 'actual_pickup_phone', ''),
    actualPickupRelationship: resolve<string>(r, 'actualPickupRelationship', 'actual_pickup_relationship', ''),
    authorizationEvidence: resolve<string>(r, 'authorizationEvidence', 'authorization_evidence', ''),
    pickupTime: resolve<string>(r, 'pickupTime', 'pickup_time', ''),
    confirmTime: resolve<string>(r, 'confirmTime', 'confirm_time', ''),
    status: r.status as RecordStatus,
    statusName: resolve<string>(r, 'statusName', 'status_name', ''),
    currentHandlerName: resolve<string>(r, 'currentHandlerName', 'current_handler_name', ''),
    deadline: resolve<string>(r, 'deadline', 'deadline', ''),
    deadlineStatus: (resolve<string>(r, 'deadlineStatus', 'deadline_status', 'normal') as DueStatus) || 'normal',
    headTeacherRecord: resolve<string>(r, 'headTeacherRecord', 'head_teacher_record', ''),
    healthTeacherRecord: resolve<string>(r, 'healthTeacherRecord', 'health_teacher_record', ''),
    version: resolve<number>(r, 'version', 'version', 1),
    createdBy: resolve<string>(r, 'createdBy', 'created_by', ''),
    createdByName: resolve<string>(r, 'createdByName', 'created_by_name', ''),
    createdAt: resolve<string>(r, 'createdAt', 'created_at', ''),
    updatedAt: resolve<string>(r, 'updatedAt', 'updated_at', ''),
  };
}

function normalizeProcessLog(l: any): ProcessLog {
  return {
    ...l,
    id: l.id,
    action: resolve<string>(l, 'action', 'action', ''),
    actionName: resolve<string>(l, 'actionName', 'action_name', ''),
    fromStatus: resolve<string>(l, 'fromStatus', 'from_status', ''),
    fromStatusName: resolve<string>(l, 'fromStatusName', 'from_status_name', ''),
    toStatus: resolve<string>(l, 'toStatus', 'to_status', ''),
    toStatusName: resolve<string>(l, 'toStatusName', 'to_status_name', ''),
    handlerId: resolve<string>(l, 'handlerId', 'handler_id', ''),
    handlerRole: resolve<string>(l, 'handlerRole', 'handler_role', ''),
    handlerRoleName: resolve<string>(l, 'handlerRoleName', 'handler_role_name', ''),
    handlerName: resolve<string>(l, 'handlerName', 'handler_name', ''),
    processingTime: resolve<string>(l, 'processingTime', 'processing_time', ''),
    opinion: resolve<string>(l, 'opinion', 'opinion', ''),
    versionBefore: resolve<number>(l, 'versionBefore', 'version_before', 0),
    versionAfter: resolve<number>(l, 'versionAfter', 'version_after', 0),
  };
}

function normalizeAuditRemark(a: any): AuditRemark {
  return {
    ...a,
    id: a.id,
    remark: resolve<string>(a, 'remark', 'remark', ''),
    createdBy: resolve<string>(a, 'createdBy', 'created_by', ''),
    createdByName: resolve<string>(a, 'createdByName', 'created_by_name', ''),
    createdAt: resolve<string>(a, 'createdAt', 'created_at', ''),
  };
}

function normalizeAbnormalReason(ar: any): AbnormalReason {
  return {
    ...ar,
    id: ar.id,
    reasonType: resolve<string>(ar, 'reasonType', 'reason_type', ''),
    reasonTypeName: resolve<string>(ar, 'reasonTypeName', 'reason_type_name', ''),
    description: resolve<string>(ar, 'description', 'description', ''),
    reportedBy: resolve<string>(ar, 'reportedBy', 'reported_by', ''),
    reportedByName: resolve<string>(ar, 'reportedByName', 'reported_by_name', ''),
    reportedTime: resolve<string>(ar, 'reportedTime', 'reported_time', ''),
    resolved: resolve<boolean>(ar, 'resolved', 'resolved', false),
    resolvedBy: resolve<string>(ar, 'resolvedBy', 'resolved_by', ''),
    resolvedByName: resolve<string>(ar, 'resolvedByName', 'resolved_by_name', ''),
    resolvedTime: resolve<string>(ar, 'resolvedTime', 'resolved_time', ''),
    resolutionNote: resolve<string>(ar, 'resolutionNote', 'resolution_note', ''),
  };
}

function normalizeAttachment(a: any): Attachment {
  return {
    ...a,
    id: a.id,
    fileName: resolve<string>(a, 'fileName', 'file_name', ''),
    fileType: resolve<string>(a, 'fileType', 'file_type', ''),
    fileSize: resolve<number>(a, 'fileSize', 'file_size', 0),
    fileUrl: resolve<string>(a, 'fileUrl', 'file_url', ''),
    uploadedBy: resolve<string>(a, 'uploadedBy', 'uploaded_by', ''),
    uploadTime: resolve<string>(a, 'uploadTime', 'upload_time', ''),
    category: resolve<string>(a, 'category', 'category', ''),
  };
}

type ActionKey =
  | 'submit-correct'
  | 'create-new'
  | 'confirm-departure'
  | 'review-pass'
  | 'review-return'
  | 'abnormal-trace'
  | 'sync'
  | 'archive';

const ABNORMAL_TYPE_OPTIONS = [
  { value: 'identity_mismatch', label: '身份信息不符' },
  { value: 'authorization_invalid', label: '授权无效' },
  { value: 'child_refuse', label: '幼儿拒绝离开' },
  { value: 'missing_evidence', label: '凭证缺失' },
  { value: 'other', label: '其他异常' },
];

export default function RecordDetail() {
  const params = useParams();
  const navigate = useNavigate();
  const user = createMemo(() => currentUser());

  const [loading, setLoading] = createSignal(true);
  const [record, setRecord] = createSignal<PickupRecord | null>(null);
  const [logs, setLogs] = createSignal<ProcessLog[]>([]);
  const [auditRemarks, setAuditRemarks] = createSignal<AuditRemark[]>([]);
  const [abnormalReasons, setAbnormalReasons] = createSignal<AbnormalReason[]>([]);
  const [attachments, setAttachments] = createSignal<Attachment[]>([]);
  const [pendingList, setPendingList] = createSignal<PickupRecord[]>([]);

  const [currentModal, setCurrentModal] = createSignal<ActionKey | null>(null);
  const [submitting, setSubmitting] = createSignal(false);

  const [opinion, setOpinion] = createSignal('');
  const [evidence, setEvidence] = createSignal('');
  const [returnReason, setReturnReason] = createSignal('');
  function defaultConfirmTime(): string {
    const d = new Date();
    return d.toISOString().slice(0, 16).replace('T', ' ');
  }
  const [confirmTime, setConfirmTime] = createSignal<string>(defaultConfirmTime());

  const [correctPerson, setCorrectPerson] = createSignal('');
  const [correctPhone, setCorrectPhone] = createSignal('');
  const [correctRelationship, setCorrectRelationship] = createSignal('');
  const [correctEvidence, setCorrectEvidence] = createSignal('');

  const [abnormalList, setAbnormalList] = createSignal<{ reason_type: string; description: string }[]>([
    { reason_type: '', description: '' },
  ]);
  const [headTeacherRecord, setHeadTeacherRecord] = createSignal('');
  const [healthTeacherRecord, setHealthTeacherRecord] = createSignal('');

  const [remarkText, setRemarkText] = createSignal('');
  const [submittingRemark, setSubmittingRemark] = createSignal(false);

  const [resolveAbnormalId, setResolveAbnormalId] = createSignal<string>('');
  const [resolveNote, setResolveNote] = createSignal('');
  const [submittingResolve, setSubmittingResolve] = createSignal(false);

  const unresolvedAbnormalCount = createMemo(() => abnormalReasons().filter((a) => !a.resolved).length);

  function showToast(msg: string, type: 'success' | 'error' | 'warning' | 'info' = 'info') {
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 3000);
  }

  async function handleSwitchUser(targetUsername: string) {
    const target = ALL_SWITCHABLE_USERS.find((u) => u.username === targetUsername);
    if (!target) return;
    try {
      const resp = await post<{ user: any }>('/api/auth/login', {
        username: target.username,
        password: '123456',
      });
      const raw = resp.data?.user || resp.data;
      if (raw) {
        const normalized = normalizeUser(raw);
        setCurrentUser(normalized);
        showToast(`已切换到 ${normalized.realName}`, 'info');
      }
    } catch (err: unknown) {
      const e = err as { code?: string; message?: string };
      showToast(`切换失败[${e.code}]：${e.message}`, 'error');
    }
  }

  function handleLogout() {
    logout();
    navigate('/login', { replace: true });
  }

  onMount(() => {
    loadDetail();
    loadPendingList();
  });

  createEffect(() => {
    if (user() && params.id) loadDetail();
  });

  async function loadDetail() {
    setLoading(true);
    try {
      const resp = await get<RecordDetailData>(`/api/pickup-records/${params.id}`);
      const data = resp.data as any;
      if (data) {
        setRecord(normalizeRecord(data.record || data));
        if (data.processing_records) {
          setLogs((data.processing_records || []).map(normalizeProcessLog));
        }
        if (data.audit_remarks) {
          setAuditRemarks((data.audit_remarks || []).map(normalizeAuditRemark));
        }
        if (data.abnormal_reasons) {
          setAbnormalReasons((data.abnormal_reasons || []).map(normalizeAbnormalReason));
        }
        if (data.attachments) {
          setAttachments((data.attachments || []).map(normalizeAttachment));
        }
      }
    } catch (err: unknown) {
      const e = err as { code?: string; message?: string };
      showToast(`加载详情失败[${e.code}]：${e.message}`, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function loadPendingList() {
    try {
      const resp = await get<any>('/api/pickup-records', {
        status: 'pending_review,returned_for_correction,abnormal_leave_trace,overdue',
        page: 1,
        page_size: 50,
      });
      const data = resp.data as any;
      if (data?.list) {
        setPendingList(data.list.map(normalizeRecord));
      }
    } catch {
      setPendingList([]);
    }
  }

  const pendingIndex = createMemo(() => pendingList().findIndex((r) => r.id === params.id));
  const prevRecord = createMemo(() => {
    const i = pendingIndex();
    if (i <= 0) return null;
    return pendingList()[i - 1];
  });
  const nextRecord = createMemo(() => {
    const i = pendingIndex();
    if (i < 0 || i >= pendingList().length - 1) return null;
    return pendingList()[i + 1];
  });

  const isDeparture = createMemo(() => record()?.pickupType === '离园');
  const hasDepartureConfirmed = createMemo(() => !!record()?.confirmTime);

  function availableActions(): { key: ActionKey; label: string; variant: string; disabled?: boolean; hint?: string }[] {
    const rec = record();
    const u = user();
    if (!rec || !u) return [];
    const role = u.role;
    const s = rec.status;
    const actions: { key: ActionKey; label: string; variant: string; disabled?: boolean; hint?: string }[] = [];

    if (role === 'registrar') {
      if (s === 'returned_for_correction') {
        actions.push({ key: 'submit-correct', label: '补正并提交', variant: 'primary' });
      } else {
        actions.push({ key: 'create-new', label: '创建新记录', variant: 'default' });
      }
    }

    if (role === 'auditor_supervisor') {
      if (STATUS_CATEGORY[s] === 'pending' && s !== 'overdue') {
        if (isDeparture() && !hasDepartureConfirmed()) {
          actions.push({ key: 'confirm-departure', label: '✅ 离园确认', variant: 'info' });
        }

        const reviewDisabled = isDeparture() && !hasDepartureConfirmed();
        actions.push({
          key: 'review-pass',
          label: '审核通过',
          variant: 'success',
          disabled: reviewDisabled,
          hint: reviewDisabled ? '离园类型需先完成离园确认' : undefined,
        });

        actions.push({ key: 'review-return', label: '退回补正', variant: 'warning' });
        actions.push({ key: 'abnormal-trace', label: '异常留痕', variant: 'danger' });
      }
    }

    if (role === 'kindergarten_principal') {
      if (s === 'review_passed' || s === 'abnormal_leave_trace') {
        actions.push({ key: 'sync', label: '同步到监管系统', variant: 'primary' });
      }
      if (s === 'synced') {
        actions.push({ key: 'archive', label: '归档', variant: 'info' });
      }
    }

    return actions;
  }

  function openModal(key: ActionKey) {
    setCurrentModal(key);
    setOpinion('');
    setEvidence('');
    setReturnReason('');
    const d = new Date();
    setConfirmTime(d.toISOString().slice(0, 16).replace('T', ' '));

    const rec = record();
    setCorrectPerson(rec?.actualPickupPerson || '');
    setCorrectPhone(rec?.actualPickupPhone || '');
    setCorrectRelationship(rec?.actualPickupRelationship || '');
    setCorrectEvidence(rec?.authorizationEvidence || '');
    setHeadTeacherRecord(rec?.headTeacherRecord || '');
    setHealthTeacherRecord(rec?.healthTeacherRecord || '');
    setAbnormalList([{ reason_type: '', description: '' }]);
  }

  function closeModal() {
    setCurrentModal(null);
    setSubmitting(false);
  }

  function actionLabel(key: ActionKey): string {
    switch (key) {
      case 'submit-correct': return '提交补正';
      case 'create-new': return '创建新记录';
      case 'confirm-departure': return '离园确认';
      case 'review-pass': return '审核通过';
      case 'review-return': return '退回补正';
      case 'abnormal-trace': return '异常留痕';
      case 'sync': return '同步';
      case 'archive': return '归档';
      default: return key;
    }
  }

  function addAbnormalItem() {
    setAbnormalList((prev) => [...prev, { reason_type: '', description: '' }]);
  }

  function removeAbnormalItem(idx: number) {
    setAbnormalList((prev) => prev.filter((_, i) => i !== idx));
  }

  function updateAbnormalItem(idx: number, field: 'reason_type' | 'description', value: string) {
    setAbnormalList((prev) => {
      const next = prev.slice();
      next[idx] = { ...next[idx], [field]: value };
      return next;
    });
  }

  async function executeAction() {
    const rec = record();
    if (!rec) return;
    const key = currentModal();
    if (!key) return;
    const version = rec.version;

    const batchActions = ['review-pass', 'review-return', 'sync', 'archive'];
    if (batchActions.includes(key) && (typeof version !== 'number' || Number.isNaN(version))) {
      showToast(`当前记录未能获取版本号，请刷新页面后重试`, 'warning');
      return;
    }

    setSubmitting(true);
    let url = '';
    let payload: Record<string, unknown> = { version };

    try {
      switch (key) {
        case 'submit-correct':
          url = `/api/pickup-records/${rec.id}/submit`;
          payload = {
            version,
            opinion: opinion().trim() || '补正后提交',
            evidence: evidence().trim(),
          };
          break;
        case 'confirm-departure':
          url = `/api/pickup-records/${rec.id}/confirm-departure`;
          payload = {
            version,
            confirm_time: confirmTime(),
            opinion: opinion().trim() || '离园确认完成',
            evidence: evidence().trim(),
          };
          break;
        case 'review-pass':
          url = '/api/pickup-records/review';
          payload = {
            record_ids: [rec.id],
            version_map: { [rec.id]: rec.version },
            pass: true,
            opinion: opinion().trim() || '审核通过',
          };
          break;
        case 'review-return':
          if (!returnReason().trim()) {
            showToast('请填写退回原因', 'warning');
            setSubmitting(false);
            return;
          }
          url = '/api/pickup-records/review';
          payload = {
            record_ids: [rec.id],
            version_map: { [rec.id]: rec.version },
            pass: false,
            opinion: opinion().trim() || '退回补正',
            return_reason: returnReason().trim(),
          };
          break;
        case 'abnormal-trace':
          const valid = abnormalList().filter((a) => a.reason_type && a.description.trim());
          if (valid.length === 0) {
            showToast('请至少填写一条异常原因', 'warning');
            setSubmitting(false);
            return;
          }
          url = `/api/pickup-records/${rec.id}/abnormal-trace`;
          payload = {
            version,
            opinion: opinion().trim() || '已记录异常',
            abnormal_reasons: valid,
            head_teacher_record: headTeacherRecord().trim(),
            health_teacher_record: healthTeacherRecord().trim(),
          };
          break;
        case 'sync':
          if (rec.status === 'abnormal_leave_trace' && unresolvedAbnormalCount() > 0) {
            showToast(`存在${unresolvedAbnormalCount()}条未解决异常，请先逐条处理解决后再同步`, 'warning');
            setSubmitting(false);
            return;
          }
          url = '/api/pickup-records/sync';
          payload = {
            record_ids: [rec.id],
            version_map: { [rec.id]: rec.version },
            opinion: opinion().trim() || '同步到监管系统',
          };
          break;
        case 'archive':
          url = '/api/pickup-records/archive';
          payload = {
            record_ids: [rec.id],
            version_map: { [rec.id]: rec.version },
            opinion: opinion().trim() || '月底归档',
          };
          break;
        case 'create-new':
          navigate('/records');
          return;
      }

      const isBatchEndpoint = ['review-pass', 'review-return', 'sync', 'archive'].includes(key);

      if (isBatchEndpoint) {
        const resp = await post<{ batch_no?: string; total?: number; success?: number; fail?: number; results?: Array<{ record_no: string; success: boolean; reason?: string | null }> }>(url, payload);
        const batchResults = resp?.data?.results || resp?.data || [];
        const items = Array.isArray(batchResults) ? batchResults : [];
        const failed = items.filter((r: { success: boolean }) => !r.success);
        if (failed.length > 0) {
          const reasons = failed.map((r: { record_no?: string; reason?: string | null }) => r.reason || '未知原因').join('\n');
          showToast(`${actionLabel(key)}失败：${reasons}`, 'error');
          await loadDetail();
        } else {
          showToast(`${actionLabel(key)}成功`, 'success');
          closeModal();
          if (['confirm-departure', 'review-pass', 'sync'].includes(key)) {
            const nxt = nextRecord();
            if (nxt) {
              navigate(`/records/${nxt.id}`);
              loadPendingList();
            } else {
              navigate('/records');
            }
          } else {
            await loadDetail();
          }
        }
      } else {
        await post(url, payload);
        showToast(`${actionLabel(key)}成功`, 'success');
        closeModal();

        if (['confirm-departure', 'review-pass', 'sync'].includes(key)) {
          const nxt = nextRecord();
          if (nxt) {
            navigate(`/records/${nxt.id}`);
            loadPendingList();
          } else {
            navigate('/records');
          }
        } else {
          await loadDetail();
        }
      }
    } catch (err: unknown) {
      const e = err as { code?: string; message?: string };
      showToast(`${actionLabel(key)}失败[${e.code}]：${e.message}`, 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function executeCorrect() {
    const rec = record();
    if (!rec) return;
    setSubmitting(true);
    try {
      await post(`/api/pickup-records/${rec.id}/correct`, {
        version: rec.version,
        opinion: opinion().trim() || '信息补正',
        actual_pickup_person: correctPerson().trim(),
        actual_pickup_phone: correctPhone().trim(),
        actual_pickup_relationship: correctRelationship().trim(),
        authorization_evidence: correctEvidence().trim(),
        attachments: [],
      });
      showToast('补正成功', 'success');
      closeModal();
      await loadDetail();
    } catch (err: unknown) {
      const e = err as { code?: string; message?: string };
      showToast(`补正失败[${e.code}]：${e.message}`, 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function submitRemark() {
    const rec = record();
    if (!rec) return;
    const text = remarkText().trim();
    if (!text) {
      showToast('请输入备注内容', 'warning');
      return;
    }
    setSubmittingRemark(true);
    try {
      await post(`/api/pickup-records/${rec.id}/audit-remark`, { remark: text });
      showToast('备注添加成功', 'success');
      setRemarkText('');
      await loadDetail();
    } catch (err: unknown) {
      const e = err as { code?: string; message?: string };
      showToast(`添加备注失败[${e.code}]：${e.message}`, 'error');
    } finally {
      setSubmittingRemark(false);
    }
  }

  function openResolveModal(id: string) {
    setResolveAbnormalId(id);
    setResolveNote('');
  }
  function closeResolveModal() {
    setResolveAbnormalId('');
    setResolveNote('');
  }
  async function executeResolve() {
    const id = resolveAbnormalId();
    if (!id) return;
    if (!resolveNote().trim()) {
      showToast('请填写解决说明', 'warning');
      return;
    }
    setSubmittingResolve(true);
    try {
      await post(`/api/abnormal-reasons/${id}/resolve`, { resolution_note: resolveNote().trim() });
      showToast('异常已解决', 'success');
      closeResolveModal();
      await loadDetail();
    } catch (err: unknown) {
      const e = err as { code?: string; message?: string };
      showToast(`解决失败[${e.code}]：${e.message}`, 'error');
    } finally {
      setSubmittingResolve(false);
    }
  }

  function formatFileSize(bytes?: number): string {
    if (!bytes) return '未知大小';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  }

  function dueTagClass(s: DueStatus): string {
    return s === 'normal' ? 'tag-due-normal' : s === 'approaching' ? 'tag-due-approaching' : 'tag-due-overdue';
  }

  const sortedLogs = createMemo(() => {
    const list = logs().slice();
    list.sort((a, b) => (a.processingTime || '').localeCompare(b.processingTime || ''));
    return list;
  });

  return (
    <div class="page-container detail-page">
      <header class="app-header">
        <div class="app-header-left">
          <div class="app-logo">🏫</div>
          <div>
            <div class="app-title">幼儿园-月底集中处理接送记录系统</div>
            <div class="app-subtitle">记录详情办理</div>
          </div>
        </div>
        <div class="app-header-right">
          <div class="role-switcher">
            <label>角色切换：</label>
            <select
              value={user()?.username || ''}
              onChange={(e) => handleSwitchUser(e.currentTarget.value)}
            >
              <For each={ALL_SWITCHABLE_USERS}>
                {(u) => (
                  <option value={u.username}>
                    {u.label}
                  </option>
                )}
              </For>
            </select>
          </div>
          <div class="user-chip">
            <span class="user-chip-name">{user()?.realName || user()?.username}</span>
            <span class="user-chip-role">{user()?.roleName || ROLE_LABEL[(user()?.role as UserRole) || 'registrar']}</span>
          </div>
          <button class="btn btn-sm btn-logout" onClick={handleLogout}>退出登录</button>
        </div>
      </header>

      <div class="breadcrumb detail-breadcrumb">
        <A href="/records">📋 接送记录列表</A>
        <span class="breadcrumb-separator">/</span>
        <span class="breadcrumb-current">记录详情</span>

        <div class="breadcrumb-actions">
          <button class="btn btn-sm" onClick={() => navigate('/records')}>
            ← 返回列表
          </button>
          <button
            class="btn btn-sm"
            disabled={!prevRecord()}
            onClick={() => prevRecord() && navigate(`/records/${prevRecord()!.id}`)}
          >
            ‹ 上一条
          </button>
          <button
            class="btn btn-sm"
            disabled={!nextRecord()}
            onClick={() => nextRecord() && navigate(`/records/${nextRecord()!.id}`)}
          >
            下一条 ›
          </button>
          <Show when={pendingIndex() >= 0}>
            <span class="detail-nav-hint">
              待办进度：{pendingIndex() + 1} / {pendingList().length}
            </span>
          </Show>
        </div>
      </div>

      <Show when={!loading() && record()}>
        {(rec) => (
          <>
            <div class="card detail-top-card">
              <div class="detail-top-row">
                <div class="detail-top-left">
                  <div class="detail-record-no">{rec().recordNo}</div>
                  <div class="detail-tags">
                    <span class={`tag ${rec().pickupType === '入园' ? 'tag-pickup-enter' : 'tag-pickup-leave'}`}>
                      {rec().pickupType}
                    </span>
                    <span class={`tag ${STATUS_TAG_CLASS[rec().status] || 'tag-pending_review'}`}>
                      {STATUS_LABEL[rec().status] || rec().statusName}
                    </span>
                    <span class="tag tag-version">v{rec().version}</span>
                    <span class={`tag ${dueTagClass(rec().deadlineStatus || 'normal')}`}>
                      到期：{DUE_STATUS_LABEL[rec().deadlineStatus || 'normal']}
                    </span>
                  </div>
                </div>
                <div class="detail-top-right">
                  <div class="detail-meta">
                    <div>登记人：<b>{rec().createdByName || rec().createdBy || '—'}</b></div>
                    <div>创建时间：{rec().createdAt?.replace('T', ' ').slice(0, 16) || '—'}</div>
                    <div>当前处理人：<b>{rec().currentHandlerName || '—'}</b></div>
                  </div>
                </div>
              </div>
            </div>

            <div class="card detail-section-card">
              <div class="detail-section-title">📋 基本信息</div>
              <div class="info-grid">
                <div class="info-item">
                  <span class="info-label">儿童姓名</span>
                  <span class="info-value font-semibold">{rec().childName || '—'}</span>
                </div>
                <div class="info-item">
                  <span class="info-label">所在班级</span>
                  <span class="info-value">{rec().childClass || '—'}</span>
                </div>
                <div class="info-item">
                  <span class="info-label">接送日期</span>
                  <span class="info-value">{rec().pickupDate || '—'}</span>
                </div>
                <div class="info-item">
                  <span class="info-label">接送时间</span>
                  <span class="info-value">{rec().pickupTime || '—'}</span>
                </div>
                <div class="info-item">
                  <span class="info-label">幼儿园</span>
                  <span class="info-value">{rec().kindergartenName || '—'}</span>
                </div>
                <div class="info-item">
                  <span class="info-label">单据版本</span>
                  <span class="info-value">v{rec().version}</span>
                </div>
              </div>

              <Show when={rec().headTeacherRecord || rec().healthTeacherRecord}>
                <div style={{ 'margin-top': '16px', padding: '14px 16px', background: '#fafcff', border: '1px dashed #d9ecff', 'border-radius': '6px' }}>
                  <div style={{ 'font-size': '13px', color: '#409eff', 'font-weight': '600', 'margin-bottom': '8px' }}>
                    🔒 班主任 / 保健老师记录（园长复核前可见）
                  </div>
                  <Show when={rec().headTeacherRecord}>
                    <div style={{ 'margin-bottom': '8px', 'font-size': '13px' }}>
                      <span style={{ color: '#909399' }}>班主任记录：</span>
                      <span style={{ color: '#303133' }}>{rec().headTeacherRecord}</span>
                    </div>
                  </Show>
                  <Show when={rec().healthTeacherRecord}>
                    <div style={{ 'font-size': '13px' }}>
                      <span style={{ color: '#909399' }}>保健老师记录：</span>
                      <span style={{ color: '#303133' }}>{rec().healthTeacherRecord}</span>
                    </div>
                  </Show>
                </div>
              </Show>
            </div>

            <div class="card detail-section-card">
              <div class="detail-section-title">🪪 接送授权信息</div>
              <div class="authorization-compare">
                <div class="auth-col">
                  <div class="auth-col-title">✅ 授权人列表</div>
                  <div class="auth-col-body">
                    <div class="auth-row">
                      <span class="auth-label">姓名：</span>
                      <span class="auth-value">{rec().authorizedPersonName || '（未配置，默认家长）'}</span>
                    </div>
                    <div class="auth-row">
                      <span class="auth-label">说明：</span>
                      <span class="auth-value">系统登记的授权接送人</span>
                    </div>
                  </div>
                </div>
                <div class="auth-arrow">→</div>
                <div class="auth-col auth-col-actual">
                  <div class="auth-col-title">👤 实际接送人</div>
                  <div class="auth-col-body">
                    <div class="auth-row">
                      <span class="auth-label">姓名：</span>
                      <span class="auth-value font-semibold">{rec().actualPickupPerson || '—'}</span>
                    </div>
                    <div class="auth-row">
                      <span class="auth-label">关系：</span>
                      <span class="auth-value">{rec().actualPickupRelationship || '—'}</span>
                    </div>
                    <div class="auth-row">
                      <span class="auth-label">电话：</span>
                      <span class="auth-value">{rec().actualPickupPhone || '—'}</span>
                    </div>
                  </div>
                </div>
              </div>
              <div style={{ 'margin-top': '14px' }}>
                <div class="auth-row">
                  <span class="auth-label">授权凭证说明：</span>
                  <span class="auth-value">{rec().authorizationEvidence || '（无）'}</span>
                </div>
              </div>
            </div>

            <Show when={isDeparture()}>
              <div class="card detail-section-card">
                <div class="detail-section-title">
                  ✅ 离园确认
                  <span style={{ 'margin-left': '10px', 'font-size': '12px', 'font-weight': '400' }}>
                    {hasDepartureConfirmed() ? (
                      <span class="tag tag-due-normal">已确认</span>
                    ) : (
                      <span class="tag tag-pending_review">未确认</span>
                    )}
                  </span>
                </div>
                <div class="info-grid">
                  <div class="info-item">
                    <span class="info-label">确认状态</span>
                    <span class="info-value">
                      {hasDepartureConfirmed() ? '已完成确认' : '等待审核主管确认'}
                    </span>
                  </div>
                  <div class="info-item">
                    <span class="info-label">确认时间</span>
                    <span class="info-value">{rec().confirmTime || '—'}</span>
                  </div>
                </div>
                <Show when={!hasDepartureConfirmed() && user()?.role === 'auditor_supervisor' && STATUS_CATEGORY[rec().status] === 'pending'}>
                  <div style={{ 'margin-top': '14px' }}>
                    <button class="btn btn-info" onClick={() => openModal('confirm-departure')}>
                      🔐 立即进行离园确认
                    </button>
                  </div>
                </Show>
              </div>
            </Show>

            <Show when={abnormalReasons().length > 0}>
              <div class="card detail-section-card">
                <div class="detail-section-title">
                  ⚠️ 异常留痕
                  <span class="tag tag-abnormal_leave_trace" style={{ 'margin-left': '10px' }}>
                    {abnormalReasons().length} 项异常 · 未解决 {unresolvedAbnormalCount()}
                  </span>
                </div>
                <div class="exception-list">
                  <For each={abnormalReasons()}>
                    {(ar, idx) => (
                      <div class="exception-item">
                        <div class="exception-head">
                          <span class="exception-tag">
                            异常 {idx() + 1} · {ar.reasonTypeName || ar.reasonType}
                            <Show when={ar.resolved}>
                              <span class="tag tag-review_passed" style={{ 'margin-left': '8px', 'font-size': '11px', padding: '1px 6px' }}>✓ 已解决</span>
                            </Show>
                            <Show when={!ar.resolved}>
                              <span class="tag tag-returned_for_correction" style={{ 'margin-left': '8px', 'font-size': '11px', padding: '1px 6px' }}>待处理</span>
                            </Show>
                          </span>
                          <span style={{ display: 'flex', 'align-items': 'center', gap: '8px' }}>
                            <span class="exception-reporter">
                              登记人：{ar.reportedByName || ar.reportedBy || '—'}
                              <Show when={ar.reportedTime}>
                                {' · ' + ar.reportedTime!.slice(0, 16).replace('T', ' ')}
                              </Show>
                            </span>
                            <Show when={!ar.resolved && user()?.role === 'kindergarten_principal'}>
                              <button class="btn btn-sm btn-success" onClick={() => openResolveModal(ar.id)}>
                                处理解决
                              </button>
                            </Show>
                          </span>
                        </div>
                        <div class="exception-desc">{ar.description}</div>
                        <Show when={ar.resolved}>
                          <div style={{ 'margin-top': '8px', padding: '8px 12px', background: '#f0f9eb', 'border-left': '3px solid #67c23a', 'border-radius': '4px', 'font-size': '12px', color: '#303133' }}>
                            <span style={{ color: '#67c23a', 'font-weight': '600' }}>解决说明 · </span>
                            <Show when={ar.resolvedByName}>
                              <span>由 {ar.resolvedByName} 处理</span>
                              <Show when={ar.resolvedTime}>
                                <span> · {(ar.resolvedTime || '').slice(0, 16).replace('T', ' ')}</span>
                              </Show>
                              <span>：</span>
                            </Show>
                            <span>{ar.resolutionNote || '—'}</span>
                          </div>
                        </Show>
                      </div>
                    )}
                  </For>
                </div>

                <Show when={rec().headTeacherRecord}>
                  <div style={{ 'margin-top': '12px', padding: '10px 14px', background: '#fafcff', 'border-left': '3px solid #409eff', 'border-radius': '4px' }}>
                    <span style={{ color: '#409eff', 'font-weight': '600', 'font-size': '13px' }}>班主任记录：</span>
                    <span style={{ color: '#303133', 'font-size': '13px', 'margin-left': '8px' }}>{rec().headTeacherRecord}</span>
                  </div>
                </Show>
                <Show when={rec().healthTeacherRecord}>
                  <div style={{ 'margin-top': '8px', padding: '10px 14px', background: '#f0f9eb', 'border-left': '3px solid #67c23a', 'border-radius': '4px' }}>
                    <span style={{ color: '#67c23a', 'font-weight': '600', 'font-size': '13px' }}>保健老师记录：</span>
                    <span style={{ color: '#303133', 'font-size': '13px', 'margin-left': '8px' }}>{rec().healthTeacherRecord}</span>
                  </div>
                </Show>
              </div>
            </Show>

            <div class="card detail-section-card action-card">
              <div class="detail-section-title">
                ⚙️ 办理区
                <span style={{ 'margin-left': '10px', 'font-size': '12px', 'font-weight': '400', color: '#909399' }}>
                  当前角色：{ROLE_LABEL[(user()?.role as UserRole) || 'registrar']}
                  ， 当前状态：{STATUS_LABEL[rec().status]}
                </span>
              </div>

              <Show
                when={availableActions().length > 0}
                fallback={
                  <div style={{ padding: '16px 0', 'text-align': 'center', color: '#909399', 'font-size': '13px' }}>
                    当前角色在此状态下无可用操作
                  </div>
                }
              >
                <div class="action-buttons">
                  <For each={availableActions()}>
                    {(act) => (
                      <button
                        class={`btn btn-lg ${
                          act.variant === 'primary' ? 'btn-primary' :
                          act.variant === 'success' ? 'btn-success' :
                          act.variant === 'warning' ? 'btn-warning' :
                          act.variant === 'danger' ? 'btn-danger' :
                          act.variant === 'info' ? 'btn-info' : ''
                        }`}
                        disabled={act.disabled || submitting()}
                        onClick={() => !act.disabled && openModal(act.key)}
                        title={act.hint}
                      >
                        {act.label}
                        <Show when={act.hint}>
                          <span style={{ 'font-size': '11px', 'opacity': 0.9, 'margin-left': '4px' }}>⚠️</span>
                        </Show>
                      </button>
                    )}
                  </For>
                </div>
                <div style={{ 'margin-top': '12px', 'font-size': '12px', color: '#909399' }}>
                  💡 提示：审核通过、同步、离园确认操作后，将自动跳转到下一条待办记录
                </div>
              </Show>
            </div>

            <div class="card detail-section-card">
              <div class="detail-section-title">
                🕐 处理记录时间线
                <span style={{ 'margin-left': '10px', 'font-size': '12px', 'font-weight': '400', color: '#909399' }}>
                  共 {sortedLogs().length} 条记录
                </span>
              </div>
              <div class="timeline">
                <Show when={sortedLogs().length === 0}>
                  <div style={{ padding: '20px', 'text-align': 'center', color: '#c0c4cc', 'font-size': '13px' }}>
                    暂无处理记录
                  </div>
                </Show>
                <For each={sortedLogs()}>
                  {(log) => (
                    <div class="timeline-item">
                      <div class="timeline-time">{log.processingTime?.replace('T', ' ').slice(0, 16) || '—'}</div>
                      <div class="timeline-title">
                        {log.actionName || log.action}
                        <span class="timeline-meta">
                          — {log.handlerName || '—'}
                          （{log.handlerRoleName || log.handlerRole || '—'}）
                        </span>
                        <Show when={log.versionBefore !== undefined && log.versionAfter !== undefined}>
                          <span class="timeline-version">
                            v{log.versionBefore} → v{log.versionAfter}
                          </span>
                        </Show>
                      </div>
                      <div class="timeline-status">
                        <Show when={log.fromStatusName}>
                          <span class="tag tag-from-status">{log.fromStatusName}</span>
                          <span style={{ color: '#c0c4cc' }}>→</span>
                        </Show>
                        <Show when={log.toStatusName}>
                          <span class="tag tag-to-status">{log.toStatusName}</span>
                        </Show>
                      </div>
                      <Show when={log.opinion}>
                        <div class="timeline-remark">{log.opinion}</div>
                      </Show>
                    </div>
                  )}
                </For>
              </div>
            </div>

            <div class="card detail-section-card">
              <div class="detail-section-title">📌 审计备注（{auditRemarks().length}）</div>
              <div class="remark-list">
                <Show when={auditRemarks().length === 0}>
                  <div style={{ padding: '12px 0', color: '#c0c4cc', 'font-size': '13px' }}>
                    暂无审计备注
                  </div>
                </Show>
                <For each={auditRemarks()}>
                  {(r) => (
                    <div class="remark-item">
                      <div class="remark-head">
                        <span class="remark-user">{r.createdByName || r.createdBy || '匿名'}</span>
                        <span class="remark-time">{r.createdAt?.replace('T', ' ').slice(0, 16) || '—'}</span>
                      </div>
                      <div class="remark-body">{r.remark}</div>
                    </div>
                  )}
                </For>
              </div>
              <div style={{ 'margin-top': '16px' }}>
                <div class="form-item">
                  <label class="form-label">添加审计备注：</label>
                  <textarea
                    class="form-textarea"
                    placeholder="请输入备注内容，便于后续追溯..."
                    value={remarkText()}
                    onInput={(e) => setRemarkText(e.currentTarget.value)}
                  />
                </div>
                <div style={{ 'margin-top': '10px', 'text-align': 'right' }}>
                  <button
                    class="btn btn-primary btn-sm"
                    onClick={submitRemark}
                    disabled={submittingRemark() || !remarkText().trim()}
                  >
                    {submittingRemark() ? '提交中...' : '📝 提交备注'}
                  </button>
                </div>
              </div>
            </div>

            <div class="card detail-section-card">
              <div class="detail-section-title">📎 附件材料（{attachments().length}）</div>
              <Show when={attachments().length === 0}>
                <div style={{ padding: '12px 0', color: '#c0c4cc', 'font-size': '13px' }}>
                  暂无附件
                </div>
              </Show>
              <div class="attachment-list">
                <For each={attachments()}>
                  {(att) => (
                    <div
                      class="attachment-item"
                      onClick={() => {
                        const url = att.fileUrl;
                        if (url && url.startsWith('http')) window.open(url, '_blank');
                        else showToast(`附件：${att.fileName}`, 'info');
                      }}
                    >
                      <span class="attachment-icon">
                        {(att.fileType || att.fileName?.split('.').pop() || 'FILE').toUpperCase().slice(0, 4)}
                      </span>
                      <span class="attachment-name">{att.fileName || att.id}</span>
                      <span class="attachment-size">{formatFileSize(att.fileSize)}</span>
                      <Show when={att.category}>
                        <span class="tag tag-from-status">{att.category}</span>
                      </Show>
                    </div>
                  )}
                </For>
              </div>
            </div>
          </>
        )}
      </Show>

      <Show when={loading()}>
        <div class="card" style={{ padding: '60px 20px', 'text-align': 'center', color: '#909399' }}>
          加载中...
        </div>
      </Show>

      <Show when={currentModal()}>
        <div class="modal-mask" onClick={closeModal}>
          <div class="modal modal-wide" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <span class="modal-title">{actionLabel(currentModal()!)}</span>
              <button class="modal-close" onClick={closeModal}>×</button>
            </div>
            <div class="modal-body">

              <Show when={currentModal() === 'submit-correct'}>
                <div class="form-item">
                  <label class="form-label">凭证材料（可选）：</label>
                  <textarea class="form-textarea" placeholder="补正凭证说明..." value={evidence()} onInput={(e) => setEvidence(e.currentTarget.value)} />
                </div>
                <div class="form-item mt-3">
                  <label class="form-label">处理意见（可选）：</label>
                  <textarea class="form-textarea" placeholder="请输入意见..." value={opinion()} onInput={(e) => setOpinion(e.currentTarget.value)} />
                </div>
                <div style={{ 'margin-top': '14px' }}>
                  <button class="btn btn-primary btn-sm" onClick={() => openModal('create-new' as ActionKey)}>
                    ✏️ 需要修改接送人信息？打开完整补正表单
                  </button>
                </div>
              </Show>

              <Show when={currentModal() === 'create-new'}>
                <div style={{ padding: '10px 0', color: '#606266', 'font-size': '13px' }}>
                  修改登记信息（补正），所有字段将覆盖原记录，版本自动升级。
                </div>
                <div class="form-row">
                  <div class="form-item">
                    <label class="form-label">实际接送人姓名：</label>
                    <input class="form-input" value={correctPerson()} onInput={(e) => setCorrectPerson(e.currentTarget.value)} />
                  </div>
                  <div class="form-item">
                    <label class="form-label">与幼儿关系：</label>
                    <input class="form-input" value={correctRelationship()} onInput={(e) => setCorrectRelationship(e.currentTarget.value)} />
                  </div>
                </div>
                <div class="form-item mt-3">
                  <label class="form-label">联系电话：</label>
                  <input class="form-input" value={correctPhone()} onInput={(e) => setCorrectPhone(e.currentTarget.value)} />
                </div>
                <div class="form-item mt-3">
                  <label class="form-label">授权凭证说明：</label>
                  <textarea class="form-textarea" value={correctEvidence()} onInput={(e) => setCorrectEvidence(e.currentTarget.value)} />
                </div>
                <div class="form-item mt-3">
                  <label class="form-label">处理意见（可选）：</label>
                  <textarea class="form-textarea" value={opinion()} onInput={(e) => setOpinion(e.currentTarget.value)} />
                </div>
              </Show>

              <Show when={currentModal() === 'confirm-departure'}>
                <div class="form-item">
                  <label class="form-label form-label-required">确认时间：</label>
                  <input
                    type="datetime-local"
                    class="form-input"
                    value={confirmTime().replace(' ', 'T')}
                    onInput={(e) => setConfirmTime(e.currentTarget.value.replace('T', ' '))}
                  />
                </div>
                <div class="form-item mt-3">
                  <label class="form-label">凭证说明（可选）：</label>
                  <textarea class="form-textarea" placeholder="现场确认凭证..." value={evidence()} onInput={(e) => setEvidence(e.currentTarget.value)} />
                </div>
                <div class="form-item mt-3">
                  <label class="form-label">处理意见（可选）：</label>
                  <textarea class="form-textarea" value={opinion()} onInput={(e) => setOpinion(e.currentTarget.value)} />
                </div>
              </Show>

              <Show when={currentModal() === 'review-pass'}>
                <div class="form-item">
                  <label class="form-label">处理意见（可选）：</label>
                  <textarea class="form-textarea" placeholder="审核通过意见..." value={opinion()} onInput={(e) => setOpinion(e.currentTarget.value)} />
                </div>
                <Show when={isDeparture() && !hasDepartureConfirmed()}>
                  <div style={{ 'margin-top': '12px', padding: '12px', background: '#fef0f0', color: '#f56c6c', 'border-radius': '6px', 'font-size': '13px' }}>
                    ⚠️ 当前为离园类型且尚未完成离园确认，请先执行「离园确认」操作，否则无法审核通过。
                  </div>
                </Show>
              </Show>

              <Show when={currentModal() === 'review-return'}>
                <div class="form-item">
                  <label class="form-label form-label-required">退回原因：</label>
                  <textarea class="form-textarea" placeholder="请详细说明需要补正的内容（必填）..." value={returnReason()} onInput={(e) => setReturnReason(e.currentTarget.value)} />
                </div>
                <div class="form-item mt-3">
                  <label class="form-label">处理意见（可选）：</label>
                  <textarea class="form-textarea" value={opinion()} onInput={(e) => setOpinion(e.currentTarget.value)} />
                </div>
              </Show>

              <Show when={currentModal() === 'abnormal-trace'}>
                <div style={{ padding: '8px 0', color: '#f56c6c', 'font-size': '13px', 'font-weight': '500' }}>
                  ⚠️ 异常留痕将永久记录，请谨慎填写。至少填写一条异常原因。
                </div>
                <div style={{ 'margin-top': '10px' }}>
                  <div style={{ display: 'flex', 'justify-content': 'space-between', 'align-items': 'center', 'margin-bottom': '8px' }}>
                    <span style={{ 'font-size': '13px', 'font-weight': '600' }}>异常原因列表：</span>
                    <button class="btn btn-sm" onClick={addAbnormalItem}>+ 添加一项</button>
                  </div>
                  <For each={abnormalList()}>
                    {(item, idx) => (
                      <div class="abnormal-form-row" style={{ display: 'flex', gap: '8px', 'margin-bottom': '8px', 'align-items': 'flex-start' }}>
                        <select
                          class="form-select"
                          style={{ width: '160px', 'flex-shrink': 0 }}
                          value={item.reason_type}
                          onChange={(e) => updateAbnormalItem(idx(), 'reason_type', e.currentTarget.value)}
                        >
                          <option value="">请选择类型</option>
                          <For each={ABNORMAL_TYPE_OPTIONS}>
                            {(opt) => <option value={opt.value}>{opt.label}</option>}
                          </For>
                        </select>
                        <input
                          class="form-input"
                          placeholder="异常描述..."
                          value={item.description}
                          onInput={(e) => updateAbnormalItem(idx(), 'description', e.currentTarget.value)}
                        />
                        <button
                          class="btn btn-sm btn-danger"
                          onClick={() => removeAbnormalItem(idx())}
                          disabled={abnormalList().length <= 1}
                        >
                          删除
                        </button>
                      </div>
                    )}
                  </For>
                </div>
                <div class="form-item mt-3">
                  <label class="form-label">班主任记录（可选）：</label>
                  <textarea class="form-textarea" placeholder="班主任相关情况说明..." value={headTeacherRecord()} onInput={(e) => setHeadTeacherRecord(e.currentTarget.value)} />
                </div>
                <div class="form-item mt-3">
                  <label class="form-label">保健老师记录（可选）：</label>
                  <textarea class="form-textarea" placeholder="保健老师相关情况说明..." value={healthTeacherRecord()} onInput={(e) => setHealthTeacherRecord(e.currentTarget.value)} />
                </div>
                <div class="form-item mt-3">
                  <label class="form-label">处理意见（可选）：</label>
                  <textarea class="form-textarea" value={opinion()} onInput={(e) => setOpinion(e.currentTarget.value)} />
                </div>
              </Show>

              <Show when={currentModal() === 'sync' || currentModal() === 'archive'}>
                <div class="form-item">
                  <label class="form-label">处理意见（可选）：</label>
                  <textarea
                    class="form-textarea"
                    placeholder={currentModal() === 'sync' ? '同步意见说明...' : '归档说明...'}
                    value={opinion()}
                    onInput={(e) => setOpinion(e.currentTarget.value)}
                  />
                </div>
              </Show>

            </div>
            <div class="modal-footer">
              <button class="btn" onClick={closeModal} disabled={submitting()}>取消</button>
              <button
                class="btn btn-primary"
                onClick={() => currentModal() === 'create-new' ? executeCorrect() : executeAction()}
                disabled={
                  submitting() ||
                  (currentModal() === 'review-return' && !returnReason().trim())
                }
              >
                {submitting() ? '处理中...' : `确认${actionLabel(currentModal()!)}`}
              </button>
            </div>
          </div>
        </div>
      </Show>

      <Show when={!!resolveAbnormalId()}>
        <div class="modal-mask" onClick={closeResolveModal}>
          <div class="modal modal-md" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <span class="modal-title">🛠️ 处理解决异常</span>
              <span class="modal-close" onClick={closeResolveModal}>×</span>
            </div>
            <div class="modal-body">
              <div class="form-item">
                <label class="form-label">解决说明（必填）：</label>
                <textarea
                  class="form-textarea"
                  placeholder="请详细描述该异常的处理措施和结果..."
                  value={resolveNote()}
                  onInput={(e) => setResolveNote(e.currentTarget.value)}
                />
              </div>
              <div style={{ padding: '8px 12px', background: '#fffbeb', 'border-left': '3px solid #f59e0b', 'border-radius': '4px', 'font-size': '12px', color: '#78350f', 'margin-top': '4px' }}>
                ⚠️ 解决后将写入审计备注，只有全部异常处理完毕后，才能进行同步操作。
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn" onClick={closeResolveModal} disabled={submittingResolve()}>取消</button>
              <button
                class="btn btn-success"
                onClick={executeResolve}
                disabled={submittingResolve() || !resolveNote().trim()}
              >
                {submittingResolve() ? '处理中...' : '确认解决'}
              </button>
            </div>
          </div>
        </div>
      </Show>
    </div>
  );
}
