import { useState, useEffect, useMemo } from 'react';
import { api } from '../utils/api.js';

const ROLE_MAP = {
  registrar: { name: '舆情处置登记员', color: 'badge-role-registrar' },
  auditor: { name: '舆情处置审核主管', color: 'badge-role-auditor' },
  reviewer: { name: '公关传播团队复核负责人', color: 'badge-role-reviewer' },
};

const SOURCE_PAGE_MAP: any = {
  list:           { name: '处置单列表', color: '#2563eb' },
  detail:         { name: '处置单详情', color: '#7c3aed' },
  month_end_queue:{ name: '月底集中队列', color: '#db2777' },
  clues:          { name: '舆情线索页', color: '#059669' },
  judgments:      { name: '研判分级页', color: '#d97706' },
};

const STATUS_TEXT = {
  draft: '草稿', submitted: '已提交', processing: '办理中',
  supplementing: '补正中', completed: '已完成', archived: '已归档', abnormal: '异常',
};

const CLUE_STATUS_TEXT = {
  pending: '待处理', assessing: '研判中', transferred: '已转办', closed: '已关闭',
};

const JUDGMENT_STATUS_TEXT = {
  pending: '待研判', confirmed: '已确认', rejected: '已驳回', escalated: '已升级',
};

const RISK_TEXT = { low: '低', medium: '中', high: '高', critical: '严重' };

const ACTION_RULES: any = {
  submit:             { role: 'registrar', from: ['draft'],                label: '提交处置单',       cls: 'btn-primary' },
  supplement:         { role: 'registrar', from: ['supplementing'],        label: '提交补正内容',     cls: 'btn-warning' },
  process:            { role: 'auditor',   from: ['submitted'],            label: '开始办理',         cls: 'btn-warning' },
  request_supplement: { role: 'auditor',   from: ['processing'],           label: '退回补正',         cls: '' },
  abnormal:           { role: 'auditor',   from: ['submitted','processing'], label: '标记异常',       cls: 'btn-danger' },
  complete:           { role: 'auditor',   from: ['processing'],           label: '完成办理',         cls: 'btn-success' },
  review:             { role: 'reviewer',  from: ['completed'],            label: '复核归档',         cls: 'btn-success' },
};

function getAvailableActions(role: string, status: string) {
  return Object.entries(ACTION_RULES).filter(([_, r]: any) => r.role === role && r.from.includes(status)).map(([key, r]) => ({ key, ...r }));
}

function StatusBadge({ status, type = 'form' }) {
  const map = type === 'clue' ? CLUE_STATUS_TEXT : (type === 'judgment' ? JUDGMENT_STATUS_TEXT : STATUS_TEXT);
  return <span className={`badge badge-${type}-${status || 'draft'}`}>{map[status] || status}</span>;
}

function RiskBadge({ level }) {
  return <span className={`badge badge-risk-${level || 'low'}`}>{RISK_TEXT[level] || level}</span>;
}

function formatDate(d) {
  if (!d) return '-';
  const dt = new Date(d);
  return dt.toLocaleString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
}

function Modal({ title, onClose, children, footer }) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h3>{title}</h3>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>
  );
}

function ConfirmDialog({ title, message, onConfirm, onCancel, confirmText = '确认', cancelText = '取消' }) {
  return (
    <Modal title={title} onClose={onCancel} footer={
      <>
        <button className="btn" onClick={onCancel}>{cancelText}</button>
        <button className="btn btn-primary" onClick={onConfirm}>{confirmText}</button>
      </>
    }>
      <p style={{ fontSize: '14px', color: '#374151' }}>{message}</p>
    </Modal>
  );
}

function App({ initialUser, onLogout }) {
  const user = initialUser || api.getUser();
  const [activeTab, setActiveTab] = useState('dashboard');
  const [toast, setToast] = useState(null);

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  };

  const role = user?.role;

  const navItems = useMemo(() => {
    const items = [{ key: 'dashboard', label: '📊 统计看板', roles: ['registrar', 'auditor', 'reviewer'] }];
    if (['registrar', 'auditor', 'reviewer'].includes(role)) {
      items.push({ key: 'clues', label: '🔍 舆情线索', roles: ['registrar', 'auditor', 'reviewer'] });
      items.push({ key: 'judgments', label: '⚠️ 研判分级', roles: ['auditor', 'reviewer', 'registrar'] });
      items.push({ key: 'forms', label: '📋 舆情处置单登记', roles: ['registrar', 'auditor', 'reviewer'] });
    }
    items.push({ key: 'month-end', label: '📅 月底集中队列', roles: ['registrar', 'auditor', 'reviewer'] });
    items.push({ key: 'audit', label: '📝 审计轨迹', roles: ['registrar', 'auditor', 'reviewer'] });
    return items.filter(i => i.roles.includes(role));
  }, [role]);

  return (
    <div className="app-container">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <h2>公关传播团队<br />舆情处置单系统</h2>
          <div className="subtitle">月底集中处理平台</div>
        </div>
        <div className="nav-section">业务菜单</div>
        {navItems.map(item => (
          <div
            key={item.key}
            className={`nav-item ${activeTab === item.key ? 'active' : ''}`}
            onClick={() => setActiveTab(item.key)}
          >
            {item.label}
          </div>
        ))}
      </aside>

      <main className="main-content">
        <div className="page-header">
          <h1>{navItems.find(n => n.key === activeTab)?.label}</h1>
          <div className="user-bar">
            <div className="user-info">
              <div className="user-avatar">{user?.real_name?.[0] || 'U'}</div>
              <div className="user-detail">
                <div className="user-name">{user?.real_name || user?.username}</div>
                <div className="user-role">
                  <span className={`badge ${ROLE_MAP[role]?.color}`}>{ROLE_MAP[role]?.name || role}</span>
                </div>
              </div>
            </div>
            <button className="btn btn-sm" onClick={onLogout}>退出登录</button>
          </div>
        </div>

        {toast && (
          <div className={`alert ${toast.type === 'success' ? 'alert-success' : 'alert-danger'}`} style={{ position: 'fixed', top: 20, right: 20, zIndex: 9999 }}>
            {toast.msg}
          </div>
        )}

        {activeTab === 'dashboard' && <Dashboard user={user} showToast={showToast} />}
        {activeTab === 'clues' && <CluesList user={user} showToast={showToast} />}
        {activeTab === 'judgments' && <JudgmentsList user={user} showToast={showToast} />}
        {activeTab === 'forms' && <FormsList user={user} showToast={showToast} />}
        {activeTab === 'month-end' && <MonthEndQueue user={user} showToast={showToast} />}
        {activeTab === 'audit' && <AuditTrailView user={user} />}
      </main>
    </div>
  );
}

