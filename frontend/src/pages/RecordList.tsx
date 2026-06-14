import { createSignal, createMemo, createEffect, onMount, For, Show } from 'solid-js';
import { useNavigate } from '@solidjs/router';
import {
  currentUser,
  setCurrentUser,
  logout,
  selectedRecords,
  setSelectedRecords,
  toggleRecordSelection,
  clearSelection,
  selectAll,
  demoAccounts,
  normalizeUser,
} from '../lib/store';
import { get, post } from '../lib/api';
import BatchResultModal from '../components/BatchResultModal';
import type {
  PickupRecord,
  RecordStatus,
  StatsSummary,
  FilterParams,
  BatchProcessResponse,
  PickupType,
  DueStatus,
  ListResponse,
  UserRole,
  UserInfo,
} from '../types';
import {
  STATUS_LABEL,
  STATUS_CATEGORY,
  CATEGORY_LABEL,
  DUE_STATUS_LABEL,
  DUE_STATUS_COLOR,
  ROLE_LABEL,
} from '../types';

type StatusCategory = 'pending' | 'reviewed' | 'synced';
type BatchAction = 'review-pass' | 'review-return' | 'sync' | 'archive' | 'overdue-push' | 'submit';

const CLASS_OPTIONS = ['小一班', '小二班', '小三班', '中一班', '中二班', '大一班', '大二班'];
const PICKUP_TYPE_OPTIONS: { value: PickupType | 'all'; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: '入园', label: '入园' },
  { value: '离园', label: '离园' },
];
const DUE_STATUS_OPTIONS: { value: DueStatus | 'all'; label: string; color: string }[] = [
  { value: 'all', label: '全部', color: '' },
  { value: 'normal', label: '正常', color: DUE_STATUS_COLOR.normal },
  { value: 'approaching', label: '临期', color: DUE_STATUS_COLOR.approaching },
  { value: 'overdue', label: '逾期', color: DUE_STATUS_COLOR.overdue },
];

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

function resolveField<T>(rec: any, camel: string, snake: string, fallback?: T): T {
  const v = (rec as any)[camel] ?? (rec as any)[snake];
  return (v === undefined || v === null ? (fallback as any) : v) as T;
}

function normalizeRecord(r: any): PickupRecord {
  return {
    ...r,
    id: r.id,
    recordNo: resolveField<string>(r, 'recordNo', 'record_no', ''),
    childId: resolveField<string>(r, 'childId', 'child_id', ''),
    childName: resolveField<string>(r, 'childName', 'child_name', ''),
    childClass: resolveField<string>(r, 'childClass', 'child_class', ''),
    kindergartenId: resolveField<string>(r, 'kindergartenId', 'kindergarten_id', ''),
    kindergartenName: resolveField<string>(r, 'kindergartenName', 'kindergarten_name', ''),
    pickupDate: resolveField<string>(r, 'pickupDate', 'pickup_date', ''),
    pickupType: (resolveField<string>(r, 'pickupType', 'pickup_type', '入园') as PickupType),
    authorizedPersonName: resolveField<string>(r, 'authorizedPersonName', 'authorized_person_name', ''),
    actualPickupPerson: resolveField<string>(r, 'actualPickupPerson', 'actual_pickup_person', ''),
    actualPickupPhone: resolveField<string>(r, 'actualPickupPhone', 'actual_pickup_phone', ''),
    actualPickupRelationship: resolveField<string>(r, 'actualPickupRelationship', 'actual_pickup_relationship', ''),
    authorizationEvidence: resolveField<string>(r, 'authorizationEvidence', 'authorization_evidence', ''),
    pickupTime: resolveField<string>(r, 'pickupTime', 'pickup_time', ''),
    confirmTime: resolveField<string>(r, 'confirmTime', 'confirm_time', ''),
    status: r.status as RecordStatus,
    statusName: resolveField<string>(r, 'statusName', 'status_name', ''),
    currentHandlerName: resolveField<string>(r, 'currentHandlerName', 'current_handler_name', ''),
    deadline: resolveField<string>(r, 'deadline', 'deadline', ''),
    deadlineStatus: (resolveField<string>(r, 'deadlineStatus', 'deadline_status', 'normal') as DueStatus) || 'normal',
    headTeacherRecord: resolveField<string>(r, 'headTeacherRecord', 'head_teacher_record', ''),
    healthTeacherRecord: resolveField<string>(r, 'healthTeacherRecord', 'health_teacher_record', ''),
    version: resolveField<number>(r, 'version', 'version', 1),
    createdBy: resolveField<string>(r, 'createdBy', 'created_by', ''),
    createdByName: resolveField<string>(r, 'createdByName', 'created_by_name', ''),
    createdAt: resolveField<string>(r, 'createdAt', 'created_at', ''),
    updatedAt: resolveField<string>(r, 'updatedAt', 'updated_at', ''),
  };
}

