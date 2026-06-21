'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { api, auth, STATUS_LABEL, STATUS_COLOR, ROLE_LABEL, FIELD_LABEL, detectMissingFields } from '@/lib/api';
import ActionModal from '@/components/ActionModal';

function CreateModal({ open, onClose, onSuccess }) {
  const [form, setForm] = useState({
    reader_card_no: '', reader_name: '', book_isbn: '', book_title: '',
    borrow_date: '', due_date: '', return_date: '',
    overdue_days: '', overdue_fee: '', overdue_fee_paid_proof: '',
    evidence: '', exception_reason: '', remark: '',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (open) {
      setForm({
        reader_card_no: '', reader_name: '', book_isbn: '', book_title: '',
        borrow_date: '', due_date: '', return_date: '',
        overdue_days: '', overdue_fee: '', overdue_fee_paid_proof: '',
        evidence: '', exception_reason: '', remark: '',
      });
      setError(''); setResult(null);
    }
  }, [open]);

  if (!open) return null;

  const missing = detectMissingFields(form);
  const missingSet = new Set(missing);
  const isMissing = (k) => missingSet.has(k);

  const submit = async () => {
    setError(''); setLoading(true); setResult(null);
    try {
      const payload = { ...form };
      if (payload.overdue_days === '') delete payload.overdue_days;
      else payload.overdue_days = Number(payload.overdue_days);
      if (payload.overdue_fee === '') delete payload.overdue_fee;
      else payload.overdue_fee = Number(payload.overdue_fee);
      if (payload.return_date === '') delete payload.return_date;
      if (payload.overdue_fee_paid_proof === '') delete payload.overdue_fee_paid_proof;
      if (payload.evidence === '') delete payload.evidence;
      if (payload.exception_reason === '') delete payload.exception_reason;
      if (payload.remark === '') delete payload.remark;
      const res = await api.createRecord(payload);
      setResult(res);
      if (!res.intercepted) {
        setTimeout(() => { onSuccess && onSuccess(); onClose(); }, 1200);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const closeAndRefresh = () => { onSuccess && onSuccess(); onClose(); };
  const upd = (k, v) => setForm(prev => ({ ...prev, [k]: v }));

  const fieldClass = (k) => `input ${isMissing(k) ? 'border-amber-400 bg-amber-50/60 focus:border-amber-500 focus:ring-amber-200' : ''}`;
  const labelClass = (k) => `label ${isMissing(k) ? 'text-amber-700 font-semibold' : ''}`;
  const reqMark = (k) => isMissing(k) ? <span className="ml-1 text-amber-600 font-bold">⚠缺</span> : <span className="ml-1 text-rose-500">*</span>;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" style={{ maxWidth: 880 }} onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h3 className="font-bold text-slate-800">借阅记录登记（借阅登记员）</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-2xl leading-none">×</button>
        </div>
        <div className="modal-body">
          {error && <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg p-2.5 mb-4">{error}</div>}
          {result && result.intercepted && (
            <div className="mb-4 p-3 rounded-lg border border-amber-400 bg-amber-50">
              <div className="text-sm font-bold text-amber-800 mb-1">⚠️ 历史追溯拦截：检测到重复补录/覆盖写入</div>
              <div className="text-xs text-amber-700 mb-2">{result.intercept_reason}</div>
              <div className="text-xs text-amber-700">借阅记录ID <code className="bg-amber-100 px-1 rounded">{result.borrow_record_id}</code> 已停在原队列 pending_registration，不会覆盖历史记录 <Link href={`/dashboard/borrow-records/${result.historical_borrow_record_id}`} className="underline font-semibold">{result.historical_borrow_record_id}</Link></div>
              <div className="mt-2 text-xs text-amber-700">完整拦截原因可在 <Link href="/dashboard/trace" className="underline font-semibold">历史追溯入口</Link> 按借阅记录ID或三要素查询</div>
            </div>
          )}
          {result && !result.intercepted && (
            <div className="mb-4 p-3 rounded-lg border border-green-400 bg-green-50 text-sm text-green-800">
              ✅ 借阅记录登记成功（ID: <code className="bg-green-100 px-1 rounded">{result.borrow_record_id}</code>，状态: <strong>{result.status}</strong>
              {result.info_incomplete && <span className="ml-2 text-amber-700">· 信息不齐，已停在原队列 pending_registration</span>}）
            </div>
          )}

          {missing.length > 0 && (
            <div className="mb-4 p-3 rounded-lg border-2 border-amber-400 bg-amber-50">
              <div className="text-sm font-bold text-amber-800 mb-1.5">⚠️ 仍缺 {missing.length} 项 → 登记后借阅记录将停在原队列（pending_registration），不进入下一流程</div>
              <div className="flex flex-wrap gap-1.5">
                {missing.map(k => (
                  <span key={k} className="px-2 py-0.5 rounded text-xs bg-amber-100 text-amber-800 border border-amber-300 font-semibold">
                    缺：{FIELD_LABEL[k] || k}
                  </span>
                ))}
              </div>
            </div>
          )}
          {missing.length === 0 && (
            <div className="mb-4 p-3 rounded-lg border-2 border-green-400 bg-green-50 text-sm text-green-800 font-semibold">
              ✅ 信息齐全，登记后状态将流转为 registered（已登记）
            </div>
          )}

          <div className="field-grid">
            <div><label className={labelClass('reader_card_no')}>读者证号{reqMark('reader_card_no')}</label><input className={fieldClass('reader_card_no')} placeholder="如 C2024001" value={form.reader_card_no} onChange={e => upd('reader_card_no', e.target.value)} /></div>
            <div><label className={labelClass('reader_name')}>读者姓名{reqMark('reader_name')}</label><input className={fieldClass('reader_name')} placeholder="如 刘小明" value={form.reader_name} onChange={e => upd('reader_name', e.target.value)} /></div>
            <div><label className={labelClass('book_isbn')}>图书ISBN{reqMark('book_isbn')}</label><input className={fieldClass('book_isbn')} placeholder="如 978711100001" value={form.book_isbn} onChange={e => upd('book_isbn', e.target.value)} /></div>
            <div><label className={labelClass('book_title')}>图书题名{reqMark('book_title')}</label><input className={fieldClass('book_title')} placeholder="如 Go语言编程" value={form.book_title} onChange={e => upd('book_title', e.target.value)} /></div>
            <div><label className={labelClass('borrow_date')}>借阅日期{reqMark('borrow_date')}</label><input type="date" className={fieldClass('borrow_date')} value={form.borrow_date} onChange={e => upd('borrow_date', e.target.value)} /></div>
            <div><label className={labelClass('due_date')}>应还日期{reqMark('due_date')}</label><input type="date" className={fieldClass('due_date')} value={form.due_date} onChange={e => upd('due_date', e.target.value)} /></div>
            <div><label className={labelClass('return_date')}>实际归还日期{reqMark('return_date')}</label><input type="date" className={fieldClass('return_date')} value={form.return_date} onChange={e => upd('return_date', e.target.value)} /></div>
            <div><label className="label">逾期天数</label><input type="number" className="input" placeholder="如 8（>0 时需填逾期费用与缴费凭证）" value={form.overdue_days} onChange={e => upd('overdue_days', e.target.value)} /></div>
            <div><label className={labelClass('overdue_fee')}>逾期费用（元）{Number(form.overdue_days) > 0 ? reqMark('overdue_fee') : ''}</label><input type="number" step="0.01" className={fieldClass('overdue_fee')} placeholder="如 4.00" value={form.overdue_fee} onChange={e => upd('overdue_fee', e.target.value)} /></div>
            <div><label className={labelClass('overdue_fee_paid_proof')}>逾期缴费凭证{Number(form.overdue_days) > 0 ? reqMark('overdue_fee_paid_proof') : ''}</label><input className={fieldClass('overdue_fee_paid_proof')} placeholder="如：缴费凭证_br007.png / 收据号 S202606001" value={form.overdue_fee_paid_proof} onChange={e => upd('overdue_fee_paid_proof', e.target.value)} /></div>
            <div className="full"><label className="label">证据（文件名/说明，同步写入审计轨迹）</label><input className="input" placeholder="如：归还确认单.jpg / 借阅登记扫描件.pdf" value={form.evidence} onChange={e => upd('evidence', e.target.value)} /></div>
            <div className="full"><label className="label">异常原因（可选）</label><textarea className="textarea" placeholder="若无异常请留空" value={form.exception_reason} onChange={e => upd('exception_reason', e.target.value)} /></div>
            <div className="full"><label className="label">备注</label><textarea className="textarea" value={form.remark} onChange={e => upd('remark', e.target.value)} /></div>
          </div>

          <div className="mt-4 bg-blue-50 border border-blue-200 rounded-lg p-3 text-xs text-blue-700 space-y-1">
            <div>📌 登记规则（与后端统一）：</div>
            <div>• 必填 7 项：读者证号/姓名、ISBN/题名、借阅日期、应还日期、<strong>实际归还日期</strong></div>
            <div>• 逾期天数 > 0 时，额外必填：<strong>逾期费用金额</strong>、<strong>逾期费用缴纳凭证</strong></div>
            <div>• 信息齐全 → 状态：registered（已登记）</div>
            <div>• 信息不齐 → 状态：pending_registration（停在原队列，不流转）</div>
            <div>• 读者证号+ISBN+借阅日期 三要素重复 → 触发历史追溯拦截（不覆盖写入，留审计轨迹）</div>
          </div>
        </div>
        <div className="modal-footer">
          {result && result.intercepted ? (
            <button onClick={closeAndRefresh} className="btn btn-primary">知道了，返回列表</button>
          ) : (
            <>
              <button onClick={onClose} className="btn btn-secondary" disabled={loading}>取消</button>
              <button onClick={submit} className="btn btn-primary" disabled={loading}>
                {loading ? '登记中...' : `提交登记（${missing.length > 0 ? `缺${missing.length}项·停原队列` : '信息齐全·可流转'}，写入审计轨迹）`}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

const STATUS_FILTERS = [
  { key: 'all', label: '全部借阅记录' },
  { key: 'pending_registration', label: '待登记（信息不齐）' },
  { key: 'registered', label: '已登记' },
  { key: 'pending_correction', label: '待补正' },
  { key: 'under_review', label: '核验中' },
  { key: 'reviewed', label: '已核验' },
  { key: 'pending_recheck', label: '待复核' },
  { key: 'archived', label: '已归档' },
  { key: 'rejected', label: '已退回' },
];

function getPermittedActions(role, record) {
  const actions = [];
  const s = record.status;
  const infoBad = record.info_incomplete;
  if (role === 'registrar') {
    if ((s === 'registered') || (s === 'pending_correction')) {
      actions.push({ key: 'request_correct', label: '发起补正', style: 'btn-warning' });
    }
    if ((s === 'pending_correction') || (s === 'pending_registration')) {
      actions.push({ key: 'correct', label: '补正信息', style: 'btn-indigo' });
    }
  }
  if (role === 'reviewer') {
    if ((s === 'registered' || s === 'under_review') && !infoBad) {
      actions.push({ key: 'process', label: '办理核验', style: 'btn-primary' });
    }
    if (infoBad && (s === 'registered' || s === 'under_review')) {
      actions.push({ key: 'process_blocked', label: '信息不齐·停在原队列', style: 'btn-secondary', disabled: true });
    }
  }
  if (role === 'archivist') {
    if (s === 'pending_recheck' || s === 'reviewed') {
      actions.push({ key: 'recheck', label: '复核', style: 'btn-indigo' });
    }
    if (s === 'reviewed' && !infoBad) {
      actions.push({ key: 'archive', label: '归档', style: 'btn-success' });
    }
    if (s === 'reviewed' && infoBad) {
      actions.push({ key: 'archive_blocked', label: '信息不齐·不能归档', style: 'btn-secondary', disabled: true });
    }
  }
  return actions;
}

export default function BorrowRecordsPage() {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [records, setRecords] = useState([]);
  const [stats, setStats] = useState(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [keyword, setKeyword] = useState('');
  const [loading, setLoading] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [actionModal, setActionModal] = useState({ open: false, mode: '', record: null });

  const load = async () => {
    setLoading(true);
    try {
      const u = auth.getUser();
      if (!u) { router.replace('/login'); return; }
      setUser(u);
      const [listRes, statsRes] = await Promise.all([
        api.listRecords(statusFilter, keyword),
        api.getStats(),
      ]);
      setRecords(listRes.borrow_records || []);
      setStats(statsRes.borrow_stats);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [statusFilter]);

  const search = () => { load(); };

  const triggerAction = (mode, record) => {
    setActionModal({ open: true, mode, record });
  };

  const role = user?.role;

  const statCards = stats ? [
    { label: '借阅记录总数', value: stats.total, color: 'from-blue-500 to-blue-600' },
    { label: '已登记', value: stats.registered, color: 'from-sky-500 to-sky-600' },
    { label: '待补正（信息不齐停原队列）', value: stats.pending_correction + stats.pending_registration, color: 'from-amber-500 to-amber-600' },
    { label: '核验中/已核验', value: stats.under_review + stats.reviewed, color: 'from-indigo-500 to-indigo-600' },
    { label: '待复核', value: stats.pending_recheck, color: 'from-purple-500 to-purple-600' },
    { label: '已归档', value: stats.archived, color: 'from-emerald-500 to-emerald-600' },
    { label: '信息不齐（共）', value: stats.info_incomplete, color: 'from-orange-500 to-orange-600' },
    { label: '重复补录被拦截', value: stats.duplicate_blocked, color: 'from-rose-500 to-rose-600' },
  ] : [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-800">借阅记录列表</h2>
          <p className="text-xs text-slate-500 mt-0.5">统一对象命名：借阅记录（borrow_record），状态、审计轨迹、统计均以此为主线</p>
        </div>
        {role === 'registrar' && (
          <button onClick={() => setCreateOpen(true)} className="btn btn-primary">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
            登记借阅记录
          </button>
        )}
      </div>

      {stats && (
        <div className="grid grid-cols-4 gap-4">
          {statCards.map((s, i) => (
            <div key={i} className="card overflow-hidden">
              <div className={`h-1.5 bg-gradient-to-r ${s.color}`} />
              <div className="p-4">
                <div className="text-xs text-slate-500 font-medium">{s.label}</div>
                <div className="text-2xl font-bold text-slate-800 mt-1">{s.value}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="card p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 flex-wrap">
            {STATUS_FILTERS.map(f => (
              <button key={f.key} onClick={() => setStatusFilter(f.key)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold transition ${statusFilter === f.key ? 'bg-blue-600 text-white shadow' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>
                {f.label}
              </button>
            ))}
          </div>
          <div className="flex-1 max-w-sm ml-auto flex gap-2">
            <input className="input" placeholder="搜索：借阅记录ID/读者/图书/ISBN" value={keyword}
              onChange={e => setKeyword(e.target.value)} onKeyDown={e => e.key === 'Enter' && search()} />
            <button className="btn btn-secondary" onClick={search}>搜索</button>
          </div>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>借阅记录ID</th>
                <th>读者信息</th>
                <th>图书信息</th>
                <th>借阅/归还</th>
                <th>逾期</th>
                <th>状态</th>
                <th>信息是否齐全</th>
                <th>操作（{role ? ROLE_LABEL[role] : '当前身份'}）</th>
              </tr>
            </thead>
            <tbody>
              {records.length === 0 && (
                <tr><td colSpan={8} className="text-center py-10 text-slate-400">暂无借阅记录</td></tr>
              )}
              {records.map(r => {
                const actions = role ? getPermittedActions(role, r) : [];
                return (
                  <tr key={r.id}>
                    <td>
                      <Link href={`/dashboard/borrow-records/${r.id}`} className="font-mono text-xs font-semibold text-blue-700 hover:underline">
                        {r.id}
                      </Link>
                      {r.is_duplicate_blocked && (
                        <div className="mt-0.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] bg-rose-100 text-rose-700 border border-rose-200">
                          <span>🛑</span>追溯拦截
                        </div>
                      )}
                    </td>
                    <td>
                      <div className="text-sm font-medium text-slate-800">{r.reader_name}</div>
                      <div className="text-xs text-slate-500">{r.reader_card_no}</div>
                    </td>
                    <td>
                      <div className="text-sm font-medium text-slate-800">{r.book_title}</div>
                      <div className="text-xs text-slate-500">ISBN: {r.book_isbn}</div>
                    </td>
                    <td>
                      <div className="text-xs text-slate-700">借: {r.borrow_date}</div>
                      <div className="text-xs text-slate-700">应: {r.due_date}</div>
                      <div className="text-xs text-slate-500">还: {r.return_date || '—'}</div>
                    </td>
                    <td>
                      {r.overdue_days != null ? (
                        <div className="text-xs">
                          <div className={r.overdue_days > 0 ? 'text-red-600 font-semibold' : 'text-slate-600'}>
                            {r.overdue_days} 天
                          </div>
                          <div className="text-slate-500">¥ {r.overdue_fee ?? 0}</div>
                          {r.overdue_fee_paid_proof && (
                            <div className="text-[10px] text-emerald-700 mt-0.5" title={`缴费凭证：${r.overdue_fee_paid_proof}`}>
                              ✓ 凭证：<span className="truncate inline-block max-w-[90px] align-bottom">{r.overdue_fee_paid_proof}</span>
                            </div>
                          )}
                          {r.overdue_days > 0 && !r.overdue_fee_paid_proof && (
                            <div className="text-[10px] text-amber-600 mt-0.5">⚠ 缺缴费凭证</div>
                          )}
                        </div>
                      ) : <span className="text-xs text-slate-400">—</span>}
                    </td>
                    <td>
                      <span className={`badge ${STATUS_COLOR[r.status]}`}>{STATUS_LABEL[r.status] || r.status}</span>
                      {r.info_incomplete && (
                        <div className="text-[10px] text-amber-600 mt-0.5">⚠ 停在原队列</div>
                      )}
                    </td>
                    <td>
                      {r.info_incomplete ? (
                        <div>
                          <div className="text-xs text-amber-700 font-semibold">不齐</div>
                          <div className="text-[10px] text-amber-600 mt-0.5 max-w-[150px] truncate" title={(r.info_missing_fields || []).map(k => FIELD_LABEL[k] || k).join(', ')}>
                            缺: {(r.info_missing_fields || []).map(k => FIELD_LABEL[k] || k).join(', ') || '逾期处理信息'}
                          </div>
                          {r.latest_exception_reason && (
                            <div className="text-[10px] text-rose-600 mt-0.5 max-w-[150px] truncate" title={`异常原因：${r.latest_exception_reason}`}>
                              异常：{r.latest_exception_reason}
                            </div>
                          )}
                          {r.latest_evidence && (
                            <div className="text-[10px] text-blue-600 mt-0.5 max-w-[150px] truncate" title={`证据：${r.latest_evidence}`}>
                              证据：{r.latest_evidence}
                            </div>
                          )}
                        </div>
                      ) : (
                        <div>
                          <div className="text-xs text-green-700 font-semibold">✓ 齐全</div>
                          {r.latest_evidence && (
                            <div className="text-[10px] text-blue-600 mt-0.5 max-w-[150px] truncate" title={`最新证据：${r.latest_evidence}`}>
                              证据：{r.latest_evidence}
                            </div>
                          )}
                          {r.latest_exception_reason && (
                            <div className="text-[10px] text-rose-600 mt-0.5 max-w-[150px] truncate" title={`历史异常：${r.latest_exception_reason}`}>
                              曾异常：{r.latest_exception_reason}
                            </div>
                          )}
                        </div>
                      )}
                    </td>
                    <td>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Link href={`/dashboard/borrow-records/${r.id}`} className="btn btn-secondary" style={{ padding: '0.25rem 0.6rem' }}>
                          详情
                        </Link>
                        {actions.map(a => (
                          <button key={a.key} onClick={() => !a.disabled && triggerAction(a.key.replace('_blocked', ''), r)}
                            className={`btn ${a.style}`} style={{ padding: '0.25rem 0.6rem' }} disabled={a.disabled} title={a.disabled ? '借阅登记/逾期处理信息不齐，借阅记录停在原队列，不能执行此操作' : ''}>
                            {a.label}
                          </button>
                        ))}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <CreateModal open={createOpen} onClose={() => setCreateOpen(false)} onSuccess={load} />
      <ActionModal
        open={actionModal.open}
        mode={actionModal.mode}
        record={actionModal.record}
        onClose={() => setActionModal({ open: false, mode: '', record: null })}
        onSuccess={load}
      />
    </div>
  );
}