function Dashboard({ user, showToast }) {
  const [stats, setStats] = useState({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.getStats().then(s => setStats(s)).finally(() => setLoading(false));
  }, []);

  if (loading) return <div>加载中...</div>;

  const cards = [
    { label: '处置单总数', value: stats.total_forms, cls: 'info' },
    { label: '草稿', value: stats.draft_count, cls: '' },
    { label: '已提交待办理', value: stats.submitted_count, cls: 'warning' },
    { label: '办理中', value: stats.processing_count, cls: '' },
    { label: '已完成待复核', value: stats.completed_count, cls: 'success' },
    { label: '已归档', value: stats.archived_count, cls: '' },
    { label: '异常处置单', value: stats.abnormal_count, cls: 'danger' },
    { label: '高风险', value: stats.high_risk_count, cls: 'danger' },
    { label: '严重风险', value: stats.critical_risk_count, cls: 'critical' },
    { label: '月底队列数', value: stats.month_end_queue_count, cls: 'info' },
    { label: '已超期未完成', value: stats.overdue_count, cls: 'danger' },
  ];

  return (
    <>
      <div className="stats-grid">
        {cards.map(c => (
          <div key={c.label} className={`stat-card ${c.cls}`}>
            <div className="stat-label">{c.label}</div>
            <div className="stat-value">{c.value || 0}</div>
          </div>
        ))}
      </div>

      <div className="card">
        <div className="detail-section-title">📋 角色操作说明</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16, marginTop: 16 }}>
          {[
            { role: '舆情处置登记员', ops: ['发起舆情线索', '创建处置单（草稿）', '提交处置单', '补正退回的处置单'] },
            { role: '舆情处置审核主管', ops: ['研判分级', '办理已提交的处置单', '要求补正', '标记异常', '完成处置'] },
            { role: '公关传播团队复核负责人', ops: ['复核已完成的处置单', '归档处置单', '批量归档', '查看月底队列'] },
          ].map(r => (
            <div key={r.role} style={{ padding: 16, background: '#f8fafc', borderRadius: 8 }}>
              <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 10 }}>{r.role}</div>
              <ul style={{ marginLeft: 18, fontSize: 13, color: '#4b5563' }}>
                {r.ops.map(o => <li key={o} style={{ padding: 3 }}>{o}</li>)}
              </ul>
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="detail-section-title">🔄 舆情处置单状态流转</div>
        <div className="processing-flow" style={{ marginTop: 16 }}>
          {['草稿', '已提交', '办理中', '已完成', '已归档'].map((s, i) => (
            <>
              <div className={`flow-step ${i === 4 ? 'done' : (i === 2 ? 'current' : 'done')}`}>{s}</div>
              {i < 4 && <div className="flow-arrow">→</div>}
            </>
          ))}
        </div>
        <div style={{ fontSize: 13, color: '#6b7280', marginTop: 12 }}>
          补充：办理中可退回至「补正中」状态，登记员补正完成后回到「已提交」；「已完成」状态由复核负责人归档。
        </div>
      </div>
    </>
  );
}

