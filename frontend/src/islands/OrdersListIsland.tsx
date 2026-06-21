import { useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import { useAppStore } from '../lib/store';
import {
  STATUS_LABEL, STAGE_LABEL, LEVEL_LABEL, REASON_LABEL, ROLE_LABEL,
  type KnowledgeOrder, type OrderPage, type BatchAdvanceResponse, type BatchItemResult, type User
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

  const toggleSel = (id: string, version: number) => {
    setSelected(prev => {
      const n = { ...prev };
      if (n[id]) delete n[id];
      else n[id] = version;
      return n;
    });
  };

  const toggleAll = () => {
    if (!page) return;
    const all = page.list.every(o => selected[o.id]);
    if (all) setSelected({});
    else {
      const n: Record<string, number> = {};
      page.list.forEach(o => { n[o.id] = o.version; });
      setSelected(n);
    }
  };

  const selectedList = Object.entries(selected);

  const runBatch = async () => {
    if (!selectedList.length) return showToast('error', '请至少选择一条知识修订单');
    setBatchRunning(true);
    try {
      const items = selectedList.map(([id, version]) => ({ id, version, nextHandlerId: nextHandler || undefined }));
      const r = await api.orders.batchAdvance({ items, unifiedNote }) as BatchAdvanceResponse;
      setLastBatch(r);
      // 批量结果回写：更新订单缓存
      r.updatedOrders.forEach(o => useAppStore.getState().upsertOrder(o));
      // 刷新列表保持同口径
      await loadList();
      setBatchModal(false);
      bumpTick();
      showToast(r.failed === 0 ? 'success' : 'info',
        `批量推进完成：成功 ${r.success} 条，失败 ${r.failed} 条`);
    } catch (e: any) {
      showToast('error', e.message || '批量推进失败');
    } finally {
      setBatchRunning(false);
    }
  };

  return (
    <div>
      <div className="card">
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

        <div className="toolbar">
          <h3 className="card-title" style={{ margin: 0, flex: 1 }}>
            知识修订单列表
            <span className="card-sub">共 {page?.total ?? 0} 条 · 与详情/统计口径对齐</span>
          </h3>
          <button className="primary" onClick={() => setShowCreate(true)}>➕ 新建登记</button>
          <button disabled={!selectedList.length} onClick={() => setBatchModal(true)}>
            🧭 批量推进 <span className="badge-n">{selectedList.length}</span>
          </button>
          <button onClick={loadList}>🔄 刷新</button>
        </div>

        {selectedList.length > 0 && (
          <div className="selected-bar">
            <div>已选择 <strong>{selectedList.length}</strong> 条知识修订单。<span className="card-sub">批量推进时支持部分成功，失败项将返回：缺证据 / 越权 / 旧版本 / 状态冲突</span></div>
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
                    checked={!!page?.list.length && page.list.every(o => selected[o.id])}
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
                <th>截止</th>
                <th>证据</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {loading && <tr><td colSpan={12} className="empty">加载中…</td></tr>}
              {!loading && page?.list.length === 0 && <tr><td colSpan={12} className="empty"><div className="emoji">📭</div>暂无数据</td></tr>}
              {!loading && page?.list.map(o => {
                const merged = orderMap[o.id] || o;
                return (
                  <tr key={merged.id} className={selected[merged.id] ? 'is-selected' : ''}>
                    <td className="list-select">
                      <input type="checkbox" checked={!!selected[merged.id]}
                        onChange={() => toggleSel(merged.id, merged.version)} />
                    </td>
                    <td><a href={`/orders/${merged.id}`} style={{ fontFamily: 'monospace', fontSize: 12 }}>{merged.orderNo}</a></td>
                    <td>
                      <div className="mini-cell" title={merged.title}>{merged.title}</div>
                      {merged.anomalyNote && <div style={{ fontSize: 11, color: '#9a3412', marginTop: 2 }}>⚠ {merged.anomalyNote}</div>}
                    </td>
                    <td>{merged.knowledgeCategory || '-'}</td>
                    <td><span className={`tag status-${merged.status}`}>{STATUS_LABEL[merged.status]}</span></td>
                    <td><span className={`tag stage-${merged.stage}`}>{STAGE_LABEL[merged.stage]}</span></td>
                    <td><span className={`tag level-${merged.warningLevel}`}>{LEVEL_LABEL[merged.warningLevel]}</span></td>
                    <td>{merged.owner?.displayName || (users.find(u => u.id === merged.ownerId)?.displayName) || '-'}</td>
                    <td>{merged.nextHandler?.displayName || (users.find(u => u.id === merged.nextHandlerId)?.displayName) || '-'}</td>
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
        <Modal title={`批量推进 ${selectedList.length} 条知识修订单`} onClose={() => !batchRunning && setBatchModal(false)}>
          <label>统一备注（写入审计轨迹）</label>
          <textarea value={unifiedNote} onChange={e => setUnifiedNote(e.target.value)} placeholder="例如：2026年6月第二批集中核查" />
          <label>下一处理人（可选，客服坐席选质检主管，质检主管选客服经理；若留空则按流程自动流转）</label>
          <select value={nextHandler} onChange={e => setNextHandler(e.target.value)}>
            <option value="">按流程自动流转</option>
            {users.map(u => <option key={u.id} value={u.id}>{u.displayName} - {ROLE_LABEL[u.role]}</option>)}
          </select>
          <div className="banner info" style={{ marginTop: 14 }}>
            <div>
              <strong>批量推进权限规则：</strong><br />
              • 登记 → 核验（客服坐席 → 质检主管）<br />
              • 核验 → 归档（质检主管 → 客服经理）<br />
              • 归档完成（客服经理操作，其他人越权将被拦截）
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 16 }}>
            <button disabled={batchRunning} onClick={() => setBatchModal(false)}>取消</button>
            <button className="primary" disabled={batchRunning} onClick={runBatch}>
              {batchRunning ? '提交中…' : `提交并推进 ${selectedList.length} 条`}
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
        <strong>批量推进结果（实时回写列表/详情/统计）</strong>：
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
        <div className="section-title">逐条结果（成功项已同步更新列表 & 详情状态）</div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>订单</th><th>结果</th><th>失败原因</th><th>信息</th><th>最新状态</th><th>下一处理人</th></tr>
            </thead>
            <tbody>
              {batch.results.map((r: BatchItemResult, idx) => {
                const o = orderMap[r.id] || batch.updatedOrders.find(x => x.id === r.id);
                return (
                  <tr key={idx}>
                    <td><a href={`/orders/${r.id}`} style={{ fontFamily: 'monospace' }}>{o?.orderNo || r.id.slice(0, 8)}</a></td>
                    <td>{r.success ? <span className="tag green">成功</span> : <span className="tag red">失败</span>}</td>
                    <td>{r.reason ? <span className="tag red">{REASON_LABEL[r.reason]}</span> : '-'}</td>
                    <td style={{ fontSize: 12, color: r.success ? 'var(--text-light)' : '#991b1b' }}>{r.message || (r.success ? '已同步写回' : '')}</td>
                    <td>{r.status && STATUS_LABEL[r.status] ? <span className={`tag status-${r.status}`}>{STATUS_LABEL[r.status]}</span> : '-'}</td>
                    <td>{r.nextHandlerId ? r.nextHandlerId.slice(0, 8) + '…' : '-'}</td>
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
      await api.orders.create(form);
      showToast('success', '知识修订单已登记，下一处理人已同步写回');
      onCreated();
    } catch (e: any) {
      showToast('error', e.message || '登记失败');
    } finally {
      setRunning(false);
    }
  };

  const set = (k: keyof typeof form, v: any) => setForm(s => ({ ...s, [k]: v }));
  return (
    <Modal title="📝 登记知识修订单（客服坐席）" onClose={onClose}>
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
          <label>截止时间</label>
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
          <label>下一处理人（质检主管）</label>
          <select value={form.nextHandlerId} onChange={e => set('nextHandlerId', e.target.value)}>
            <option value="">自动</option>
            {users.map(u => <option key={u.id} value={u.id}>{u.displayName} - {ROLE_LABEL[u.role]}</option>)}
          </select>
        </div>
      </div>
      <label>异常说明（可选）</label>
      <textarea value={form.anomalyNote} onChange={e => set('anomalyNote', e.target.value)} placeholder="异常/备注信息将在列表上展示" />
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
        <button onClick={onClose}>取消</button>
        <button className="primary" disabled={running} onClick={submit}>{running ? '提交中…' : '提交登记'}</button>
      </div>
    </Modal>
  );
}
