import { useState, useEffect, useMemo } from 'react';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useAuth, ROLE_LABELS } from '~/auth';
import { api } from '~/api';
import type { ApplicationSummary, Status, Role, User } from '~/types';

const STATUS_OPTIONS: { value: Status | ''; label: string }[] = [
  { value: '', label: '全部状态' },
  { value: 'pending_dispatch', label: '待派发' },
  { value: 'material_missing', label: '缺材料' },
  { value: 'processing', label: '处理中' },
  { value: 'returned_correction', label: '退回补正' },
  { value: 'timeout_overdue', label: '超时逾期' },
  { value: 'closed', label: '已关闭' },
];

const ROLE_OPTIONS: { value: Role; label: string }[] = [
  { value: 'customer_service', label: '客服坐席' },
  { value: 'safety_supervisor', label: '安检主管' },
  { value: 'operations_manager', label: '运营负责人' },
];

const EVIDENCE_DISPLAY = [
  { key: 'meter_replacement', label: '气表更换', icon: '🔧' },
  { key: 'construction_dispatch', label: '施工派单', icon: '📋' },
  { key: 'acceptance_confirmation', label: '验收确认', icon: '✅' },
];

const EV_LABELS: Record<string, string> = {
  customer_application: '客户申请单',
  identity_verification: '身份核验',
  site_survey: '现场勘查',
  meter_replacement: '气表更换',
  construction_dispatch: '施工派单',
  acceptance_confirmation: '验收确认',
  pressure_test: '试压检测',
  other: '其他附件',
};

const ERROR_CODE_LABELS: Record<string, string> = {
  not_found: '申请不存在',
  version_missing: '前端缺少版本号',
  version_conflict: '版本冲突(数据已被更新)',
  status_conflict: '状态冲突',
  permission_denied: '无权限',
  handler_mismatch: '处理人不匹配',
  evidence_missing: '缺少必填证据',
  dispatch_not_verified: '施工派单未核对',
  tx_error: '事务异常',
  exception: '系统异常',
  unknown: '未知错误',
};

function isRetryableCode(code?: string) {
  if (!code) return false;
  return ['version_missing', 'version_conflict', 'handler_mismatch', 'tx_error', 'exception'].includes(code);
}

