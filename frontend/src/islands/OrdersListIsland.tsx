import { useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import { useAppStore } from '../lib/store';
import {
  STATUS_LABEL, STAGE_LABEL, LEVEL_LABEL, REASON_LABEL, ROLE_LABEL,
  type KnowledgeOrder, type OrderPage, type BatchAdvanceResponse, type BatchItemResult, type User, type UserRole, type OrderStage
} from '../types';
import dayjs from 'dayjs';

type QueryParams = Partial<{
  keyword: string;
  status: string;
  stage: string;
  warningLevel: string;
  mine: boolean;
  page: number;
  pageSize: number;
  ownerId: string;
  nextHandlerId: string;
}>;

const ROLE_ALLOWED_STAGE: Record<UserRole, OrderStage[]> = {
  CS_AGENT: ['REGISTER'],
  QC_SUPERVISOR: ['VERIFY'],
  CS_MANAGER: ['ARCHIVE'],
  ADMIN: ['REGISTER', 'VERIFY', 'ARCHIVE'],
};

const NEXT_STAGE_ROLE: Record<string, UserRole> = {
  REGISTER: 'QC_SUPERVISOR',
  VERIFY: 'CS_MANAGER',
};

export default function OrdersListIsland() {
  const user = useAppStore(s => s.user);
  const orderMap = useAppStore(s => s.orderMap);
  const setOrders = useAppStore(s => s.setOrders);
  const showToast = useAppStore(s => s.showToast);
  const lastBatch = useAppStore(s => s.lastBatch);
  const setLastBatch = useAppStore(s => s.setLastBatch);
  const bumpTick = useAppStore(s => s.bumpTick);
  const pageTick = useAppStore(s => s.pageTick);

  const [page, setPage] = useState<OrderPage | null>(null);
  const [loading, setLoading] = useState(false);
  const [users, setUsers] = useState<User[]>([]);
  const [selected, setSelected] = useState<Record<string, number>>({});
  const [batchModal, setBatchModal] = useState(false);
  const [batchRunning, setBatchRunning] = useState(false);
  const [nextHandler, setNextHandler] = useState('');
  const [unifiedNote, setUnifiedNote] = useState('6月批次集中核查');
  const [showCreate, setShowCreate] = useState(false);
  const [q, setQ] = useState<QueryParams>({
    keyword: '', status: 'ALL', stage: 'ALL', warningLevel: 'ALL', mine: false, page: 1, pageSize: 20,
  });

  const allowedStages = useMemo(() => user ? (ROLE_ALLOWED_STAGE[user.role] || []) : [], [user]);
  const isAdmin = user?.role === 'ADMIN';

  const autoNextHandler = useMemo(() => {
    if (!user || !users.length) return '';
    if (isAdmin) return '';
    // 如果用户的可操作 stage 只有一种，自动选该 stage 的下一个角色
    if (allowedStages.length === 1) {
      const nextRole = NEXT_STAGE_ROLE[allowedStages[0]];
      if (nextRole) {
        return users.find(u => u.role === nextRole)?.id || '';
      }
    }
    return '';
  }, [user, users, allowedStages, isAdmin]);

  useEffect(() => {
    if (autoNextHandler && !nextHandler) setNextHandler(autoNextHandler);
  }, [autoNextHandler]);

  const loadList = async (params: QueryParams = q) => {
    setLoading(true);
    try {
      const p: any = { ...params };
      if (params.mine) p.mine = 1;
      const r = await api.orders.list(p) as OrderPage;
      setPage(r);
      setOrders(r.list);
    } catch (e: any) {
      showToast('error', e.message || '加载修订单列表失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!user) return;
    api.users().then(setUsers).catch(() => {});
    loadList();
    // eslint-disable-next-line
  }, [user, pageTick]);

  const onQuery = () => { setQ(s => ({ ...s, page: 1 })); loadList({ ...q, page: 1 }); };
  const onChange = (k: keyof QueryParams, v: any) => setQ(s => ({ ...s, [k]: v }));
  const onPage = (p: number) => { setQ(s => ({ ...s, page: p })); loadList({ ...q, page: p }); };

  const canSelectOrder = (o: KnowledgeOrder) => {
    if (!user) return false;
    if (o.status === 'SYNCED') return false;
    return allowedStages.includes(o.stage);
  };

  const toggleSel = (id: string, version: number, o: KnowledgeOrder) => {
    if (!canSelectOrder(o)) {
      showToast('warn', `当前订单处于【${STAGE_LABEL[o.stage]}】环节，您的岗位【${ROLE_LABEL[user?.role as any]}】无权操作`);
      return;
    }
    setSelected(prev => {
      const n = { ...prev };
      if (n[id]) delete n[id];
      else n[id] = version;
      return n;
    });
  };

  const toggleAll = () => {
    if (!page) return;
    const operable = page.list.filter(o => canSelectOrder(o));
    const allSel = operable.every(o => selected[o.id]);
    if (allSel || !operable.length) {
      setSelected({});
    } else {
      const n: Record<string, number> = {};
      operable.forEach(o => { n[o.id] = o.version; });
      setSelected(n);
      if (!operable.length) showToast('warn', '本页没有您的岗位可以批量推进的订单');
    }
  };

  const selectedList = Object.entries(selected);
  const selectedOrders = selectedList.map(([id]) => page?.list.find(o => o.id === id)).filter(Boolean) as KnowledgeOrder[];

  // 计算所选订单的下一处理人候选（按角色分组）
  const selectedNextRole = useMemo(() => {
    if (!selectedOrders.length) return null as UserRole | null;
    const stages = new Set(selectedOrders.map(o => o.stage));
    if (stages.size === 1) {
      const stg = Array.from(stages)[0];
      return NEXT_STAGE_ROLE[stg] || null;
    }
    return null;
  }, [selectedOrders]);

  const nextHandlerCandidates = useMemo(() => {
    if (!selectedNextRole) return [] as User[];
    return users.filter(u => u.role === selectedNextRole && u.active !== false);
  }, [selectedNextRole, users]);

  useEffect(() => {
    if (nextHandler && selectedOrders.length > 0) {
      const nhUser = users.find(u => u.id === nextHandler);
      if (!selectedNextRole || !nhUser || nhUser.role !== selectedNextRole) {
        setNextHandler('');
      }
    }
  }, [selectedNextRole, nextHandler, users, selectedOrders.length]);

  const runBatch = async () => {
    if (!selectedList.length) return showToast('error', '请至少选择一条知识修订单');
    const invalid = selectedOrders.find(o => !canSelectOrder(o));
    if (invalid) return showToast('error', `订单【${invalid.orderNo}】不在您的岗位可操作环节`);
    if (!selectedNextRole && nextHandler) {
      return showToast('error', '所选订单跨多个环节，不支持统一指定下一处理人，请留空由后端自动分配，或分别选择同环节订单批量推进');
    }
    if (selectedNextRole && nextHandler) {
      const nhUser = users.find(u => u.id === nextHandler);
      if (nhUser && nhUser.role !== selectedNextRole) {
        return showToast('error', `下一处理人【${nhUser.displayName}】岗位为【${ROLE_LABEL[nhUser.role]}】，不符合目标岗位【${ROLE_LABEL[selectedNextRole]}】`);
      }
    }
    setBatchRunning(true);
    try {
      const items = selectedList.map(([id, version]) => ({ id, version, nextHandlerId: nextHandler || undefined }));
      const r = await api.orders.batchAdvance({ items, unifiedNote }) as BatchAdvanceResponse;
      setLastBatch(r);
      r.updatedOrders.forEach(o => useAppStore.getState().upsertOrder(o));
      await loadList();
      setSelected({});
      setBatchModal(false);
      bumpTick();
      showToast(r.failed === 0 ? 'success' : 'info',
        `批量推进完成：成功 ${r.success} 条，失败 ${r.failed} 条（失败原因详见上方结果面板）`);
    } catch (e: any) {
      showToast('error', e.message || '批量推进失败');
    } finally {
      setBatchRunning(false);
    }
  };

  const statsByStage = useMemo(() => {
    if (!page) return null;
    const m: Record<string, { total: number; sel: number }> = {};
    for (const k of Object.keys(STAGE_LABEL)) m[k] = { total: 0, sel: 0 };
    page.list.forEach(o => { if (m[o.stage]) m[o.stage].total++; });
    selectedOrders.forEach(o => { if (m[o.stage]) m[o.stage].sel++; });
    return m;
  }, [page, selectedOrders]);

  return (
    <div>
      <div className="card">
        {user && (
          <div className="banner info" style={{ marginBottom: 14 }}>
            <div>
              <strong>您的岗位：</strong>{ROLE_LABEL[user.role]}，可操作环节：
              {allowedStages.map(s => <span key={s} className="tag blue" style={{ marginLeft: 6 }}>{STAGE_LABEL[s]}</span>)}
              {!isAdmin && <span style={{ marginLeft: 10, color: '#6b7280' }}>（列表将按岗位自动过滤可选择的订单）</span>}
            </div>
          </div>
        )}

        <div className="filters">
          <div className="field" style={{ minWidth: 260 }}>
            <label>关键字（修订单号 / 标题 / 内容）</label>
            <input value={q.keyword || ''} onChange={e => onChange('keyword', e.target.value)} placeholder="输入关键字回车" onKeyDown={e => e.key === 'Enter' && onQuery()} />
          </div>
          <div className="field">
            <label>状态</label>
            <select value={q.status} onChange={e => onChange('status', e.target.value)}>
              <option value="ALL">全部</option>
              {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div className="field">
            <label>环节</label>
            <select value={q.stage} onChange={e => onChange('stage', e.target.value)}>
              <option value="ALL">全部</option>
              {Object.entries(STAGE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div className="field">
            <label>预警等级</label>
            <select value={q.warningLevel} onChange={e => onChange('warningLevel', e.target.value)}>
              <option value="ALL">全部</option>
              {Object.entries(LEVEL_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div className="field">
            <label>责任人</label>
            <select value={q.ownerId || ''} onChange={e => onChange('ownerId', e.target.value)}>
              <option value="">全部</option>
              {users.map(u => <option key={u.id} value={u.id}>{u.displayName} - {ROLE_LABEL[u.role]}</option>)}
            </select>
          </div>
          <div className="field" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input type="checkbox" id="mine" checked={!!q.mine} onChange={e => onChange('mine', e.target.checked)} style={{ width: 16 }} />
            <label htmlFor="mine" style={{ margin: 0 }}>只看和我相关</label>
          </div>
          <button className="primary" onClick={onQuery}>🔍 查询</button>
          <button className="ghost" onClick={() => { setQ({ keyword: '', status: 'ALL', stage: 'ALL', warningLevel: 'ALL', mine: false, page: 1, pageSize: 20 }); onQuery(); }}>重置</button>
        </div>

        {statsByStage && (
          <div style={{ display: 'flex', gap: 10, marginBottom: 10, flexWrap: 'wrap' }}>
            {Object.entries(statsByStage).map(([st, v]) => (
              <span key={st} className={`tag ${v.sel > 0 ? 'blue' : 'gray'}`} style={{ fontSize: 12 }}>
                {STAGE_LABEL[st as OrderStage]}：{v.total} 条{allowedStages.includes(st as OrderStage) && user?.role !== 'ADMIN' ? `（可操作 · 已选 ${v.sel}）` : ''}
              </span>
            ))}
          </div>
        )}

        <div className="toolbar">
          <h3 className="card-title" style={{ margin: 0, flex: 1 }}>
            知识修订单列表
            <span className="card-sub">共 {page?.total ?? 0} 条 · 与详情/统计/月底队列同口径</span>
          </h3>
          <button className="primary" onClick={() => setShowCreate(true)} disabled={user && !allowedStages.includes('REGISTER') && !isAdmin ? true : false} title={user && !allowedStages.includes('REGISTER') && !isAdmin ? '您的岗位无权登记' : ''}>➕ 新建登记</button>
          <button disabled={!selectedList.length || batchRunning} onClick={() => setBatchModal(true)}>
            🧭 批量推进 <span className="badge-n">{selectedList.length}</span>
            {!selectedList.length && user && allowedStages.length > 0 && <span style={{ fontSize: 11, marginLeft: 6, color: '#9ca3af' }}>（勾选可操作的订单）</span>}
          </button>
          <button onClick={loadList}>🔄 刷新</button>
        </div>

        {selectedList.length > 0 && (
          <div className="selected-bar">
            <div>已选择 <strong>{selectedList.length}</strong> 条知识修订单：
              {Object.entries(selectedOrders.reduce<Record<string, number>>((acc, o) => { acc[o.stage] = (acc[o.stage] || 0) + 1; return acc; }, {})).map(([st, cnt]) => (
                <span key={st} className="tag blue" style={{ marginLeft: 6 }}>{STAGE_LABEL[st as OrderStage]} × {cnt}</span>
              ))}
              <span className="card-sub" style={{ marginLeft: 8 }}>支持部分成功，失败项返回缺证据/越权/旧版本/状态冲突</span>
            </div>
            <div>
              <button className="primary" onClick={() => setBatchModal(true)}>确认批量推进</button>
              <button onClick={() => setSelected({})}>取消选择</button>
            </div>
          </div>
        )}

        {lastBatch && (
          <BatchResultPanel batch={lastBatch} orderMap={orderMap} onDismiss={() => setLastBatch(null)} />
        )}

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th className="list-select">
                  <input type="checkbox"
                    checked={!!page?.list.length && !!page.list.filter(o => canSelectOrder(o)).length && page.list.filter(o => canSelectOrder(o)).every(o => selected[o.id])}
                    onChange={toggleAll} />
                </th>
                <th>修订单号</th>
                <th>标题</th>
                <th>分类</th>
                <th>状态</th>
                <th>当前环节</th>
                <th>预警</th>
                <th>责任人</th>
                <th>下一处理人</th>
                <th>核验人/归档人</th>
                <th>截止</th>
                <th>证据</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {loading && <tr><td colSpan={13} className="empty">加载中…</td></tr>}
              {!loading && page?.list.length === 0 && <tr><td colSpan={13} className="empty"><div className="emoji">📭</div>暂无数据</td></tr>}
              {!loading && page?.list.map(o => {
                const merged = orderMap[o.id] || o;
                const operable = canSelectOrder(merged);
                return (
                  <tr key={merged.id} className={`${selected[merged.id] ? 'is-selected' : ''} ${!operable && merged.status !== 'SYNCED' && user ? 'row-disabled' : ''}`} style={{ opacity: !operable && merged.status !== 'SYNCED' && user ? 0.55 : 1 }}>
                    <td className="list-select">
                      <input type="checkbox" checked={!!selected[merged.id]} disabled={!operable}
                        title={!operable ? (merged.status === 'SYNCED' ? '已完成，无需推进' : `您的岗位【${ROLE_LABEL[user?.role as any]}】不能操作【${STAGE_LABEL[merged.stage]}】环节`) : ''}
                        onChange={() => toggleSel(merged.id, merged.version, merged)} />
                    </td>
                    <td><a href={`/orders/${merged.id}`} style={{ fontFamily: 'monospace', fontSize: 12 }}>{merged.orderNo}</a></td>
                    <td>
                      <div className="mini-cell" title={merged.title}>{merged.title}</div>
                      {merged.anomalyNote && <div style={{ fontSize: 11, color: '#9a3412', marginTop: 2 }}>⚠ {merged.anomalyNote}</div>}
                      {merged.lastFailureReason && <div style={{ fontSize: 11, color: '#991b1b', marginTop: 2 }}>❌ {REASON_LABEL[merged.lastFailureReason]}：{merged.lastFailureMessage?.slice(0, 40) || ''}</div>}
                    </td>
                    <td>{merged.knowledgeCategory || '-'}</td>
                    <td><span className={`tag status-${merged.status}`}>{STATUS_LABEL[merged.status]}</span></td>
                    <td><span className={`tag stage-${merged.stage}`}>{STAGE_LABEL[merged.stage]}</span>{operable && user ? <span className="tag green" style={{ marginLeft: 4, fontSize: 10 }}>可操作</span> : ''}</td>
                    <td><span className={`tag level-${merged.warningLevel}`}>{LEVEL_LABEL[merged.warningLevel]}</span></td>
                    <td>{merged.owner?.displayName || (users.find(u => u.id === merged.ownerId)?.displayName) || '-'}</td>
                    <td>
                      {merged.nextHandler?.displayName || (users.find(u => u.id === merged.nextHandlerId)?.displayName) || '-'}
                      {merged.nextHandlerId && <div style={{ fontSize: 10, color: '#6b7280' }}>{users.find(u => u.id === merged.nextHandlerId)?.role && ROLE_LABEL[(users.find(u => u.id === merged.nextHandlerId)!.role)]}</div>}
                    </td>
                    <td style={{ fontSize: 11 }}>
                      {merged.verifiedById && <div style={{ color: '#065f46' }}>核验：{users.find(u => u.id === merged.verifiedById)?.displayName?.slice(0, 6) || merged.verifiedById.slice(0, 6)}</div>}
                      {merged.archivedById && <div style={{ color: '#065f46' }}>归档：{users.find(u => u.id === merged.archivedById)?.displayName?.slice(0, 6) || merged.archivedById.slice(0, 6)}</div>}
                      {!merged.verifiedById && !merged.archivedById && <span style={{ color: '#9ca3af' }}>
                        {merged.stage === 'REGISTER' ? '（VERIFY环节由质检主管写入核验人）' :
                          merged.stage === 'VERIFY' ? '（本环节将写入核验人）' :
                            merged.stage === 'ARCHIVE' ? '（本环节将写入归档人）' : '-'}
                      </span>}
                    </td>
                    <td>{merged.deadline ? dayjs(merged.deadline).format('YYYY-MM-DD') : '-'}</td>
                    <td>{merged.hasEvidence || merged.evidences?.length ? <span className="tag green">✓ 已提交</span> : <span className="tag red">✗ 缺失</span>}</td>
                    <td>
                      <button className="sm" onClick={() => window.location.href = `/orders/${merged.id}`}>查看详情</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {page && page.total > 0 && (
          <div className="pagination">
            <div className="page-tip">第 {page.page} / {page.totalPages} 页，共 {page.total} 条</div>
            <div className="page">
              <button disabled={page.page <= 1} onClick={() => onPage(page.page - 1)}>上一页</button>
              {Array.from({ length: Math.min(5, page.totalPages) }, (_, i) => {
                const p = Math.max(1, Math.min(page.totalPages - 4, page.page - 2)) + i;
                return <button key={p} className={p === page.page ? 'primary' : ''} onClick={() => onPage(p)}>{p}</button>;
              })}
              <button disabled={page.page >= page.totalPages} onClick={() => onPage(page.page + 1)}>下一页</button>
            </div>
          </div>
        )}
      </div>

      {batchModal && (
        <Modal title={`批量推进 ${selectedList.length} 条知识修订单（按岗位权限过滤）`} onClose={() => !batchRunning && setBatchModal(false)}>
          <div className="banner info" style={{ marginBottom: 14 }}>
            <div>
              <strong>按岗位权限规则：</strong><br />
              • 登记 → 核验（客服坐席 CS_AGENT 操作，下一处理人默认 质检主管）<br />
              • 核验 → 归档（质检主管 QC_SUPERVISOR 操作，下一处理人默认 客服经理）<br />
              • 归档完成（客服经理 CS_MANAGER 操作，归档人自动写入 archivedBy）
            </div>
          </div>

          {selectedNextRole && nextHandlerCandidates.length > 0 && (
            <div className="banner success" style={{ marginBottom: 12 }}>
              <div>所选订单都在【{Object.keys(NEXT_STAGE_ROLE).find(k => NEXT_STAGE_ROLE[k] === selectedNextRole) && STAGE_LABEL[Object.keys(NEXT_STAGE_ROLE).find(k => NEXT_STAGE_ROLE[k] === selectedNextRole) as OrderStage]}】环节，下一处理人默认将分配给 <strong>{ROLE_LABEL[selectedNextRole]}</strong></div>
            </div>
          )}

          <label>统一备注（写入审计轨迹 detail / note）</label>
          <textarea value={unifiedNote} onChange={e => setUnifiedNote(e.target.value)} placeholder="例如：2026年6月第二批集中核查（资料齐全，证据完整）" />
          <label>下一处理人（仅显示目标岗位人员，后端强制校验岗位匹配）</label>
          <select value={nextHandler} onChange={e => setNextHandler(e.target.value)} disabled={!nextHandlerCandidates.length}>
            <option value="">按流程自动流转（后端按环节默认角色分配）</option>
            {nextHandlerCandidates.map(u => <option key={u.id} value={u.id}>⭐ {u.displayName} - {ROLE_LABEL[u.role]}（{selectedNextRole ? ROLE_LABEL[selectedNextRole] : u.role}）</option>)}
          </select>
          {selectedNextRole && (
            <div style={{ fontSize: 11, color: '#6b7280', marginTop: 4 }}>⭐ 仅显示下一目标岗位【{ROLE_LABEL[selectedNextRole]}】的在职人员（后端将二次校验岗位匹配）</div>
          )}
          {!selectedNextRole && selectedOrders.length > 0 && (
            <div style={{ fontSize: 11, color: '#991b1b', marginTop: 4 }}>⚠️ 所选订单跨多个环节，不支持统一指定下一处理人，请分别批量推进或留空由后端自动分配</div>
          )}
          <div style={{ marginTop: 12, fontSize: 12, color: '#6b7280' }}>
            提交后每条订单将：① REGISTER→只流转nextHandler / VERIFY→写verifiedBy / ARCHIVE→写archivedBy ② 更新nextHandlerId ③ 同步月底队列（状态/责任人/预警等级/截止时间）④ 写单条审计轨迹 + 批量汇总审计轨迹
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 16 }}>
            <button disabled={batchRunning} onClick={() => setBatchModal(false)}>取消</button>
            <button className="primary" disabled={batchRunning} onClick={runBatch}>
              {batchRunning ? '提交中（逐笔事务，失败条目写审计并返回原因）…' : `提交并推进 ${selectedList.length} 条`}
            </button>
          </div>
        </Modal>
      )}

      {showCreate && (
        <CreateOrderModal users={users} onClose={() => setShowCreate(false)} onCreated={() => { setShowCreate(false); loadList(); bumpTick(); }} />
      )}
    </div>
  );
}

function BatchResultPanel({ batch, orderMap, onDismiss }: { batch: BatchAdvanceResponse; orderMap: Record<string, KnowledgeOrder>; onDismiss: () => void }) {
  const failByReason = useMemo(() => {
    const m: Record<string, number> = {};
    batch.results.filter(r => !r.success).forEach(r => { const k = r.reason || 'OTHER'; m[k] = (m[k] || 0) + 1; });
    return m;
  }, [batch]);
  return (
    <div className={`banner ${batch.failed === 0 ? 'success' : 'warn'}`}>
      <div>
        <strong>批量推进结果（已同步回写列表 / 详情 / 统计 / 月底队列）</strong>：
        成功 <strong style={{ color: '#065f46' }}>{batch.success}</strong> 条 ·
        失败 <strong style={{ color: '#991b1b' }}>{batch.failed}</strong> 条
        {Object.keys(failByReason).length > 0 && (
          <span style={{ marginLeft: 12 }}>
            {Object.entries(failByReason).map(([k, v]) =>
              <span className="tag red" key={k} style={{ marginRight: 6 }}>{REASON_LABEL[k as keyof typeof REASON_LABEL] || k} {v}</span>
            )}
          </span>
        )}
      </div>
      <div>
        <a onClick={() => { (document.getElementById('__batch_detail') as any)?.scrollIntoView({ behavior: 'smooth' }); }} style={{ cursor: 'pointer', marginRight: 14 }}>查看明细 ↓</a>
        <button className="sm" onClick={onDismiss}>关闭</button>
      </div>
      <div id="__batch_detail" style={{ width: '100%', marginTop: 14, background: '#fff', padding: 14, borderRadius: 8, border: '1px solid var(--border)' }}>
        <div className="section-title">逐条结果（成功项已更新 verifiedBy / archivedBy / nextHandlerId / 月底队列）</div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>订单</th><th>结果</th><th>失败原因</th><th>信息</th><th>最新状态/环节</th><th>下一处理人</th></tr>
            </thead>
            <tbody>
              {batch.results.map((r: BatchItemResult, idx) => {
                const o = orderMap[r.id] || batch.updatedOrders.find(x => x.id === r.id);
                return (
                  <tr key={idx}>
                    <td><a href={`/orders/${r.id}`} style={{ fontFamily: 'monospace' }}>{o?.orderNo || r.id.slice(0, 8)}</a></td>
                    <td>{r.success ? <span className="tag green">成功</span> : <span className="tag red">失败</span>}</td>
                    <td>{r.reason ? <span className="tag red">{REASON_LABEL[r.reason]}</span> : '-'}</td>
                    <td style={{ fontSize: 12, color: r.success ? 'var(--text-light)' : '#991b1b' }}>{r.message || (r.success ? '已同步写回并更新月底队列' : '')}</td>
                    <td>
                      {r.status && STATUS_LABEL[r.status] ? <><span className={`tag status-${r.status}`}>{STATUS_LABEL[r.status]}</span>{r.stage && <span className={`tag stage-${r.stage}`} style={{ marginLeft: 4 }}>{STAGE_LABEL[r.stage]}</span>}</> : '-'}
                    </td>
                    <td>{r.nextHandlerId ? r.nextHandlerId.slice(0, 8) + '…' : (r.success && (!r.stage || r.status === 'SYNCED') ? <span className="tag green">已归档</span> : '-')}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function Modal({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }} onClick={onClose}>
      <div style={{ background: '#fff', borderRadius: 12, maxWidth: 640, width: '100%', maxHeight: '88vh', overflowY: 'auto', boxShadow: 'var(--shadow-lg)' }} onClick={e => e.stopPropagation()}>
        <div style={{ padding: '14px 20px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <strong>{title}</strong>
          <button className="sm" onClick={onClose}>✕</button>
        </div>
        <div style={{ padding: 20 }}>{children}</div>
      </div>
    </div>
  );
}

function CreateOrderModal({ users, onClose, onCreated }: { users: User[]; onClose: () => void; onCreated: () => void }) {
  const showToast = useAppStore(s => s.showToast);
  const user = useAppStore(s => s.user);
  const [form, setForm] = useState({
    orderNo: `2026-K-${String(Date.now()).slice(-6)}`,
    title: '',
    content: '',
    knowledgeCategory: '理赔管理',
    warningLevel: 'NORMAL' as const,
    deadline: dayjs().add(7, 'day').format('YYYY-MM-DD'),
    nextHandlerId: users.find(u => u.role === 'QC_SUPERVISOR')?.id || '',
    ownerId: user?.id || '',
    anomalyNote: '',
  });
  const [running, setRunning] = useState(false);

  const submit = async () => {
    if (!form.title || !form.content) return showToast('error', '请输入标题和内容');
    setRunning(true);
    try {
      const r = await api.orders.create(form);
      showToast('success', `知识修订单已登记（下一处理人：${users.find(u => u.id === r.nextHandlerId)?.displayName || '自动'}/月底队列已同步）`);
      onCreated();
    } catch (e: any) {
      showToast('error', e.message || '登记失败');
    } finally {
      setRunning(false);
    }
  };

  const set = (k: keyof typeof form, v: any) => setForm(s => ({ ...s, [k]: v }));
  return (
    <Modal title="📝 登记知识修订单（客服坐席/管理员）" onClose={onClose}>
      <div className="form-row">
        <div>
          <label>修订单号</label>
          <input value={form.orderNo} onChange={e => set('orderNo', e.target.value)} />
        </div>
        <div>
          <label>分类</label>
          <select value={form.knowledgeCategory} onChange={e => set('knowledgeCategory', e.target.value)}>
            <option>理赔管理</option><option>核保核赔</option><option>保全业务</option><option>产品规则</option><option>投诉处理</option><option>其他</option>
          </select>
        </div>
      </div>
      <label>标题</label>
      <input value={form.title} onChange={e => set('title', e.target.value)} placeholder="简要描述问题" />
      <label>详细内容</label>
      <textarea value={form.content} onChange={e => set('content', e.target.value)} placeholder="客户反馈、知识库描述、修正方案..." />
      <div className="form-row">
        <div>
          <label>预警等级</label>
          <select value={form.warningLevel} onChange={e => set('warningLevel', e.target.value)}>
            {Object.entries(LEVEL_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        <div>
          <label>截止时间（月底队列同步）</label>
          <input type="date" value={form.deadline} onChange={e => set('deadline', e.target.value)} />
        </div>
      </div>
      <div className="form-row">
        <div>
          <label>责任人</label>
          <select value={form.ownerId} onChange={e => set('ownerId', e.target.value)}>
            <option value="">未指派</option>
            {users.map(u => <option key={u.id} value={u.id}>{u.displayName} - {ROLE_LABEL[u.role]}</option>)}
          </select>
        </div>
        <div>
          <label>下一处理人（仅质检主管 QC_SUPERVISOR，后端强制校验）</label>
          <select value={form.nextHandlerId} onChange={e => set('nextHandlerId', e.target.value)}>
            <option value="">（后端自动按流程分配）</option>
            {users.filter(u => u.role === 'QC_SUPERVISOR' && u.active !== false).map(u => <option key={u.id} value={u.id}>⭐ {u.displayName} - {ROLE_LABEL[u.role]}</option>)}
          </select>
          <div style={{ fontSize: 11, color: '#6b7280', marginTop: 4 }}>登记环节下一处理人仅可指定质检主管，其他岗位将被后端拒绝</div>
        </div>
      </div>
      <label>异常说明（可选，将同步在列表和月底队列展示）</label>
      <textarea value={form.anomalyNote} onChange={e => set('anomalyNote', e.target.value)} placeholder="异常/备注信息将在列表上展示和月底队列中串联" />
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
        <button onClick={onClose}>取消</button>
        <button className="primary" disabled={running} onClick={submit}>{running ? '提交中…' : '提交登记（月底队列同步）'}</button>
      </div>
    </Modal>
  );
}