export default function RecordList() {
  const navigate = useNavigate();
  const user = createMemo(() => currentUser());
  const [records, setRecords] = createSignal<PickupRecord[]>([]);
  const [totalCount, setTotalCount] = createSignal(0);
  const [loading, setLoading] = createSignal(false);
  const [statsLoading, setStatsLoading] = createSignal(false);
  const [statusCategory, setStatusCategory] = createSignal<StatusCategory>('pending');
  const [page, setPage] = createSignal(1);
  const [pageSize, setPageSize] = createSignal(10);

  const [stats, setStats] = createSignal<StatsSummary>({
    total_count: 0,
    pending_count: 0,
    passed_count: 0,
    returned_count: 0,
    abnormal_count: 0,
    synced_count: 0,
    archived_count: 0,
    overdue_count: 0,
    normal_count: 0,
    approaching_count: 0,
    overdue_warning_count: 0,
  });

  const [filters, setFilters] = createSignal<FilterParams>({
    statusCategory: 'pending',
    pickupType: 'all',
    className: '',
    pickupDateStart: '',
    pickupDateEnd: '',
    keyword: '',
    deadlineStatus: 'all',
  });

  const [showBatchModal, setShowBatchModal] = createSignal(false);
  const [batchData, setBatchData] = createSignal<BatchProcessResponse>({
    batch_no: '',
    total: 0,
    success: 0,
    fail: 0,
    results: [],
  });

  const [showReviewModal, setShowReviewModal] = createSignal(false);
  const [reviewModalData, setReviewModalData] = createSignal<{
    action: BatchAction;
    pass: boolean;
  }>({ action: 'review-pass', pass: true });
  const [opinion, setOpinion] = createSignal('');
  const [returnReason, setReturnReason] = createSignal('');

  let selectAllCheckbox: HTMLInputElement | undefined;

  function showToast(msg: string, type: 'success' | 'error' | 'warning' | 'info' = 'info') {
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 3000);
  }

  onMount(() => {
    loadStats();
    loadRecords();
  });

  createEffect(() => {
    if (user()) {
      clearSelection();
      loadStats();
      loadRecords();
    }
  });

  createEffect(() => {
    if (selectAllCheckbox) {
      selectAllCheckbox.indeterminate = !allOnPageSelected() && someOnPageSelected();
    }
  });

  async function loadStats() {
    setStatsLoading(true);
    try {
      const resp = await get<StatsSummary>('/api/pickup-records/statistics/summary');
      if (resp.data) {
        setStats(resp.data);
      }
    } catch (err: unknown) {
      const e = err as { code?: string; message?: string };
      console.warn('统计加载失败:', e);
    } finally {
      setStatsLoading(false);
    }
  }

  async function loadRecords() {
    setLoading(true);
    try {
      const params: Record<string, unknown> = {
        page: page(),
        page_size: pageSize(),
      };

      const f = filters();
      const sc = statusCategory();

      const statusList: RecordStatus[] = [];
      (Object.keys(STATUS_CATEGORY) as RecordStatus[]).forEach((s) => {
        if (STATUS_CATEGORY[s] === sc) statusList.push(s);
      });
      if (statusList.length > 0) {
        params.status = statusList.join(',');
      }

      if (f.pickupType && f.pickupType !== 'all') params.pickup_type = f.pickupType;
      if (f.deadlineStatus && f.deadlineStatus !== 'all') params.deadline_status = f.deadlineStatus;
      if (f.pickupDateStart) params.pickup_date_start = f.pickupDateStart;
      if (f.pickupDateEnd) params.pickup_date_end = f.pickupDateEnd;
      if (f.className) params.class = f.className;
      if (f.keyword) params.keyword = f.keyword;

      const resp = await get<ListResponse<any>>('/api/pickup-records', params);
      const data = resp.data;
      if (data) {
        const list = (data.list || []).map(normalizeRecord);
        setRecords(list);
        setTotalCount(data.total ?? list.length);
        if (data.pageSize) setPageSize(data.pageSize);
      }
    } catch (err: unknown) {
      const e = err as { code?: string; message?: string };
      showToast(`加载记录失败[${e.code}]：${e.message}`, 'error');
      setRecords([]);
      setTotalCount(0);
    } finally {
      setLoading(false);
    }
  }

  createEffect(() => {
    setPage(1);
  }, [statusCategory, filters]);

  createEffect(() => {
    loadRecords();
  }, [page, pageSize]);

  const pendingCount = createMemo(() =>
    stats().pending_count + stats().returned_count + stats().abnormal_count + stats().overdue_count
  );
  const reviewedCount = createMemo(() => stats().passed_count);
  const syncedCount = createMemo(() => stats().synced_count + stats().archived_count);

  const totalPages = createMemo(() => Math.max(1, Math.ceil(totalCount() / pageSize())));

  const allOnPageSelected = createMemo(() => {
    const pageIds = records().map((r) => r.id);
    if (pageIds.length === 0) return false;
    const sel = selectedRecords();
    return pageIds.every((id) => sel.has(id));
  });

  const someOnPageSelected = createMemo(() => {
    const pageIds = records().map((r) => r.id);
    const sel = selectedRecords();
    return pageIds.some((id) => sel.has(id));
  });

  function handleToggleAll() {
    const pageIds = records().map((r) => r.id);
    if (allOnPageSelected()) {
      const next = new Set<string>(selectedRecords());
      pageIds.forEach((id) => next.delete(id));
      setSelectedRecords(next);
    } else {
      const next = new Set<string>(selectedRecords());
      pageIds.forEach((id) => next.add(id));
      setSelectedRecords(next);
    }
  }

  function handleStatusTabChange(cat: StatusCategory) {
    setStatusCategory(cat);
    setFilters((prev) => ({ ...prev, statusCategory: cat }));
    clearSelection();
    setTimeout(loadRecords, 0);
  }

  function updateFilter<K extends keyof FilterParams>(key: K, value: FilterParams[K]) {
    setFilters((prev) => ({ ...prev, [key]: value }));
  }

  function resetFilters() {
    setFilters({
      statusCategory: statusCategory(),
      pickupType: 'all',
      className: '',
      pickupDateStart: '',
      pickupDateEnd: '',
      keyword: '',
      deadlineStatus: 'all',
    });
  }

  function openReviewModal(action: BatchAction, pass: boolean) {
    const sel = selectedRecords();
    if (sel.size === 0) {
      showToast('请先选择记录', 'warning');
      return;
    }
    setReviewModalData({ action, pass });
    setOpinion('');
    setReturnReason('');
    setShowReviewModal(true);
  }

  function actionLabel(action: BatchAction): string {
    switch (action) {
      case 'review-pass': return '审核通过';
      case 'review-return': return '退回补正';
      case 'sync': return '同步';
      case 'archive': return '归档';
      case 'overdue-push': return '逾期推进';
      case 'submit': return '批量提交';
      default: return action;
    }
  }

  async function executeBatchAction() {
    const u = user();
    if (!u) return;
    const ids = Array.from(selectedRecords());
    const { action, pass } = reviewModalData();
    const actionName = actionLabel(action);

    if (ids.length === 0) {
      showToast(`请先选择要${actionName}的记录`, 'warning');
      return;
    }

    const version_map: Record<string, number> = {};
    const missing: string[] = [];
    for (const id of ids) {
      const rec = records().find((r) => r.id === id);
      if (rec && typeof rec.version === 'number') {
        version_map[id] = rec.version;
      } else {
        missing.push(id);
      }
    }
    if (Object.keys(version_map).length === 0) {
      showToast(`当前列表未能获取${ids.length}条记录的版本号，请刷新页面重试`, 'warning');
      return;
    }
    if (missing.length > 0) {
      showToast(`有${missing.length}条记录未取到版本号，已自动跳过未选中或已变更的条目，请刷新页面后重试`, 'warning');
    }

    setShowReviewModal(false);

    let url = '';
    let payload: Record<string, unknown> = { record_ids: ids, version_map };

    switch (action) {
      case 'review-pass':
      case 'review-return':
        url = '/api/pickup-records/review';
        payload = {
          record_ids: ids,
          version_map,
          pass,
          opinion: opinion().trim() || (pass ? '批量审核通过' : '批量审核'),
          return_reason: !pass ? (returnReason().trim() || '材料不完整，退回补正') : undefined,
        };
        break;
      case 'sync':
        url = '/api/pickup-records/sync';
        payload = {
          record_ids: ids,
          version_map,
          opinion: opinion().trim() || '批量同步到监管系统',
        };
        break;
      case 'archive':
        url = '/api/pickup-records/archive';
        payload = {
          record_ids: ids,
          version_map,
          opinion: opinion().trim() || '月底集中归档',
        };
        break;
      case 'overdue-push':
        url = '/api/pickup-records/overdue-push';
        payload = {
          record_ids: ids,
          version_map,
          opinion: opinion().trim() || '批量逾期推进',
        };
        break;
      case 'submit':
        url = '/api/pickup-records/batch-submit';
        payload = {
          record_ids: ids,
          version_map,
          opinion: opinion().trim() || '批量提交补正',
        };
        break;
    }

    try {
      const resp = await post<BatchProcessResponse>(url, payload);
      const data = resp.data || {
        batch_no: `B${Date.now()}`,
        total: ids.length,
        success: 0,
        fail: ids.length,
        results: ids.map((id) => ({
          record_no: id,
          success: false,
          reason: '未知响应',
        })),
      };
      setBatchData(data);
      setShowBatchModal(true);

      if (data.success > 0) {
        showToast(
          `${actionLabel(action)}完成：成功${data.success}条，失败${data.fail}条`,
          data.success === data.total ? 'success' : 'warning'
        );
      } else {
        showToast(`${actionLabel(action)}全部失败，请查看详情`, 'error');
      }

      clearSelection();
      loadStats();
      loadRecords();
    } catch (err: unknown) {
      const e = err as { code?: string; message?: string };
      showToast(`${actionLabel(action)}请求失败[${e.code}]：${e.message}`, 'error');

      setBatchData({
        batch_no: `ERR-${Date.now()}`,
        total: ids.length,
        success: 0,
        fail: ids.length,
        results: ids.map((id) => {
          const rec = records().find((r) => r.id === id);
          return {
            record_no: rec?.recordNo || id,
            success: false,
            reason: `[${e.code}] ${e.message}`,
          };
        }),
      });
      setShowBatchModal(true);
    }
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
        showToast(`已切换到 ${normalized.realName}（${ROLE_LABEL[normalized.role]}）`, 'info');
      }
    } catch (err: unknown) {
      const e = err as { code?: string; message?: string };
      showToast(`切换用户失败[${e.code}]：${e.message}`, 'error');
    }
  }

  function handleLogout() {
    logout();
    navigate('/login', { replace: true });
  }

  function dueTagClass(s: DueStatus): string {
    return s === 'normal' ? 'tag-due-normal' : s === 'approaching' ? 'tag-due-approaching' : 'tag-due-overdue';
  }

  const tabs: { key: StatusCategory; label: string; count: number }[] = [
    { key: 'pending', label: CATEGORY_LABEL.pending, count: pendingCount() },
    { key: 'reviewed', label: CATEGORY_LABEL.reviewed, count: reviewedCount() },
    { key: 'synced', label: CATEGORY_LABEL.synced, count: syncedCount() },
  ];

  const canShowBatchSubmit = createMemo(() => user()?.role === 'registrar');
  const canShowBatchReview = createMemo(() => user()?.role === 'auditor_supervisor');
  const canShowBatchPrincipal = createMemo(() => user()?.role === 'kindergarten_principal');

  return (
    <div class="page-container">
      <header class="app-header">
        <div class="app-header-left">
          <div class="app-logo">🏫</div>
          <div>
            <div class="app-title">幼儿园-月底集中处理接送记录系统</div>
            <div class="app-subtitle">月底集中处理 · {statsLoading() ? '统计加载中...' : `共 ${stats().total_count} 条记录`}</div>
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
          <button class="btn btn-sm btn-logout" onClick={handleLogout}>
            退出登录
          </button>
        </div>
      </header>

      <div class="stats-cards">
        <div class="stat-card stat-card-total-card">
          <div class="stat-card-label">记录总数</div>
          <div class="stat-card-value">{stats().total_count}</div>
        </div>
        <div class="stat-card stat-card-pending-card">
          <div class="stat-card-label">待审核</div>
          <div class="stat-card-value">{pendingCount()}</div>
          <div class="stat-card-sub">
            退回{stats().returned_count} · 异常{stats().abnormal_count} · 逾期{stats().overdue_count}
          </div>
        </div>
        <div class="stat-card stat-card-reviewed-card">
          <div class="stat-card-label">审核通过</div>
          <div class="stat-card-value">{reviewedCount()}</div>
        </div>
        <div class="stat-card stat-card-synced-card">
          <div class="stat-card-label">已同步</div>
          <div class="stat-card-value">{syncedCount()}</div>
          <div class="stat-card-sub">归档{stats().archived_count}</div>
        </div>
        <div class="stat-card stat-card-due-normal">
          <div class="stat-card-label">🟢 正常</div>
          <div class="stat-card-value">{stats().normal_count}</div>
        </div>
        <div class="stat-card stat-card-due-approaching">
          <div class="stat-card-label">🟠 临期预警</div>
          <div class="stat-card-value">{stats().approaching_count}</div>
        </div>
        <div class="stat-card stat-card-due-overdue">
          <div class="stat-card-label">🔴 逾期预警</div>
          <div class="stat-card-value">{stats().overdue_warning_count || stats().overdue_count}</div>
        </div>
      </div>

      <div class="status-tabs-wrap">
        <div class="status-tabs">
          <For each={tabs}>
            {(tab) => (
              <div
                class={`status-tab ${statusCategory() === tab.key ? 'active' : ''}`}
                onClick={() => handleStatusTabChange(tab.key)}
              >
                <span>{tab.label}</span>
                <span class="status-tab-count">{tab.count}</span>
              </div>
            )}
          </For>
        </div>
      </div>

      <div class="card filter-card">
        <div class="filter-bar">
          <div class="filter-item">
            <label>接送类型：</label>
            <select
              value={filters().pickupType || 'all'}
              onChange={(e) =>
                updateFilter('pickupType', e.currentTarget.value as PickupType | 'all')
              }
            >
              <For each={PICKUP_TYPE_OPTIONS}>
                {(opt) => <option value={opt.value}>{opt.label}</option>}
              </For>
            </select>
          </div>
          <div class="filter-item">
            <label>到期状态：</label>
            <select
              value={filters().deadlineStatus || 'all'}
              onChange={(e) =>
                updateFilter('deadlineStatus', e.currentTarget.value as DueStatus | 'all')
              }
            >
              <For each={DUE_STATUS_OPTIONS}>
                {(opt) => <option value={opt.value}>{opt.label}</option>}
              </For>
            </select>
          </div>
          <div class="filter-item">
            <label>班级：</label>
            <select
              value={filters().className || ''}
              onChange={(e) => updateFilter('className', e.currentTarget.value)}
            >
              <option value="">全部班级</option>
              <For each={CLASS_OPTIONS}>
                {(c) => <option value={c}>{c}</option>}
              </For>
            </select>
          </div>
          <div class="filter-item">
            <label>起止日期：</label>
            <input
              type="date"
              value={filters().pickupDateStart || ''}
              onChange={(e) => updateFilter('pickupDateStart', e.currentTarget.value)}
            />
            <span style={{ padding: '0 4px', color: '#c0c4cc' }}>~</span>
            <input
              type="date"
              value={filters().pickupDateEnd || ''}
              onChange={(e) => updateFilter('pickupDateEnd', e.currentTarget.value)}
            />
          </div>
          <div class="filter-item filter-item-keyword">
            <label>关键词：</label>
            <input
              type="text"
              placeholder="单据号 / 姓名"
              value={filters().keyword || ''}
              onInput={(e) => updateFilter('keyword', e.currentTarget.value)}
            />
          </div>
          <div class="filter-actions">
            <button class="btn btn-primary btn-sm" onClick={loadRecords}>
              🔍 查询
            </button>
            <button class="btn btn-sm" onClick={resetFilters}>
              重置
            </button>
          </div>
        </div>
      </div>

      <div class="table-wrapper">
        <Show when={selectedRecords().size > 0}>
          <div class="batch-bar">
            <span class="batch-bar-info">
              已选择 <b>{selectedRecords().size}</b> 条记录
            </span>

            <Show when={canShowBatchSubmit()}>
              <button
                class="btn btn-sm btn-primary"
                onClick={() => openReviewModal('submit', true)}
              >
                📝 批量提交（补正）
              </button>
            </Show>

            <Show when={canShowBatchReview()}>
              <button
                class="btn btn-sm btn-success"
                onClick={() => openReviewModal('review-pass', true)}
              >
                ✅ 批量审核通过
              </button>
              <button
                class="btn btn-sm btn-warning"
                onClick={() => openReviewModal('review-return', false)}
              >
                ↩️ 批量退回补正
              </button>
              <button
                class="btn btn-sm btn-orange-red"
                onClick={() => openReviewModal('overdue-push', true)}
              >
                ⚡ 批量逾期推进
              </button>
            </Show>

            <Show when={canShowBatchPrincipal()}>
              <button
                class="btn btn-sm btn-primary"
                onClick={() => openReviewModal('sync', true)}
              >
                🔄 批量同步
              </button>
              <button
                class="btn btn-sm btn-info"
                onClick={() => openReviewModal('archive', true)}
              >
                📦 批量归档
              </button>
            </Show>

            <button class="btn btn-sm" onClick={clearSelection}>
              取消选择
            </button>
          </div>
        </Show>

        <table class="data-table">
          <thead>
            <tr>
              <th style={{ width: '44px' }}>
                <input
                  ref={selectAllCheckbox as any}
                  type="checkbox"
                  class="checkbox"
                  checked={allOnPageSelected()}
                  onChange={handleToggleAll}
                />
              </th>
              <th>单据号</th>
              <th>日期</th>
              <th>类型</th>
              <th>儿童</th>
              <th>接送人</th>
              <th>状态</th>
              <th>到期</th>
              <th>当前处理人</th>
              <th>版本</th>
              <th style={{ width: '100px' }}>操作</th>
            </tr>
          </thead>
          <tbody>
            <Show
              when={records().length > 0 || !loading()}
              fallback={
                <tr>
                  <td colspan="11">
                    <div class="empty">加载中...</div>
                  </td>
                </tr>
              }
            >
              <Show
                when={records().length > 0}
                fallback={
                  <tr>
                    <td colspan="11">
                      <div class="empty">暂无数据，请调整筛选条件</div>
                    </td>
                  </tr>
                }
              >
                <For each={records()}>
                  {(rec) => (
                    <tr class={selectedRecords().has(rec.id) ? 'selected' : ''}>
                      <td>
                        <input
                          type="checkbox"
                          class="checkbox"
                          checked={selectedRecords().has(rec.id)}
                          onChange={() => toggleRecordSelection(rec.id)}
                        />
                      </td>
                      <td>
                        <span
                          class="record-link"
                          onClick={() => navigate(`/records/${rec.id}`)}
                        >
                          {rec.recordNo}
                        </span>
                      </td>
                      <td>{rec.pickupDate}</td>
                      <td>
                        <span class={`tag ${rec.pickupType === '入园' ? 'tag-pickup-enter' : 'tag-pickup-leave'}`}>
                          {rec.pickupType}
                        </span>
                      </td>
                      <td>
                        <div class="cell-child">
                          <span class="cell-child-name">{rec.childName}</span>
                          <span class="cell-child-class">{rec.childClass}</span>
                        </div>
                      </td>
                      <td>
                        <div class="cell-picker">
                          <div>
                            {rec.actualPickupPerson || '—'}
                            {rec.actualPickupRelationship && (
                              <span class="cell-picker-rel">（{rec.actualPickupRelationship}）</span>
                            )}
                          </div>
                          {rec.actualPickupPhone && (
                            <div class="cell-picker-phone">{rec.actualPickupPhone}</div>
                          )}
                        </div>
                      </td>
                      <td>
                        <span class={`tag ${STATUS_TAG_CLASS[rec.status] || 'tag-pending_review'}`}>
                          {STATUS_LABEL[rec.status] || rec.statusName || rec.status}
                        </span>
                      </td>
                      <td>
                        <span class={`tag ${dueTagClass(rec.deadlineStatus || 'normal')}`}>
                          {DUE_STATUS_LABEL[rec.deadlineStatus || 'normal']}
                        </span>
                      </td>
                      <td>
                        {rec.currentHandlerName || (
                          <span style={{ color: '#c0c4cc' }}>—</span>
                        )}
                      </td>
                      <td>
                        <span class="version-badge">v{rec.version}</span>
                      </td>
                      <td>
                        <button
                          class="btn btn-primary btn-sm"
                          onClick={() => navigate(`/records/${rec.id}`)}
                        >
                          查看详情
                        </button>
                      </td>
                    </tr>
                  )}
                </For>
              </Show>
            </Show>
          </tbody>
        </table>

        <div class="pagination">
          <span class="pagination-info">
            共 {totalCount()} 条，第 {page()}/{totalPages()} 页
          </span>
          <select
            class="pagination-size"
            value={pageSize()}
            onChange={(e) => {
              setPageSize(Number(e.currentTarget.value) || 10);
              setPage(1);
            }}
          >
            <option value="10">10条/页</option>
            <option value="20">20条/页</option>
            <option value="50">50条/页</option>
          </select>
          <button class="pagination-btn" disabled={page() <= 1} onClick={() => setPage(1)}>
            «
          </button>
          <button
            class="pagination-btn"
            disabled={page() <= 1}
            onClick={() => setPage(Math.max(1, page() - 1))}
          >
            ‹
          </button>
          <For
            each={
              Array.from({ length: Math.min(5, totalPages()) }, (_, i) => {
                const start = Math.max(1, Math.min(page() - 2, totalPages() - 4));
                return start + i;
              }
            ).filter((p) => p >= 1 && p <= totalPages())}
          >
            {(p) => (
              <button
                class={`pagination-btn ${page() === p ? 'active' : ''}`}
                onClick={() => setPage(p)}
              >
                {p}
              </button>
            )}
          </For>
          <button
            class="pagination-btn"
            disabled={page() >= totalPages()}
            onClick={() => setPage(Math.min(totalPages(), page() + 1))}
          >
            ›
          </button>
          <button
            class="pagination-btn"
            disabled={page() >= totalPages()}
            onClick={() => setPage(totalPages())}
          >
            »
          </button>
        </div>
      </div>

      <Show when={showReviewModal()}>
        <div class="modal-mask" onClick={() => setShowReviewModal(false)}>
          <div class="modal modal-wide" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <span class="modal-title">
                {actionLabel(reviewModalData().action)} · 共 {selectedRecords().size} 条
              </span>
              <button class="modal-close" onClick={() => setShowReviewModal(false)}>×</button>
            </div>
            <div class="modal-body">
              <div class="form-item">
                <label class="form-label">处理意见（可选）：</label>
                <textarea
                  class="form-textarea"
                  placeholder={`请输入${actionLabel(reviewModalData().action)}的处理意见...`}
                  value={opinion()}
                  onInput={(e) => setOpinion(e.currentTarget.value)}
                />
              </div>
              <Show when={reviewModalData().action === 'review-return'}>
                <div class="form-item" style={{ 'margin-top': '12px' }}>
                  <label class="form-label form-label-required">退回原因：</label>
                  <textarea
                    class="form-textarea"
                    placeholder="请详细说明需要补正的内容..."
                    value={returnReason()}
                    onInput={(e) => setReturnReason(e.currentTarget.value)}
                  />
                </div>
              </Show>
            </div>
            <div class="modal-footer">
              <button class="btn" onClick={() => setShowReviewModal(false)}>取消</button>
              <button
                class="btn btn-primary"
                onClick={executeBatchAction}
                disabled={reviewModalData().action === 'review-return' && !returnReason().trim()}
              >
                确认{actionLabel(reviewModalData().action)}
              </button>
            </div>
          </div>
        </div>
      </Show>

      <BatchResultModal
        batch_no={batchData().batch_no}
        total={batchData().total}
        success={batchData().success}
        fail={batchData().fail}
        results={batchData().results}
        show={showBatchModal()}
        onClose={() => setShowBatchModal(false)}
      />
    </div>
  );
}