function CluesList({ user, showToast }) {
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [detail, setDetail] = useState(null);
  const [showCreate, setShowCreate] = useState(false);

  const load = () => {
    setLoading(true);
    api.listClues(statusFilter).then(r => setList(r.data)).finally(() => setLoading(false));
  };
  useEffect(load, [statusFilter]);

  return (
    <>
      <div className="filter-bar">
        <select value={statusFilter} onChange={e => { setStatusFilter(e.target.value); }}>
          <option value="">全部状态</option>
          {Object.entries(CLUE_STATUS_TEXT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <div className="spacer" />
        {user.role === 'registrar' && (
          <button className="btn btn-primary" onClick={() => setShowCreate(true)}>+ 新增舆情线索</button>
        )}
      </div>

      {loading ? <div>加载中...</div> : (
        <table className="data-table">
          <thead>
            <tr>
              <th>线索编号</th>
              <th>标题</th>
              <th>来源平台</th>
              <th>状态</th>
              <th>登记者</th>
              <th>登记时间</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {list.length === 0 && <tr><td colSpan={7} style={{ textAlign: 'center', padding: 40 }}>暂无数据</td></tr>}
            {list.map(c => (
              <tr key={c.id}>
                <td><code style={{ fontSize: 12, color: '#2563eb' }}>{c.clue_no}</code></td>
                <td style={{ maxWidth: 280 }}>{c.title}</td>
                <td>{c.source_platform}</td>
                <td><StatusBadge status={c.clue_status} type="clue" /></td>
                <td>{c.reported_by_name}</td>
                <td>{formatDate(c.reported_at)}</td>
                <td>
                  <span className="link-btn" onClick={() => api.getClue(c.id).then(setDetail)}>查看详情</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {detail && (
        <Modal title={`舆情线索详情 - ${detail.clue?.clue_no}`} onClose={() => setDetail(null)}>
          <div style={{ marginBottom: 20 }}>
            <div className="detail-section-title">线索信息</div>
            {[
              ['标题', detail.clue.title],
              ['编号', detail.clue.clue_no],
              ['来源平台', detail.clue.source_platform],
              ['源链接', detail.clue.source_url ? <a href={detail.clue.source_url} target="_blank" rel="noreferrer">{detail.clue.source_url}</a> : '-'],
              ['摘要', detail.clue.summary],
              ['状态', <StatusBadge status={detail.clue.clue_status} type="clue" />],
              ['登记者', detail.clue.reported_by_name],
              ['登记时间', formatDate(detail.clue.reported_at)],
            ].map(([k, v]) => (
              <div className="info-item" key={k}><div className="info-label">{k}</div><div className="info-value">{v || '-'}</div></div>
            ))}
          </div>

          {detail.judgments?.length > 0 && (
            <div style={{ marginBottom: 20 }}>
              <div className="detail-section-title">📎 关联研判分级 ({detail.judgments.length})</div>
              {detail.judgments.map(j => (
                <div key={j.id} style={{ padding: 12, border: '1px solid #e5e7eb', borderRadius: 6, marginBottom: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                    <code style={{ color: '#2563eb' }}>{j.judgment_no}</code>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <RiskBadge level={j.risk_level} />
                      <StatusBadge status={j.judgment_status} type="judgment" />
                    </div>
                  </div>
                  <div style={{ fontSize: 13, color: '#4b5563' }}>研判意见：{j.judgment_opinion}</div>
                  <div style={{ fontSize: 12, color: '#9ca3af', marginTop: 6 }}>{j.judged_by_name} · {formatDate(j.judged_at)}</div>
                </div>
              ))}
            </div>
          )}

          {detail.forms?.length > 0 && (
            <div>
              <div className="detail-section-title">📋 关联舆情处置单 ({detail.forms.length})</div>
              {detail.forms.map(f => (
                <div key={f.id} style={{ padding: 12, border: '1px solid #e5e7eb', borderRadius: 6, marginBottom: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                    <div>
                      <code style={{ color: '#2563eb' }}>{f.form_no}</code>
                      <span style={{ marginLeft: 10, fontSize: 14, fontWeight: 500 }}>{f.title}</span>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <RiskBadge level={f.risk_level} />
                      <StatusBadge status={f.disposal_status} />
                    </div>
                  </div>
                  <div style={{ fontSize: 12, color: '#6b7280' }}>
                    责任人：{f.responsible_person} · 截止：{formatDate(f.deadline)} · {f.is_month_end_queue ? '✅ 月底队列' : ''}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Modal>
      )}

      {showCreate && <CreateClueModal onClose={() => setShowCreate(false)} onSuccess={() => { setShowCreate(false); load(); showToast('线索创建成功'); }} />}
    </>
  );
}

function CreateClueModal({ onClose, onSuccess }) {
  const [form, setForm] = useState({ title: '', source_platform: '', source_url: '', summary: '' });
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    if (!form.title || !form.source_platform || !form.summary) return alert('请填写必填项');
    setLoading(true);
    try {
      await api.createClue(form);
      onSuccess();
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal title="新增舆情线索" onClose={onClose} footer={
      <>
        <button className="btn" onClick={onClose}>取消</button>
        <button className="btn btn-primary" onClick={submit} disabled={loading}>{loading ? '提交中...' : '提交登记'}</button>
      </>
    }>
      <div className="form-group">
        <label>标题 *</label>
        <input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="请输入线索标题" />
      </div>
      <div className="form-row">
        <div className="form-group">
          <label>来源平台 *</label>
          <input value={form.source_platform} onChange={e => setForm({ ...form, source_platform: e.target.value })} placeholder="如：微博/抖音/行业媒体" />
        </div>
        <div className="form-group">
          <label>源链接</label>
          <input value={form.source_url} onChange={e => setForm({ ...form, source_url: e.target.value })} placeholder="原文链接" />
        </div>
      </div>
      <div className="form-group">
        <label>内容摘要 *</label>
        <textarea value={form.summary} onChange={e => setForm({ ...form, summary: e.target.value })} placeholder="请描述舆情线索的核心内容和影响" />
      </div>
    </Modal>
  );
}

function JudgmentsList({ user, showToast }) {
  const [list, setList] = useState([]);
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [cluesForSelect, setCluesForSelect] = useState([]);

  const load = () => {
    setLoading(true);
    Promise.all([
      api.listJudgments(status),
      api.listClues(),
    ]).then(([r1, r2]) => {
      setList(r1.data);
      setCluesForSelect(r2.data);
    }).finally(() => setLoading(false));
  };
  useEffect(load, [status]);

  return (
    <>
      <div className="filter-bar">
        <select value={status} onChange={e => setStatus(e.target.value)}>
          <option value="">全部状态</option>
          {Object.entries(JUDGMENT_STATUS_TEXT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <div className="spacer" />
        {user.role === 'auditor' && (
          <button className="btn btn-primary" onClick={() => setShowCreate(true)}>+ 新增研判分级</button>
        )}
      </div>

      {loading ? <div>加载中...</div> : (
        <table className="data-table">
          <thead>
            <tr>
              <th>研判编号</th>
              <th>关联线索</th>
              <th>风险等级</th>
              <th>影响范围</th>
              <th>状态</th>
              <th>研判人</th>
              <th>研判时间</th>
            </tr>
          </thead>
          <tbody>
            {list.length === 0 && <tr><td colSpan={7} style={{ textAlign: 'center', padding: 40 }}>暂无研判数据</td></tr>}
            {list.map(j => (
              <tr key={j.id}>
                <td><code style={{ color: '#2563eb' }}>{j.judgment_no}</code></td>
                <td style={{ maxWidth: 200 }}>{j.clue_title || '-'}</td>
                <td><RiskBadge level={j.risk_level} /></td>
                <td style={{ maxWidth: 180 }}>{j.impact_scope}</td>
                <td><StatusBadge status={j.judgment_status} type="judgment" /></td>
                <td>{j.judged_by_name || '-'}</td>
                <td>{formatDate(j.judged_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {showCreate && <CreateJudgmentModal clues={cluesForSelect} onClose={() => setShowCreate(false)} onSuccess={() => { setShowCreate(false); load(); showToast('研判创建成功'); }} />}
    </>
  );
}

function CreateJudgmentModal({ clues, onClose, onSuccess }) {
  const [form, setForm] = useState({ clue_id: '', risk_level: 'medium', involved_department: '公关传播部', impact_scope: '', judgment_opinion: '' });
  const [loading, setLoading] = useState(false);
  const submit = async () => {
    if (!form.clue_id || !form.impact_scope || !form.judgment_opinion) return alert('请填写必填项');
    setLoading(true);
    try {
      await api.createJudgment({ ...form, clue_id: parseInt(form.clue_id) });
      onSuccess();
    } finally { setLoading(false); }
  };
  return (
    <Modal title="新增研判分级" onClose={onClose} footer={
      <>
        <button className="btn" onClick={onClose}>取消</button>
        <button className="btn btn-primary" onClick={submit} disabled={loading}>{loading ? '提交中...' : '确认研判'}</button>
      </>
    }>
      <div className="form-group">
        <label>关联舆情线索 *</label>
        <select value={form.clue_id} onChange={e => setForm({ ...form, clue_id: e.target.value })}>
          <option value="">请选择线索</option>
          {clues.map(c => <option key={c.id} value={c.id}>{c.clue_no} - {c.title.slice(0, 25)}</option>)}
        </select>
      </div>
      <div className="form-row">
        <div className="form-group">
          <label>风险等级 *</label>
          <select value={form.risk_level} onChange={e => setForm({ ...form, risk_level: e.target.value })}>
            <option value="low">低</option><option value="medium">中</option>
            <option value="high">高</option><option value="critical">严重</option>
          </select>
        </div>
        <div className="form-group">
          <label>涉及部门</label>
          <input value={form.involved_department} onChange={e => setForm({ ...form, involved_department: e.target.value })} />
        </div>
      </div>
      <div className="form-group">
        <label>影响范围 *</label>
        <textarea value={form.impact_scope} onChange={e => setForm({ ...form, impact_scope: e.target.value })} placeholder="如：覆盖5个平台，影响用户约50万" />
      </div>
      <div className="form-group">
        <label>研判意见 *</label>
        <textarea value={form.judgment_opinion} onChange={e => setForm({ ...form, judgment_opinion: e.target.value })} placeholder="处置建议和后续方案" />
      </div>
    </Modal>
  );
}

function FormsList({ user, showToast }) {
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [riskFilter, setRiskFilter] = useState('');
  const [queueFilter, setQueueFilter] = useState('');
  const [detail, setDetail] = useState(null);
  const [showCreate, setShowCreate] = useState(false);
  const [selected, setSelected] = useState([]);
  const [batchMsg, setBatchMsg] = useState('');
  const [confirm, setConfirm] = useState(null);
  const [processModal, setProcessModal] = useState(null);

  const load = () => {
    setLoading(true);
    api.listForms({ status: statusFilter, risk_level: riskFilter, month_end: queueFilter })
      .then(r => setList(r.data))
      .finally(() => setLoading(false));
  };
  useEffect(load, [statusFilter, riskFilter, queueFilter]);

  const toggleAll = () => {
    if (selected.length === list.length) setSelected([]);
    else setSelected(list.map(l => l.id));
  };

  const toggleOne = (id) => {
    setSelected(s => s.includes(id) ? s.filter(x => x !== id) : [...s, id]);
  };

  const doBatch = async (action, label) => {
    if (selected.length === 0) return alert('请先勾选处置单');
    setConfirm({
      title: `批量${label}`,
      message: `确认对选中的 ${selected.length} 个处置单执行「${label}」操作？`,
      onConfirm: async () => {
        setConfirm(null);
        try {
          const r = await api.batchForms({ form_ids: selected, action, remark: batchMsg });
          showToast(`成功 ${r.success} 个，失败 ${r.failed} 个`);
          setSelected([]);
          setBatchMsg('');
          load();
        } catch (e) { alert(e.message); }
      }
    });
  };

  return (
    <>
      <div className="card">
        <div className="filter-bar">
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
            <option value="">全部状态</option>
            {Object.entries(STATUS_TEXT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <select value={riskFilter} onChange={e => setRiskFilter(e.target.value)}>
            <option value="">全部风险</option>
            {Object.entries(RISK_TEXT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <select value={queueFilter} onChange={e => setQueueFilter(e.target.value)}>
            <option value="">全部</option>
            <option value="1">仅月底队列</option>
          </select>
          <div className="spacer" />
          {user.role === 'registrar' && (
            <button className="btn btn-primary" onClick={() => setShowCreate(true)}>+ 新登记处置单</button>
          )}
        </div>

        <div className="toolbar" style={{ padding: '8px 0', borderTop: '1px solid #e5e7eb', borderBottom: selected.length > 0 ? '1px solid #e5e7eb' : 'none' }}>
          {selected.length > 0 && (
            <>
              <span style={{ fontSize: 13, color: '#374151' }}>已选 {selected.length} 项</span>
              <input type="text" placeholder="批量备注（可选）" value={batchMsg} onChange={e => setBatchMsg(e.target.value)} style={{ padding: '6px 10px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, width: 200 }} />
              {user.role === 'registrar' && <button className="btn btn-sm" onClick={() => doBatch('batch_submit', '提交')}>批量提交</button>}
              {user.role === 'auditor' && <button className="btn btn-sm btn-warning" onClick={() => doBatch('batch_process', '进入办理')}>批量办理</button>}
              {user.role === 'reviewer' && <button className="btn btn-sm btn-success" onClick={() => doBatch('batch_archive', '归档')}>批量归档</button>}
              <button className="btn btn-sm" onClick={() => doBatch('mark_month_end', '加入月底队列')}>加入月底队列</button>
              <button className="btn btn-sm" onClick={() => setSelected([])}>取消选择</button>
            </>
          )}
        </div>

        {loading ? <div>加载中...</div> : (
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: 30 }}><input type="checkbox" className="checkbox" checked={selected.length === list.length && list.length > 0} onChange={toggleAll} /></th>
                <th>处置单编号</th>
                <th>标题</th>
                <th>风险等级</th>
                <th>责任人</th>
                <th>截止时间</th>
                <th>状态</th>
                <th>月底队列</th>
                <th>登记时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {list.length === 0 && <tr><td colSpan={10} style={{ textAlign: 'center', padding: 40 }}>暂无处置单</td></tr>}
              {list.map(f => {
                const overdue = new Date(f.deadline) < new Date() && !['archived', 'completed'].includes(f.disposal_status);
                return (
                  <tr key={f.id}>
                    <td><input type="checkbox" className="checkbox" checked={selected.includes(f.id)} onChange={() => toggleOne(f.id)} /></td>
                    <td><code style={{ color: '#2563eb' }}>{f.form_no}</code></td>
                    <td style={{ maxWidth: 240 }}>{f.title}</td>
                    <td><RiskBadge level={f.risk_level} /></td>
                    <td>{f.responsible_person}</td>
                    <td className={overdue ? 'overdue' : ''}>{formatDate(f.deadline)}</td>
                    <td><StatusBadge status={f.disposal_status} /></td>
                    <td>{f.is_month_end_queue ? '✅ 是' : '-'}</td>
                    <td>{formatDate(f.registered_at)}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <span className="link-btn" onClick={() => api.getForm(f.id).then(setDetail)}>详情</span>
                      <span style={{ margin: '0 6px', color: '#d1d5db' }}>|</span>
                      <span className="link-btn" onClick={() => setProcessModal(f)}>办理</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {detail && (
        <FormDetailView form={detail} user={user} onClose={() => setDetail(null)} onAction={(action, payload) => {
          setProcessModal({ ...detail.form, _action: action, _payload: payload });
          setDetail(null);
        }} onUpdate={() => { load(); api.getForm(detail.form.id).then(setDetail); }} showToast={showToast} />
      )}

      {showCreate && <CreateFormModal onClose={() => setShowCreate(false)} onSuccess={() => { setShowCreate(false); load(); showToast('处置单创建成功'); }} />}

      {processModal && (
        <ProcessFormModal
          form={processModal}
          user={user}
          onClose={() => setProcessModal(null)}
          onSuccess={() => { setProcessModal(null); load(); showToast('操作成功'); }}
        />
      )}

      {confirm && <ConfirmDialog {...confirm} onCancel={() => setConfirm(null)} />}
    </>
  );
}

function FormDetailView({ form, user, onClose, onAction, onUpdate, showToast }) {
  const f = form.form;
  const role = user.role;
  const clue = form.clue || {};
  const judgment = form.judgment || {};
  const attachments = form.attachments || [];
  const trails = form.audit_trails || [];
  const records = form.processing_records || [];
  const abnormals = form.abnormal_reasons || [];
  const remarks = form.audit_remarks || [];

  const roleActions = [];
  if (role === 'registrar' && f.disposal_status === 'draft') roleActions.push({ key: 'submit', label: '提交处置单', cls: 'btn-primary' });
  if (role === 'registrar' && f.disposal_status === 'supplementing') roleActions.push({ key: 'supplement', label: '提交补正内容', cls: 'btn-warning' });
  if (role === 'auditor' && f.disposal_status === 'submitted') roleActions.push({ key: 'process', label: '开始办理', cls: 'btn-warning' });
  if (role === 'auditor' && f.disposal_status === 'processing') {
    roleActions.push({ key: 'request_supplement', label: '退回补正', cls: '' });
    roleActions.push({ key: 'abnormal', label: '标记异常', cls: 'btn-danger' });
    roleActions.push({ key: 'complete', label: '完成办理', cls: 'btn-success' });
  }
  if (role === 'reviewer' && f.disposal_status === 'completed') roleActions.push({ key: 'review', label: '复核归档', cls: 'btn-success' });

  const splitAttachments = (list) => {
    const clueAtt = list.filter(a => a.related_type === 'clue');
    const judgmentAtt = list.filter(a => a.related_type === 'judgment');
    const formAtt = list.filter(a => a.related_type !== 'clue' && a.related_type !== 'judgment');
    return { clueAtt, judgmentAtt, formAtt };
  };
  const { clueAtt, judgmentAtt, formAtt } = splitAttachments(attachments);

  const renderAttachments = (list) => (
    list.length === 0 ? <div style={{ fontSize: 12, color: '#9ca3af' }}>暂无附件</div> :
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      {list.map(a => (
        <a key={a.id} className="attachment-tag" href={a.file_path || '#'} target="_blank" rel="noreferrer">
          📎 {a.file_name}
          {a.file_size ? ` (${(a.file_size / 1024).toFixed(1)} KB)` : ''}
        </a>
      ))}
    </div>
  );

  return (
    <Modal title={`舆情处置单详情 · ${f.form_no}`} onClose={onClose}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 18, flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <RiskBadge level={f.risk_level} />
          <StatusBadge status={f.disposal_status} />
          {f.is_month_end_queue && <span className="badge badge-status-submitted">月底集中队列</span>}
          <span style={{ fontSize: 12, color: '#64748b' }}>责任人：<strong>{f.responsible_person || '-'}</strong> · 截止：{formatDate(f.deadline)}</span>
        </div>
        {f.abnormal_reason && <span className="badge badge-status-abnormal">⚠️ {f.abnormal_reason}</span>}
      </div>

      <div className="detail-section-title">一、基础信息</div>
      <div className="info-grid">
        {[
          ['标题', f.title],
          ['处置单编号', f.form_no],
          ['风险等级', <RiskBadge level={f.risk_level} />],
          ['责任人', f.responsible_person],
          ['截止时间', formatDate(f.deadline)],
          ['处置计划', f.disposal_plan || '-'],
          ['处置结果', f.disposal_result || '-'],
          ['证据链接', f.evidence_links ? <a href={f.evidence_links} target="_blank" rel="noreferrer">{f.evidence_links}</a> : '-'],
          ['登记人', f.registered_by_name || '-'],
          ['登记时间', formatDate(f.registered_at)],
          ['办理人', f.processed_by_name || '-'],
          ['办理时间', formatDate(f.processed_at)],
          ['复核人', f.reviewed_by_name || '-'],
          ['复核时间', formatDate(f.reviewed_at)],
          ['归档时间', formatDate(f.archived_at)],
          ['异常简述', f.abnormal_reason || '-'],
        ].map(([k, v]) => (
          <div className="info-item" key={k}><div className="info-label">{k}</div><div className="info-value">{v}</div></div>
        ))}
      </div>

      <div className="detail-section-title">二、上一环节 · 舆情线索材料</div>
      {clue.id ? (
        <div className="sub-card">
          <div className="info-grid">
            {[
              ['线索编号', <code style={{ color: '#2563eb' }}>{clue.clue_no}</code>],
              ['标题', clue.title],
              ['来源平台', clue.source_platform || '-'],
              ['来源链接', clue.source_url ? <a href={clue.source_url} target="_blank" rel="noreferrer">{clue.source_url}</a> : '-'],
              ['线索状态', <StatusBadge status={clue.clue_status} />],
              ['登记时间', formatDate(clue.reported_at || clue.created_at)],
            ].map(([k, v]) => (
              <div className="info-item" key={k}><div className="info-label">{k}</div><div className="info-value">{v}</div></div>
            ))}
          </div>
          <div style={{ marginTop: 10 }}>
            <div style={{ fontSize: 12, color: '#475569', marginBottom: 4, fontWeight: 600 }}>线索摘要</div>
            <div style={{ fontSize: 13, color: '#1f2937', padding: 10, background: '#f8fafc', borderRadius: 6, border: '1px solid #e2e8f0' }}>
              {clue.summary || '-'}
            </div>
          </div>
          <div style={{ marginTop: 12 }}>
            <div style={{ fontSize: 12, color: '#475569', marginBottom: 4, fontWeight: 600 }}>线索附件</div>
            {renderAttachments(clueAtt)}
          </div>
        </div>
      ) : <div className="empty-row">此处置单暂未关联舆情线索</div>}

      <div className="detail-section-title">三、上一环节 · 研判分级意见</div>
      {judgment.id ? (
        <div className="sub-card">
          <div className="info-grid">
            {[
              ['研判编号', <code style={{ color: '#7c3aed' }}>{judgment.judgment_no}</code>],
              ['预警等级', <RiskBadge level={judgment.risk_level} />],
              ['研判状态', <StatusBadge status={judgment.judgment_status} />],
              ['涉及部门', judgment.involved_department || '-'],
              ['影响范围', judgment.impact_scope || '-'],
              ['研判时间', formatDate(judgment.judged_at)],
            ].map(([k, v]) => (
              <div className="info-item" key={k}><div className="info-label">{k}</div><div className="info-value">{v}</div></div>
            ))}
          </div>
          <div style={{ marginTop: 10 }}>
            <div style={{ fontSize: 12, color: '#475569', marginBottom: 4, fontWeight: 600 }}>研判意见</div>
            <div style={{ fontSize: 13, color: '#1f2937', padding: 10, background: '#faf5ff', borderRadius: 6, border: '1px solid #e9d5ff' }}>
              {judgment.judgment_opinion || '-'}
            </div>
          </div>
          <div style={{ marginTop: 12 }}>
            <div style={{ fontSize: 12, color: '#475569', marginBottom: 4, fontWeight: 600 }}>研判附件</div>
            {renderAttachments(judgmentAtt)}
          </div>
        </div>
      ) : <div className="empty-row">此处置单暂未关联研判分级</div>}

      <div className="detail-section-title">四、处置附件与证据</div>
      <div className="sub-card">
        {renderAttachments(formAtt)}
      </div>

      {abnormals.length > 0 && (
        <div>
          <div className="detail-section-title">五、异常原因记录</div>
          {abnormals.map(a => (
            <div key={a.id} className="sub-card sub-card-danger">
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, alignItems: 'center' }}>
                <span className="badge badge-status-abnormal">
                  {a.reason_type === 'timeout' ? '超时未完成' : a.reason_type === 'data_incomplete' ? '材料不全' : a.reason_type === 'policy_change' ? '政策变动' : a.reason_type === 'other' ? '其他' : a.reason_type}
                </span>
                <span style={{ fontSize: 12, color: '#6b7280' }}>{a.reported_by_name} · {formatDate(a.reported_at)}</span>
              </div>
              <div style={{ fontSize: 13, color: '#374151' }}>{a.reason_detail}</div>
              {a.resolution && <div style={{ marginTop: 6, fontSize: 12, color: '#059669' }}>✅ 处理：{a.resolution}</div>}
            </div>
          ))}
        </div>
      )}

      {remarks.length > 0 && (
        <div>
          <div className="detail-section-title">六、审计备注</div>
          <div className="sub-card">
            {remarks.map(r => (
              <div key={r.id} style={{ padding: 10, background: '#f8fafc', borderRadius: 6, marginBottom: 6, border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: 13, color: '#374151', marginBottom: 4 }}>{r.remark}</div>
                <div style={{ fontSize: 11, color: '#9ca3af' }}>—— {r.remarked_by_name} · {formatDate(r.remarked_at)}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {records.length > 0 && (
        <div>
          <div className="detail-section-title">七、处理记录</div>
          <div className="sub-card">
            {records.map(r => (
              <div key={r.id} style={{ padding: '10px 0', borderBottom: '1px solid #f3f4f6', display: 'flex', gap: 16, alignItems: 'center', fontSize: 13 }}>
                <span style={{ width: 150, flexShrink: 0, color: '#9ca3af' }}>{formatDate(r.processed_at)}</span>
                <strong style={{ width: 110, flexShrink: 0, color: '#1e293b' }}>{r.action}</strong>
                <span style={{ color: '#6b7280' }}>{r.processed_by_name}</span>
                {r.from_status && r.to_status && (
                  <span className="tag-list" style={{ marginLeft: 'auto' }}>
                    <StatusBadge status={r.from_status} /><span style={{ margin: '0 4px' }}>→</span><StatusBadge status={r.to_status} />
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {trails.length > 0 && (
        <div>
          <div className="detail-section-title">八、审计轨迹（全状态变更）</div>
          <div className="sub-card">
            <div className="audit-timeline">
              {trails.map(t => {
                const src = SOURCE_PAGE_MAP[t.source_page] || { name: t.source_page, color: '#6b7280' };
                return (
                  <div key={t.id} className="audit-item">
                    <div className="audit-time">{formatDate(t.created_at)}</div>
                    <div className="audit-user">
                      {t.operator_name}
                      <span className={`badge ${ROLE_MAP[t.operator_role]?.color}`} style={{ marginLeft: 8, fontSize: 10 }}>
                        {ROLE_MAP[t.operator_role]?.name || t.operator_role}
                      </span>
                      <span className="badge" style={{
                        marginLeft: 8,
                        fontSize: 10,
                        background: src.color + '15',
                        color: src.color,
                        border: `1px solid ${src.color}50`,
                      }}>
                        📍 {src.name}
                      </span>
                    </div>
                    <div className="audit-detail">
                      <span style={{ fontWeight: 600 }}>{t.operation}</span>
                      {t.status_from && t.status_to && (
                        <span style={{ marginLeft: 8 }}>
                          <StatusBadge status={t.status_from} />
                          <span style={{ margin: '0 6px' }}>→</span>
                          <StatusBadge status={t.status_to} />
                        </span>
                      )}
                    </div>
                    {t.remark && (
                      <div style={{
                        marginTop: 6,
                        padding: '8px 12px',
                        background: '#f8fafc',
                        borderRadius: 6,
                        fontSize: 12,
                        color: '#374151',
                        borderLeft: '3px solid #cbd5e1',
                      }}>
                        💬 <strong>操作备注：</strong>{t.remark}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {roleActions.length > 0 && (
        <div className="action-bar">
          <div style={{ fontSize: 12, color: '#64748b', marginRight: 'auto' }}>
            当前角色：<strong>{ROLE_MAP[role]?.name || role}</strong>，可执行操作：
          </div>
          {roleActions.map(a => (
            <button key={a.key} className={`btn ${a.cls}`} onClick={() => onAction(a.key)}>{a.label}</button>
          ))}
        </div>
      )}
    </Modal>
  );
}

function CreateFormModal({ onClose, onSuccess }) {
  const [clues, setClues] = useState([]);
  const [judgments, setJudgments] = useState([]);
  const [form, setForm] = useState({
    clue_id: '', judgment_id: '', title: '', risk_level: 'medium',
    responsible_person: '', deadline: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 16),
    disposal_plan: '', is_month_end_queue: 1
  });

  useEffect(() => {
    Promise.all([api.listClues('transferred'), api.listJudgments('confirmed')])
      .then(([r1, r2]) => { setClues(r1.data); setJudgments(r2.data); });
  }, []);

  const onClueChange = (cid) => {
    const c = clues.find(x => x.id == cid);
    setForm(f => ({ ...f, clue_id: cid, title: c?.title || f.title }));
  };

  const onJudgmentChange = (jid) => {
    const j = judgments.find(x => x.id == jid);
    if (j) {
      setForm(f => ({ ...f, judgment_id: jid, risk_level: j.risk_level, clue_id: j.clue_id }));
      const c = clues.find(x => x.id == j.clue_id);
      if (c) setForm(f => ({ ...f, title: c.title }));
    }
  };

  const submit = async () => {
    if (!form.title || !form.responsible_person || !form.deadline || !form.disposal_plan) return alert('请填写必填项');
    const payload = { ...form, clue_id: parseInt(form.clue_id) || 0, judgment_id: parseInt(form.judgment_id) || 0, is_month_end_queue: parseInt(form.is_month_end_queue) };
    await api.createForm(payload);
    onSuccess();
  };

  return (
    <Modal title="新登记舆情处置单" onClose={onClose} footer={
      <>
        <button className="btn" onClick={onClose}>取消</button>
        <button className="btn btn-primary" onClick={submit}>创建（草稿）</button>
      </>
    }>
      <div className="form-row">
        <div className="form-group">
          <label>关联研判分级</label>
          <select value={form.judgment_id} onChange={e => onJudgmentChange(e.target.value)}>
            <option value="">无（直接创建）</option>
            {judgments.map(j => <option key={j.id} value={j.id}>{j.judgment_no} [高] - {j.clue_title?.slice(0, 15)}</option>)}
          </select>
        </div>
        <div className="form-group">
          <label>关联舆情线索</label>
          <select value={form.clue_id} onChange={e => onClueChange(e.target.value)}>
            <option value="">无</option>
            {clues.map(c => <option key={c.id} value={c.id}>{c.clue_no} - {c.title.slice(0, 20)}</option>)}
          </select>
        </div>
      </div>
      <div className="form-group">
        <label>处置单标题 *</label>
        <input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} />
      </div>
      <div className="form-row">
        <div className="form-group">
          <label>风险等级 *</label>
          <select value={form.risk_level} onChange={e => setForm({ ...form, risk_level: e.target.value })}>
            <option value="low">低</option><option value="medium">中</option>
            <option value="high">高</option><option value="critical">严重</option>
          </select>
        </div>
        <div className="form-group">
          <label>责任人 *</label>
          <input value={form.responsible_person} onChange={e => setForm({ ...form, responsible_person: e.target.value })} placeholder="负责人姓名" />
        </div>
      </div>
      <div className="form-row">
        <div className="form-group">
          <label>截止时间 *</label>
          <input type="datetime-local" value={form.deadline} onChange={e => setForm({ ...form, deadline: e.target.value })} />
        </div>
        <div className="form-group">
          <label>是否纳入月底队列</label>
          <select value={form.is_month_end_queue} onChange={e => setForm({ ...form, is_month_end_queue: parseInt(e.target.value) })}>
            <option value={1}>是（月底集中处理）</option>
            <option value={0}>否</option>
          </select>
        </div>
      </div>
      <div className="form-group">
        <label>处置计划 *</label>
        <textarea value={form.disposal_plan} onChange={e => setForm({ ...form, disposal_plan: e.target.value })} placeholder="1. xxx；2. xxx；3. xxx" />
      </div>
    </Modal>
  );
}

function ProcessFormModal({ form, user, onClose, onSuccess, sourcePage = 'list' }) {
  const action = form._action || '';
  const [payload, setPayload] = useState({
    form_id: form.id, action: action, disposal_result: form.disposal_result || '',
    evidence_links: form.evidence_links || '', remark: '', abnormal_reason: '',
    reason_type: '', reason_detail: '', source_page: sourcePage
  });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setPayload(p => ({ ...p, action }));
  }, [action]);

  const titleMap = {
    submit: '提交处置单',
    supplement: '补正后重新提交',
    process: '开始办理此处置单',
    request_supplement: '退回并要求补正',
    abnormal: '标记为异常状态',
    complete: '完成办理（上传证据和结果）',
    review: '复核通过并归档',
  };

  const submit = async () => {
    if (!payload.action) return alert('请选择具体办理动作');
    if (payload.action === 'abnormal' && !payload.abnormal_reason && !payload.reason_detail) return alert('请填写异常原因');
    if (payload.action === 'complete' && !payload.disposal_result) return alert('请填写处置结果');
    if (payload.action === 'request_supplement' && !payload.remark) return alert('请填写补正要求备注');
    if (payload.action === 'supplement' && !payload.disposal_result) return alert('请填写补正内容');
    setLoading(true);
    try {
      await api.processForm(payload);
      onSuccess();
    } catch (e) { alert(e.message); } finally { setLoading(false); }
  };

  return (
    <Modal title={titleMap[action] || `办理：${form.form_no}`} onClose={onClose} footer={
      <>
        <button className="btn" onClick={onClose}>取消</button>
        <button className="btn btn-primary" onClick={submit} disabled={loading || !payload.action}>{loading ? '处理中...' : '确认'}</button>
      </>
    }>
      {!payload.action ? (
        <div style={{ padding: 20, textAlign: 'center', color: '#dc2626' }}>
          <div style={{ fontSize: 40, marginBottom: 12 }}>⚠️</div>
          <div><strong>缺少办理动作</strong></div>
          <div style={{ fontSize: 12, marginTop: 6, color: '#6b7280' }}>请从卡片办理下拉菜单选择具体操作，或从详情页角色按钮发起办理</div>
        </div>
      ) : (
        <>
          <div style={{ padding: 12, background: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: 6, marginBottom: 16 }}>
            <div style={{ fontSize: 13 }}>
              <strong>{form.title}</strong>
              <span style={{ marginLeft: 12 }} className="badge badge-status-submitted">{form.form_no}</span>
            </div>
            <div style={{ marginTop: 6, fontSize: 12, color: '#64748b' }}>
              风险：<RiskBadge level={form.risk_level} /> · 当前：<StatusBadge status={form.disposal_status} /> · 责任人：{form.responsible_person}
            </div>
          </div>

          {!['submit', 'process', 'review'].includes(action) && (
            <div className="form-group">
              <label>处置结果 / 补正内容 {action === 'complete' && '*'}{action === 'supplement' && '*'}</label>
              <textarea value={payload.disposal_result} onChange={e => setPayload({ ...payload, disposal_result: e.target.value })}
                placeholder={action === 'complete' ? '请详细说明处置结果' : '请输入补正或结果内容'} />
            </div>
          )}

      {['complete', 'abnormal'].includes(action) && (
        <div className="form-group">
          <label>证据链接</label>
          <input value={payload.evidence_links} onChange={e => setPayload({ ...payload, evidence_links: e.target.value })} placeholder="证据材料链接或附件说明" />
        </div>
      )}

      {action === 'abnormal' && (
        <>
          <div className="form-row">
            <div className="form-group">
              <label>异常类型 *</label>
              <select value={payload.reason_type} onChange={e => setPayload({ ...payload, reason_type: e.target.value })}>
                <option value="">请选择</option>
                <option value="timeout">超时未完成</option>
                <option value="data_incomplete">材料不全</option>
                <option value="policy_change">政策变动</option>
                <option value="other">其他原因</option>
              </select>
            </div>
            <div className="form-group">
              <label>简要异常说明 *</label>
              <input value={payload.abnormal_reason} onChange={e => setPayload({ ...payload, abnormal_reason: e.target.value })} placeholder="异常情况概述" />
            </div>
          </div>
          <div className="form-group">
            <label>异常详情 *</label>
            <textarea value={payload.reason_detail} onChange={e => setPayload({ ...payload, reason_detail: e.target.value })} placeholder="详细说明异常情况..." />
          </div>
        </>
      )}

      <div className="form-group">
        <label>备注 {action === 'request_supplement' && '*'}</label>
        <textarea value={payload.remark} onChange={e => setPayload({ ...payload, remark: e.target.value })}
          placeholder={action === 'request_supplement' ? '请详细说明需要补正的内容' : '操作备注（可选）'} />
      </div>
        </>
      )}
    </Modal>
  );
}

function MonthEndQueue({ user, showToast }) {
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [person, setPerson] = useState('');
  const [risk, setRisk] = useState('');
  const [detail, setDetail] = useState(null);
  const [processModal, setProcessModal] = useState(null);

  const load = () => {
    setLoading(true);
    api.getMonthEndQueue({ person, risk_level: risk }).then(r => setList(r.data)).finally(() => setLoading(false));
  };
  useEffect(load, [person, risk]);

  const grouped = useMemo(() => {
    const result = { overdue: [], today: [], week: [], future: [] };
    list.forEach(i => {
      if (i.is_overdue) result.overdue.push(i);
      else if (i.days_remaining <= 1) result.today.push(i);
      else if (i.days_remaining <= 7) result.week.push(i);
      else result.future.push(i);
    });
    return result;
  }, [list]);

  return (
    <>
      <div className="filter-bar">
        <input type="text" placeholder="按责任人搜索" value={person} onChange={e => setPerson(e.target.value)} />
        <select value={risk} onChange={e => setRisk(e.target.value)}>
          <option value="">全部风险等级</option>
          {Object.entries(RISK_TEXT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <div className="spacer" />
        <span style={{ fontSize: 13, color: '#6b7280' }}>共 {list.length} 个月底集中处理项</span>
      </div>

      {[
        { key: 'overdue', title: '🚨 已超期（需立即处理）', cls: 'danger', items: grouped.overdue },
        { key: 'today', title: '⏰ 今日/明日截止', cls: 'warning', items: grouped.today },
        { key: 'week', title: '📅 7天内到期', cls: 'info', items: grouped.week },
        { key: 'future', title: '📆 7天后到期', cls: '', items: grouped.future },
      ].map(group => group.items.length > 0 && (
        <div key={group.key} className="card" style={{ borderLeft: `4px solid ${group.cls === 'danger' ? '#dc2626' : group.cls === 'warning' ? '#f59e0b' : group.cls === 'info' ? '#2563eb' : '#e5e7eb'}` }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <div className="detail-section-title" style={{ border: 'none', display: 'flex', padding: 0, margin: 0 }}>{group.title}</div>
            <span className="badge badge-status-submitted">{group.items.length} 项</span>
          </div>
          {group.items.map(i => {
            const actions = getAvailableActions(user.role, i.disposal_status);
            return (
              <div key={i.form_id} className={`month-end-item ${i.is_overdue ? 'overdue' : ''}`}>
                <div className="month-end-header">
                  <div>
                    <code style={{ color: '#2563eb', fontSize: 12 }}>{i.form_no}</code>
                    <span className="month-end-title" style={{ marginLeft: 8 }}>{i.title}</span>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <RiskBadge level={i.risk_level} />
                    <StatusBadge status={i.disposal_status} />
                  </div>
                </div>
                <div className="month-end-meta">
                  <span>👤 责任人：{i.responsible_person}</span>
                  <span>⏱️ 截止：{formatDate(i.deadline)}</span>
                  <span className={i.is_overdue ? 'overdue' : ''}>
                    {i.is_overdue ? `已超期 ${-i.days_remaining} 天` : (i.days_remaining === 0 ? '今日截止' : `剩余 ${i.days_remaining} 天`)}
                  </span>
                  <span className="link-btn" onClick={() => api.getForm(i.form_id).then(setDetail)}>查看详情</span>
                  {actions.length > 0 && (
                    <>
                      <span style={{ margin: '0 4px', color: '#d1d5db' }}>|</span>
                      {actions.length === 1 ? (
                        <span className="link-btn" onClick={() => setProcessModal({
                          id: i.form_id,
                          form_no: i.form_no,
                          title: i.title,
                          risk_level: i.risk_level,
                          disposal_status: i.disposal_status,
                          responsible_person: i.responsible_person,
                          _action: actions[0].key,
                        })}>{actions[0].label}</span>
                      ) : (
                        <span className="link-btn" onClick={(e) => {
                          const menu = document.createElement('div');
                          menu.style.cssText = 'position:absolute;z-index:1000;background:#fff;border:1px solid #e5e7eb;border-radius:6px;box-shadow:0 4px 12px rgba(0,0,0,0.1);padding:4px;';
                          actions.forEach(a => {
                            const btn = document.createElement('div');
                            btn.textContent = a.label;
                            btn.style.cssText = 'padding:6px 12px;cursor:pointer;font-size:13px;border-radius:4px;';
                            btn.onmouseenter = () => btn.style.background = '#f3f4f6';
                            btn.onmouseleave = () => btn.style.background = 'transparent';
                            btn.onclick = () => {
                              document.body.removeChild(menu);
                              setProcessModal({
                                id: i.form_id,
                                form_no: i.form_no,
                                title: i.title,
                                risk_level: i.risk_level,
                                disposal_status: i.disposal_status,
                                responsible_person: i.responsible_person,
                                _action: a.key,
                              });
                            };
                            menu.appendChild(btn);
                          });
                          const rect = (e.target as HTMLElement).getBoundingClientRect();
                          menu.style.left = rect.left + 'px';
                          menu.style.top = (rect.bottom + 4) + 'px';
                          document.body.appendChild(menu);
                          const close = (ev: MouseEvent) => {
                            if (!menu.contains(ev.target as Node)) {
                              document.body.removeChild(menu);
                              document.removeEventListener('click', close);
                            }
                          };
                          setTimeout(() => document.addEventListener('click', close), 0);
                        }}>办理 ▾</span>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ))}

      {Object.values(grouped).every(g => g.length === 0) && !loading && (
        <div className="card">
          <div className="empty-state">
            <div className="empty-state-icon">🎉</div>
            <div>月底集中队列为空！所有工作已完成</div>
          </div>
        </div>
      )}

      {detail && (
        <FormDetailView
          form={detail}
          user={user}
          onClose={() => setDetail(null)}
          onAction={(action, payload) => {
            setProcessModal({ ...detail.form, _action: action, _payload: payload });
          }}
          onUpdate={() => { load(); api.getForm(detail.form.id).then(setDetail); }}
          showToast={showToast}
        />
      )}

      {processModal && (
        <ProcessFormModal
          form={processModal}
          user={user}
          sourcePage="month_end_queue"
          onClose={() => setProcessModal(null)}
          onSuccess={() => {
            setProcessModal(null);
            load();
            if (detail) {
              api.getForm(detail.form.id).then(setDetail);
            }
            showToast('操作成功');
          }}
        />
      )}
    </>
  );
}

function AuditTrailView({ user }) {
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [formId, setFormId] = useState('');

  const load = () => {
    setLoading(true);
    api.listAuditTrails(formId).then(r => setList(r.data)).finally(() => setLoading(false));
  };
  useEffect(load, [formId]);

  return (
    <>
      <div className="filter-bar">
        <input type="text" placeholder="按处置单ID搜索（可选）" value={formId} onChange={e => setFormId(e.target.value)} />
        <button className="btn btn-sm" onClick={load}>刷新</button>
        <div className="spacer" />
        <span style={{ fontSize: 13, color: '#6b7280' }}>显示最近 {list.length} 条审计记录</span>
      </div>

      <div className="card">
        {loading ? <div>加载中...</div> : (
          list.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-icon">📭</div>
              <div>暂无审计轨迹记录</div>
            </div>
          ) : (
            <div className="audit-timeline">
              {list.map(t => {
                const src = SOURCE_PAGE_MAP[t.source_page] || { name: t.source_page, color: '#6b7280' };
                return (
                  <div key={t.id} className="audit-item">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                      <div style={{ flex: 1 }}>
                        <div className="audit-time">{formatDate(t.created_at)}</div>
                        <div className="audit-user">
                          {t.operator_name}
                          {t.operator_role && (
                            <span className={`badge ${ROLE_MAP[t.operator_role]?.color}`} style={{ marginLeft: 8, fontSize: 10 }}>
                              {ROLE_MAP[t.operator_role]?.name || t.operator_role}
                            </span>
                          )}
                          <span className="badge" style={{
                            marginLeft: 8,
                            fontSize: 10,
                            background: src.color + '15',
                            color: src.color,
                            border: `1px solid ${src.color}50`,
                          }}>
                            📍 {src.name}
                          </span>
                        </div>
                        <div className="audit-detail" style={{ marginTop: 4 }}>
                          <span className="badge badge-status-submitted" style={{ fontSize: 11 }}>{t.related_type}</span>
                          <span style={{ marginLeft: 6, fontWeight: 600 }}>
                            {t.operation}
                          </span>
                          {t.status_from && t.status_to && (
                            <span style={{ marginLeft: 8 }}>
                              <StatusBadge status={t.status_from} />
                              <span style={{ margin: '0 6px' }}>→</span>
                              <StatusBadge status={t.status_to} />
                            </span>
                          )}
                          {t.old_value && t.new_value && (
                            <span style={{ marginLeft: 8, fontSize: 12, color: '#6b7280' }}>
                              [{t.old_value} → {t.new_value}]
                            </span>
                          )}
                        </div>
                        {t.remark && (
                          <div style={{
                            marginTop: 8,
                            padding: '8px 12px',
                            background: '#f8fafc',
                            borderRadius: 6,
                            fontSize: 12,
                            color: '#374151',
                            borderLeft: '3px solid #cbd5e1',
                          }}>
                            💬 <strong>操作备注：</strong>{t.remark}
                          </div>
                        )}
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        {t.form_id > 0 && (
                          <div style={{ fontSize: 12, color: '#2563eb', marginBottom: 4 }}>处置单 #{t.form_id}</div>
                        )}
                        <div style={{ fontSize: 11, color: '#9ca3af' }}>关联 {t.related_type} #{t.related_id}</div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        )}
      </div>
    </>
  );
}

export default function AppWrapper({ onLogout }) {
  const [user, setUser] = useState(() => api.getUser());

  if (!user) {
    return null;
  }

  return <App initialUser={user} onLogout={() => { api.clearAuth(); setUser(null); onLogout?.(); }} />;
}