function HomePageInner() {
  const { currentUser, impersonatedRole, switchRole, logout } = useAuth();
  const navigate = useNavigate();
  const [apps, setApps] = useState<ApplicationSummary[]>([]);
  const [stats, setStats] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<string>('');
  const [keyword, setKeyword] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [users, setUsers] = useState<User[]>([]);
  const [selectedApp, setSelectedApp] = useState<ApplicationSummary | null>(null);
  const [detailFull, setDetailFull] = useState<any>(null);
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [batchAction, setBatchAction] = useState<string>('dispatch');
  const [batchTargetStatus, setBatchTargetStatus] = useState<string>('processing');
  const [batchRemark, setBatchRemark] = useState('');
  const [batchAssignee, setBatchAssignee] = useState('');
  const [batchRunning, setBatchRunning] = useState(false);
  const [batchResults, setBatchResults] = useState<any[] | null>(null);
  const [batchOpId, setBatchOpId] = useState<string | null>(null);
  const [retryRunning, setRetryRunning] = useState(false);
  const [retryResults, setRetryResults] = useState<any[] | null>(null);
  const [batchOps, setBatchOps] = useState<any[]>([]);
  const [selectedBatchOp, setSelectedBatchOp] = useState<any>(null);
  const [batchOpDetail, setBatchOpDetail] = useState<any>(null);
  const [batchRetryRunning, setBatchRetryRunning] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: string } | null>(null);

  const loadData = async () => {
    setLoading(true);
    const params: Record<string, string> = {};
    if (status) params.status = status;
    if (keyword) params.keyword = keyword;
    const res = await api.getApplications(params);
    if (res.success) {
      const apps = res.data as any;
      setApps(Array.isArray(apps) ? apps : (apps?.data || []));
      const fullRes = res as any;
      setStats(fullRes.stats?.byStatus || {});
    }
    const opsRes = await api.getBatchOperations();
    if (opsRes.success) setBatchOps((opsRes.data as any[]) || []);
    setLoading(false);
  };

  const loadUsers = async () => {
    const res = await api.getUsers();
    if (res.success) setUsers((res.data as any) || []);
  };

  useEffect(() => {
    if (!currentUser) return;
    loadData();
    loadUsers();
  }, [currentUser]);
  useEffect(() => {
    const t = setTimeout(() => loadData(), 300);
    return () => clearTimeout(t);
  }, [status, keyword]);

  useEffect(() => {
    if (!selectedApp) return;
    const loader = async () => {
      const res = await api.getApplication(selectedApp.id);
      if (res.success) setDetailFull(res.data);
    };
    loader();
  }, [selectedApp?.id]);

  useEffect(() => {
    if (!selectedBatchOp) { setBatchOpDetail(null); return; }
    const loader = async () => {
      const res = await api.getBatchOperation(selectedBatchOp.id);
      if (res.success) setBatchOpDetail(res.data);
    };
    loader();
  }, [selectedBatchOp?.id]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  const total = apps.length;
  const pending = stats.pending_dispatch || 0;
  const processing =
    (stats.processing || 0) + (stats.material_missing || 0) + (stats.returned_correction || 0);
  const closed = stats.closed || 0;
  const timeout = stats.timeout_overdue || 0;

  const toggleSelect = (id: string) => {
    const ns = new Set(selectedIds);
    if (ns.has(id)) ns.delete(id);
    else ns.add(id);
    setSelectedIds(ns);
  };
  const toggleAll = () => {
    if (selectedIds.size === apps.length) setSelectedIds(new Set());
    else setSelectedIds(new Set(apps.map((a) => a.id)));
  };
  const selectedApps = apps.filter((a) => selectedIds.has(a.id));

  const canBatchDispatch = currentUser?.role === 'customer_service';
  const canBatchAccept = currentUser?.role === 'operations_manager';

  const runBatch = async () => {
    if (selectedIds.size === 0) return;
    setBatchRunning(true);
    const role = currentUser!.role;
    let action = batchAction;
    let toStatus = batchTargetStatus;
    if (action === 'batch_dispatch') {
      toStatus = 'processing';
      action = 'dispatch';
    } else if (action === 'batch_acceptance') {
      toStatus = 'closed';
      action = 'confirm_acceptance';
    }
    const versionMap: Record<string, number> = {};
    for (const a of selectedApps) versionMap[a.id] = a.version;
    const res = await api.batchAction({
      ids: Array.from(selectedIds),
      action,
      toStatus,
      fromStatus: batchAction === 'batch_acceptance' ? 'processing' : undefined,
      versionMap,
      assigneeId: action === 'dispatch' && batchAssignee ? batchAssignee : undefined,
      remark:
        batchRemark ||
        `批量${action === 'dispatch' ? '派发' : action === 'confirm_acceptance' ? '验收' : '操作'}`,
    });
    setBatchRunning(false);
    if (res.success) {
      setBatchResults((res.data as any).results);
      setBatchOpId((res.data as any).batchOperationId);
      setRetryResults(null);
      await loadData();
      setSelectedIds(new Set());
    } else {
      setToast({ msg: res.error || '批量操作失败', type: 'error' });
    }
  };

  const activeRole: Role = currentUser?.role || 'customer_service';

  if (!currentUser) {
    return <div style={{ padding: 80, textAlign: 'center' }}>请先登录...</div>;
  }

  return (
    <div className="app">
      <div className="main">
        <div className="left-panel">
          <div className="stats-grid">
            <div className="stat-item">
              <div className="stat-value">{total}</div>
              <div className="stat-label">全部单据</div>
            </div>
            <div className="stat-item pending">
              <div className="stat-value">{pending + timeout}</div>
              <div className="stat-label">待派发 / 逾期</div>
            </div>
            <div className="stat-item processing">
              <div className="stat-value">{processing}</div>
              <div className="stat-label">处理中</div>
            </div>
            <div className="stat-item closed">
              <div className="stat-value">{closed}</div>
              <div className="stat-label">已关闭</div>
            </div>
          </div>

          <div className="card" style={{ padding: 0, overflow: 'hidden', flex: 1 }}>
            <div className="toolbar">
              <input
                placeholder="🔍 搜索申请号 / 客户姓名 / 旧表号 / 地址"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
              />
              <select value={status} onChange={(e) => setStatus(e.target.value)}>
                {STATUS_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              <button className="btn btn-default" onClick={loadData}>
                🔄 刷新
              </button>
              {canBatchDispatch && (
                <button
                  className="btn btn-primary"
                  disabled={selectedIds.size === 0}
                  onClick={() => {
                    setBatchAction('batch_dispatch');
                    setBatchTargetStatus('processing');
                    setBatchResults(null);
                    setBatchOpId(null);
                    setRetryResults(null);
                    setShowBatchModal(true);
                  }}
                >
                  📤 批量派发 ({selectedIds.size})
                </button>
              )}
              {canBatchAccept && (
                <button
                  className="btn btn-success"
                  disabled={selectedIds.size === 0}
                  onClick={() => {
                    setBatchAction('batch_acceptance');
                    setBatchTargetStatus('closed');
                    setBatchResults(null);
                    setBatchOpId(null);
                    setRetryResults(null);
                    setShowBatchModal(true);
                  }}
                >
                  ✅ 批量验收 ({selectedIds.size})
                </button>
              )}
            </div>

            <div className="table-wrap" style={{ border: 'none', borderRadius: 0 }}>
              {loading ? (
                <div className="empty-state">加载中...</div>
              ) : apps.length === 0 ? (
                <div className="empty-state">暂无符合条件的换表申请</div>
              ) : (
                <table>
                  <thead>
                    <tr>
                      <th style={{ width: 40 }}>
                        <input
                          type="checkbox"
                          className="checkbox"
                          checked={selectedIds.size === apps.length && apps.length > 0}
                          onChange={toggleAll}
                        />
                      </th>
                      <th>申请单号</th>
                      <th style={{ width: 60, textAlign: 'center' }}>版本</th>
                      <th>客户姓名</th>
                      <th>地址</th>
                      <th>旧表号</th>
                      <th>新表号</th>
                      <th>截止日期</th>
                      <th>当前状态</th>
                      <th>当前处理人</th>
                      <th>下一步动作</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {apps.map((a) => (
                      <tr
                        key={a.id}
                        className={selectedApp?.id === a.id ? 'selected' : ''}
                        onClick={() => {
                          setSelectedApp(a);
                        }}
                      >
                        <td onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            className="checkbox"
                            checked={selectedIds.has(a.id)}
                            onChange={() => toggleSelect(a.id)}
                          />
                        </td>
                        <td style={{ fontWeight: 600, color: '#1d4ed8' }}>{a.applicationNo}</td>
                        <td style={{ textAlign: 'center', fontFamily: 'monospace', fontSize: 12, color: '#6b7280' }}>
                          <span
                            style={{
                              padding: '1px 8px',
                              borderRadius: 10,
                              background: '#eef2ff',
                              color: '#4338ca',
                              fontWeight: 600,
                            }}
                            title="乐观锁版本号"
                          >
                            v{a.version}
                          </span>
                        </td>
                        <td>{a.customerName}</td>
                        <td
                          style={{ maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis' }}
                          title={a.customerAddress}
                        >
                          {a.customerAddress}
                        </td>
                        <td style={{ fontFamily: 'monospace' }}>{a.oldMeterNo}</td>
                        <td style={{ fontFamily: 'monospace' }}>
                          {a.newMeterNo || <span style={{ color: '#9ca3af' }}>—</span>}
                        </td>
                        <td>{a.deadlineDate || '—'}</td>
                        <td>
                          <span className={`status-tag ${a.currentStatus}`}>
                            {a.currentStatusLabel}
                          </span>
                        </td>
                        <td>{a.handlerName || <span style={{ color: '#9ca3af' }}>待分配</span>}</td>
                        <td style={{ maxWidth: 160, fontSize: 12, color: '#6b7280' }}>
                          {a.nextAction || '—'}
                        </td>
                        <td
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate({ to: '/applications/$id', params: { id: a.id } } as any);
                          }}
                        >
                          <span className="link-btn">办理 ›</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>

        <div className="right-panel">
          <div className="right-section">
            <div className="right-section-title">
              <span>📎 证据摘要</span>
              {selectedApp && (
                <span className={`status-tag ${selectedApp.currentStatus}`}>
                  {selectedApp.currentStatusLabel}
                </span>
              )}
            </div>
            {!selectedApp ? (
              <div className="empty-state">请在左侧选择一条换表申请查看证据详情</div>
            ) : (
              <div style={{ overflow: 'auto' }}>
                <div style={{ marginBottom: 14 }}>
                  <div style={{ fontWeight: 600, fontSize: 15, marginBottom: 4 }}>
                    {selectedApp.applicationNo}
                  </div>
                  <div style={{ fontSize: 13, color: '#374151' }}>
                    {selectedApp.customerName} ·{' '}
                    {selectedApp.customerAddress.slice(0, 25)}
                    {selectedApp.customerAddress.length > 25 ? '...' : ''}
                  </div>
                  {selectedApp.exceptionReason && (
                    <div
                      style={{
                        marginTop: 8,
                        padding: 8,
                        background: '#fef2f2',
                        color: '#991b1b',
                        fontSize: 12,
                        borderRadius: 6,
                        border: '1px solid #fecaca',
                      }}
                    >
                      ⚠️ 异常：{selectedApp.exceptionReason}
                    </div>
                  )}
                </div>
                {EVIDENCE_DISPLAY.map((ev) => {
                  const list = detailFull?.evidenceSummary?.[ev.key] || [];
                  const has = list.length > 0;
                  return (
                    <div key={ev.key} className={`evidence-item ${has ? 'has' : 'empty'}`}>
                      <div className="evidence-header">
                        <span>
                          {ev.icon} {ev.label}
                        </span>
                        <span className={`evidence-status ${has ? 'ready' : 'missing'}`}>
                          {has ? `已上传 ${list.length}` : '缺失'}
                        </span>
                      </div>
                      {has ? (
                        <div className="evidence-files">
                          {list.map((f: any) => (
                            <div key={f.id} className="evidence-file-row">
                              📄 {f.fileName}{' '}
                              <span style={{ color: '#9ca3af' }}>
                                ({f.uploaderName}, {f.uploadedAt.slice(0, 16)})
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div style={{ fontSize: 11, opacity: 0.85 }}>
                          尚未上传{ev.label}凭证
                        </div>
                      )}
                    </div>
                  );
                })}

                <div
                  style={{
                    marginTop: 12,
                    padding: 10,
                    background: '#f8fafc',
                    borderRadius: 6,
                    fontSize: 12,
                  }}
                >
                  <div style={{ fontWeight: 600, marginBottom: 6, color: '#475569' }}>
                    📋 完整证据清单
                  </div>
                  {Object.entries(detailFull?.evidenceSummary || {}).map(([k, v]: any) => (
                    <div
                      key={k}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        padding: '3px 0',
                        color: v.length > 0 ? '#15803d' : '#b91c1c',
                      }}
                    >
                      <span>{EV_LABELS[k] || k}</span>
                      <span>{v.length} 份</span>
                    </div>
                  ))}
                </div>

                <button
                  className="btn btn-primary"
                  style={{ width: '100%', marginTop: 14, justifyContent: 'center' }}
                  onClick={() =>
                    navigate({ to: '/applications/$id', params: { id: selectedApp.id } } as any)
                  }
                >
                  进入详情办理 →
                </button>
              </div>
            )}
          </div>

          {selectedApp && detailFull?.records?.length > 0 && (
            <div className="right-section" style={{ flex: 1, minHeight: 200 }}>
              <div className="right-section-title">🕒 处理记录</div>
              <div className="timeline" style={{ overflow: 'auto' }}>
                {detailFull.records.slice(0, 8).map((r: any) => (
                  <div key={r.id} className="timeline-item">
                    <div className="timeline-title">
                      {r.fromStatus && (
                        <span
                          className="status-tag"
                          style={{ marginRight: 6, padding: '1px 6px', fontSize: 11 }}
                        >
                          {r.fromStatus}
                        </span>
                      )}
                      {r.fromStatus && r.toStatus && (
                        <span style={{ marginRight: 6, color: '#9ca3af' }}>→</span>
                      )}
                      {r.toStatus && (
                        <span
                          className="status-tag"
                          style={{ marginRight: 6, padding: '1px 6px', fontSize: 11 }}
                        >
                          {r.toStatus}
                        </span>
                      )}
                      {!r.fromStatus && !r.toStatus && (
                        <span className="role-tag" style={{ marginRight: 6 }}>
                          {r.actionType}
                        </span>
                      )}
                    </div>
                    <div className="timeline-meta">
                      {r.operatorName} · {r.operationAt?.slice(0, 16)}
                    </div>
                    {r.remark && <div className="timeline-remark">{r.remark}</div>}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {showBatchModal && (
        <div
          className="modal-mask"
          onClick={() => !batchRunning && setShowBatchModal(false)}
        >
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">
                {batchAction === 'batch_dispatch' ? '📤 批量派发' : '✅ 批量验收确认'}
              </div>
              <span className="modal-close" onClick={() => !batchRunning && setShowBatchModal(false)}>
                ×
              </span>
            </div>
            <div className="modal-body">
              <div
                style={{
                  padding: '10px 12px',
                  background: '#eff6ff',
                  borderRadius: 6,
                  marginBottom: 16,
                  fontSize: 13,
                }}
              >
                本次共 <b style={{ color: '#1d4ed8' }}>{selectedIds.size}</b> 条单据
              </div>

              {!batchResults ? (
                <div className="grid-2">
                  <div className="form-field">
                    <label>目标状态</label>
                    <select
                      value={batchTargetStatus}
                      onChange={(e) => setBatchTargetStatus(e.target.value)}
                      disabled={batchRunning}
                    >
                      {batchAction === 'batch_dispatch' ? (
                        <>
                          <option value="processing">派发为「处理中」</option>
                          <option value="material_missing">标记为「缺材料」</option>
                        </>
                      ) : (
                        <>
                          <option value="closed">验收通过，标记「已关闭」</option>
                          <option value="returned_correction">退回补正</option>
                          <option value="timeout_overdue">标记逾期</option>
                        </>
                      )}
                    </select>
                  </div>
                  {batchAction === 'batch_dispatch' && (
                    <div className="form-field">
                      <label>派发至（处理人）</label>
                      <select
                        value={batchAssignee}
                        onChange={(e) => setBatchAssignee(e.target.value)}
                        disabled={batchRunning}
                      >
                        <option value="">不指定</option>
                        {users
                          .filter((u) => u.role === 'safety_supervisor')
                          .map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.realName}（{u.roleLabel}）
                            </option>
                          ))}
                      </select>
                    </div>
                  )}
                  <div className="form-field" style={{ gridColumn: 'span 2' }}>
                    <label>操作备注</label>
                    <textarea
                      value={batchRemark}
                      onChange={(e) => setBatchRemark(e.target.value)}
                      placeholder="可添加办理备注"
                      disabled={batchRunning}
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <div style={{ marginBottom: 12, display: 'flex', gap: 12 }}>
                    <span
                      className="status-tag closed"
                      style={{ padding: '6px 14px', fontSize: 13 }}
                    >
                      成功 {batchResults.filter((r) => r.success).length} 条
                    </span>
                    <span
                      className="status-tag timeout_overdue"
                      style={{ padding: '6px 14px', fontSize: 13 }}
                    >
                      失败 {batchResults.filter((r) => !r.success).length} 条
                    </span>
                  </div>
                  <div style={{ maxHeight: 260, overflow: 'auto' }}>
                    {batchResults.map((r) => (
                      <div
                        key={r.id}
                        className={`batch-result-item ${r.success ? 'success' : 'fail'}`}
                        style={{
                          flexDirection: 'column',
                          alignItems: 'stretch',
                          gap: 4,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontWeight: 600 }}>📝 {r.applicationNo || r.id}</span>
                          <span>
                            {r.success ? (
                              <span style={{ color: '#15803d', fontWeight: 600 }}>✓ 成功 · v{r.version}</span>
                            ) : (
                              <span style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                                <span
                                  style={{
                                    padding: '1px 8px',
                                    background: '#fee2e2',
                                    color: '#b91c1c',
                                    borderRadius: 10,
                                    fontSize: 11,
                                    fontWeight: 600,
                                  }}
                                >
                                  {ERROR_CODE_LABELS[r.code] || r.code || '失败'}
                                </span>
                                {r.retryable && (
                                  <span
                                    style={{
                                      padding: '1px 8px',
                                      background: '#fef3c7',
                                      color: '#92400e',
                                      borderRadius: 10,
                                      fontSize: 11,
                                      fontWeight: 600,
                                    }}
                                    title="刷新后可重试"
                                  >
                                    🔄 可重试
                                  </span>
                                )}
                              </span>
                            )}
                          </span>
                        </div>
                        {!r.success && r.error && (
                          <div style={{ fontSize: 12, color: '#6b7280', lineHeight: 1.5 }}>
                            原因：{r.error}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                  {batchResults.some((r) => !r.success && r.retryable) && batchOpId && !retryResults && (
                    <div style={{ marginTop: 12 }}>
                      <button
                        className="btn btn-primary"
                        style={{ width: '100%', justifyContent: 'center' }}
                        disabled={retryRunning}
                        onClick={async () => {
                          setRetryRunning(true);
                          const res = await api.retryBatchOperation(batchOpId);
                          setRetryRunning(false);
                          if (res.success && (res.data as any)?.results) {
                            setRetryResults((res.data as any).results);
                            await loadData();
                          } else {
                            setToast({ msg: (res as any).data?.message || res.error || '无可重试项', type: 'info' });
                          }
                        }}
                      >
                        {retryRunning ? '重试中...' : `🔄 重试失败项（${batchResults.filter((r) => !r.success && r.retryable).length} 条）`}
                      </button>
                    </div>
                  )}
                  {retryResults && (
                    <div style={{ marginTop: 12 }}>
                      <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8, color: '#4338ca' }}>
                        🔄 重试结果
                      </div>
                      <div style={{ maxHeight: 200, overflow: 'auto' }}>
                        {retryResults.map((r, i) => (
                          <div
                            key={r.id || i}
                            className={`batch-result-item ${r.success ? 'success' : 'fail'}`}
                            style={{ flexDirection: 'column', alignItems: 'stretch', gap: 4 }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <span style={{ fontWeight: 600 }}>{r.applicationNo || r.id}</span>
                              <span>
                                {r.success ? (
                                  <span style={{ color: '#15803d', fontWeight: 600 }}>✓ 重试成功 · v{r.version}</span>
                                ) : (
                                  <span style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                                    <span style={{ padding: '1px 8px', background: '#fee2e2', color: '#b91c1c', borderRadius: 10, fontSize: 11, fontWeight: 600 }}>
                                      {ERROR_CODE_LABELS[r.code] || r.code || '失败'}
                                    </span>
                                    {r.retryable && (
                                      <span style={{ padding: '1px 8px', background: '#fef3c7', color: '#92400e', borderRadius: 10, fontSize: 11, fontWeight: 600 }}>🔄 可重试</span>
                                    )}
                                  </span>
                                )}
                              </span>
                            </div>
                            {!r.success && r.error && (
                              <div style={{ fontSize: 12, color: '#6b7280', lineHeight: 1.5 }}>原因：{r.error}</div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div
                style={{
                  marginTop: 16,
                  fontSize: 12,
                  color: '#6b7280',
                  background: '#fef3c7',
                  padding: 8,
                  borderRadius: 4,
                }}
              >
                ⚠️
                后端将逐单校验：当前角色权限、单据状态、版本号、必填证据、施工派单核对。即使前端绕过，越权/冲突/缺证据也会被直接拦截并记录异常。
              </div>
            </div>
            <div className="modal-footer">
              {!batchResults ? (
                <>
                  <button
                    className="btn btn-default"
                    onClick={() => setShowBatchModal(false)}
                    disabled={batchRunning}
                  >
                    取消
                  </button>
                  <button className="btn btn-primary" onClick={runBatch} disabled={batchRunning}>
                    {batchRunning ? '处理中...' : `执行批量${batchAction === 'batch_dispatch' ? '派发' : '验收'}`}
                  </button>
                </>
              ) : (
                <button
                  className="btn btn-primary"
                  onClick={() => {
                    setShowBatchModal(false);
                    setBatchResults(null);
                  }}
                >
                  完成
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div
          style={{
            position: 'fixed',
            top: 80,
            left: '50%',
            transform: 'translateX(-50%)',
            padding: '10px 20px',
            borderRadius: 8,
            background: toast.type === 'error' ? '#dc2626' : toast.type === 'info' ? '#2563eb' : '#16a34a',
            color: 'white',
            zIndex: 2000,
            boxShadow: '0 10px 25px rgba(0,0,0,0.2)',
          }}
        >
          {toast.msg}
        </div>
      )}

      {batchOps.length > 0 && (
        <div style={{ padding: '0 24px 24px' }}>
          <div className="card" style={{ marginTop: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div style={{ fontWeight: 600, fontSize: 15 }}>📦 批量操作记录</div>
              <button className="btn btn-default" style={{ fontSize: 12 }} onClick={loadData}>🔄</button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
              <div style={{ maxHeight: 300, overflow: 'auto' }}>
                {batchOps.map((op) => (
                  <div
                    key={op.id}
                    onClick={() => setSelectedBatchOp(op)}
                    style={{
                      padding: '8px 12px',
                      borderRadius: 6,
                      marginBottom: 6,
                      cursor: 'pointer',
                      border: selectedBatchOp?.id === op.id ? '2px solid #4338ca' : '1px solid #e5e7eb',
                      background: selectedBatchOp?.id === op.id ? '#eef2ff' : '#fff',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontWeight: 600, fontSize: 13 }}>{op.operationType === 'batch_dispatch' ? '📤 批量派发' : op.operationType === 'batch_acceptance' ? '✅ 批量验收' : op.operationType === 'batch_assign' ? '👤 批量指派' : op.operationType === 'batch_retry' ? '🔄 批量重试' : '📋 批量操作'}</span>
                      <span style={{ fontSize: 11, color: '#6b7280' }}>{op.createdAt?.slice(5, 16)}</span>
                    </div>
                    <div style={{ fontSize: 12, color: '#6b7280', marginTop: 2 }}>
                      {op.operatorName} · 成功 {op.successCount}/{op.total}
                      {op.failCount > 0 && <span style={{ color: '#b91c1c', marginLeft: 6 }}>失败 {op.failCount}</span>}
                      {op.retryCount > 0 && <span style={{ color: '#4338ca', marginLeft: 6 }}>重试 {op.retryCount} 次</span>}
                    </div>
                  </div>
                ))}
              </div>
              <div>
                {!selectedBatchOp ? (
                  <div style={{ padding: 40, textAlign: 'center', color: '#9ca3af', fontSize: 13 }}>← 选择左侧批量操作查看详情</div>
                ) : !batchOpDetail ? (
                  <div style={{ padding: 40, textAlign: 'center', color: '#9ca3af' }}>加载中...</div>
                ) : (
                  <div>
                    <div style={{ fontSize: 13, marginBottom: 8 }}>
                      <b>{batchOpDetail.operation.operationType === 'batch_retry' ? '🔄 重试' : '📦 原始'}批次</b>
                      {' '}成功 {batchOpDetail.operation.successCount}/{batchOpDetail.operation.total}
                      {batchOpDetail.operation.failCount > 0 && <span style={{ color: '#b91c1c' }}> · 失败 {batchOpDetail.operation.failCount}</span>}
                    </div>
                    <div style={{ maxHeight: 200, overflow: 'auto' }}>
                      {batchOpDetail.items.map((it: any) => (
                        <div
                          key={it.id}
                          style={{
                            padding: '6px 10px',
                            borderRadius: 4,
                            marginBottom: 4,
                            borderLeft: `3px solid ${it.isSuccess ? '#16a34a' : '#dc2626'}`,
                            background: it.isSuccess ? '#f0fdf4' : '#fef2f2',
                            fontSize: 12,
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <span style={{ fontWeight: 600 }}>{it.applicationNo || it.applicationId}</span>
                            <span>
                              {it.isSuccess ? (
                                <span style={{ color: '#15803d' }}>✓ v{it.versionBefore}→v{it.versionAfter}</span>
                              ) : (
                                <span style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                                  <span style={{ padding: '1px 6px', background: '#fee2e2', color: '#b91c1c', borderRadius: 8, fontSize: 10, fontWeight: 600 }}>
                                    {ERROR_CODE_LABELS[it.errorCode] || it.errorCode}
                                  </span>
                                  {it.retryable && !it.retried && (
                                    <span style={{ padding: '1px 6px', background: '#fef3c7', color: '#92400e', borderRadius: 8, fontSize: 10, fontWeight: 600 }}>🔄可重试</span>
                                  )}
                                  {it.retried && (
                                    <span style={{ padding: '1px 6px', background: '#dbeafe', color: '#1d4ed8', borderRadius: 8, fontSize: 10 }}>已重试</span>
                                  )}
                                </span>
                              )}
                            </span>
                          </div>
                          {!it.isSuccess && it.errorMessage && (
                            <div style={{ color: '#6b7280', marginTop: 2 }}>{it.errorMessage}</div>
                          )}
                        </div>
                      ))}
                    </div>
                    {batchOpDetail.items.some((it: any) => !it.isSuccess && it.retryable && !it.retried) && (
                      <div style={{ marginTop: 8 }}>
                        <button
                          className="btn btn-primary"
                          style={{ width: '100%', justifyContent: 'center', fontSize: 13 }}
                          disabled={batchRetryRunning}
                          onClick={async () => {
                            setBatchRetryRunning(true);
                            const res = await api.retryBatchOperation(selectedBatchOp.id);
                            setBatchRetryRunning(false);
                            if (res.success && (res.data as any)?.results) {
                              const rd = res.data as any;
                              const succ = rd.results.filter((r: any) => r.success).length;
                              setToast({ msg: `重试完成：成功 ${succ} / 共 ${rd.total} 条`, type: succ === rd.total ? 'success' : 'error' });
                              await loadData();
                              const detailRes = await api.getBatchOperation(selectedBatchOp.id);
                              if (detailRes.success) setBatchOpDetail(detailRes.data);
                            } else {
                              setToast({ msg: (res as any).data?.message || res.error || '无可重试项', type: 'info' });
                            }
                          }}
                        >
                          {batchRetryRunning ? '重试中...' : `🔄 重试失败项（${batchOpDetail.items.filter((it: any) => !it.isSuccess && it.retryable && !it.retried).length} 条）`}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export const Route = createFileRoute('/')({
  component: HomePageInner,
  beforeLoad: async ({ context }) => {
    // 登录保护通过组件内部判断，简单实现
  },
});
