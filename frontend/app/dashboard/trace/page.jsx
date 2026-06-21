'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { api, auth, STATUS_LABEL, STATUS_COLOR, ACTION_LABEL, ROLE_LABEL, FIELD_LABEL } from '@/lib/api';

export default function TracePage() {
  const router = useRouter();
  const sp = useSearchParams();
  const [user, setUser] = useState(null);

  const [mode, setMode] = useState('id');
  const [byId, setById] = useState('');
  const [by3, setBy3] = useState({ reader_card_no: '', book_isbn: '', borrow_date: '' });
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const u = auth.getUser();
    if (!u) { router.replace('/login'); return; }
    setUser(u);
    const preId = sp.get('borrow_record_id');
    const preR = sp.get('reader_card_no');
    const preB = sp.get('book_isbn');
    const preD = sp.get('borrow_date');
    if (preId) {
      setById(preId);
      setMode('id');
      doTraceById(preId);
    } else if (preR && preB && preD) {
      setMode('three');
      setBy3({ reader_card_no: preR, book_isbn: preB, borrow_date: preD });
      doTraceByThree(preR, preB, preD);
    }
  }, []);

  const doTraceById = async (id) => {
    if (!id) return;
    setError(''); setLoading(true); setResult(null);
    try {
      const r = await api.trace({ borrow_record_id: id });
      setResult(r);
    } catch (e) {
      setError(e.message);
    } finally { setLoading(false); }
  };

  const doTraceByThree = async (r, b, d) => {
    if (!r || !b || !d) { setError('请填写全部三要素'); return; }
    setError(''); setLoading(true); setResult(null);
    try {
      const res = await api.trace({ reader_card_no: r, book_isbn: b, borrow_date: d });
      setResult(res);
    } catch (e) {
      setError(e.message);
    } finally { setLoading(false); }
  };

  const samples = [
    { name: '正常已归档借阅记录', params: { borrow_record_id: 'br005' } },
    { name: '信息不齐·停在原队列（待补正）', params: { borrow_record_id: 'br002' } },
    { name: '重复补录·被追溯拦截', params: { borrow_record_id: 'br006' } },
    { name: '办理核验被拦截留痕', params: { borrow_record_id: 'br008' } },
    { name: '复核被拦截留痕', params: { borrow_record_id: 'br009' } },
    { name: '归档被拦截留痕', params: { borrow_record_id: 'br010' } },
    { name: '三要素：读者证+ISBN+借阅日期', params: { reader_card_no: 'C2024001', book_isbn: '978711100001', borrow_date: '2026-05-01' } },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-800">历史追溯入口</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          以借阅记录（borrow_record）为主线追溯；遇到重复补录/覆盖写入时，说明具体拦截原因，状态从审计轨迹可追到
        </p>
      </div>

      <div className="card p-5">
        <div className="flex items-center gap-4 mb-4">
          <div className="inline-flex rounded-lg bg-slate-100 p-1">
            <button onClick={() => setMode('id')} className={`px-4 py-1.5 rounded-md text-sm font-semibold transition ${mode === 'id' ? 'bg-white shadow text-blue-700' : 'text-slate-600'}`}>按借阅记录ID</button>
            <button onClick={() => setMode('three')} className={`px-4 py-1.5 rounded-md text-sm font-semibold transition ${mode === 'three' ? 'bg-white shadow text-blue-700' : 'text-slate-600'}`}>按三要素（读者证+ISBN+借阅日期）</button>
          </div>
        </div>

        {mode === 'id' ? (
          <div className="flex gap-2 max-w-xl">
            <input className="input" placeholder="输入借阅记录ID，如 br001 / br006" value={byId} onChange={e => setById(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && doTraceById(byId)} />
            <button className="btn btn-primary" onClick={() => doTraceById(byId)} disabled={loading}>
              {loading ? '追溯中...' : '🔍 追溯'}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-4 gap-2 max-w-3xl">
            <div>
              <label className="label">读者证号</label>
              <input className="input" placeholder="如 C2024001" value={by3.reader_card_no} onChange={e => setBy3({ ...by3, reader_card_no: e.target.value })} />
            </div>
            <div>
              <label className="label">图书ISBN</label>
              <input className="input" placeholder="如 978711100001" value={by3.book_isbn} onChange={e => setBy3({ ...by3, book_isbn: e.target.value })} />
            </div>
            <div>
              <label className="label">借阅日期</label>
              <input type="date" className="input" value={by3.borrow_date} onChange={e => setBy3({ ...by3, borrow_date: e.target.value })} />
            </div>
            <div className="flex items-end">
              <button className="btn btn-primary w-full" onClick={() => doTraceByThree(by3.reader_card_no, by3.book_isbn, by3.borrow_date)} disabled={loading}>
                {loading ? '追溯中...' : '🔍 追溯'}
              </button>
            </div>
          </div>
        )}

        {error && <div className="mt-4 text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg p-2.5">{error}</div>}

        <div className="mt-5 pt-4 border-t border-slate-200">
          <div className="text-xs font-semibold text-slate-500 mb-2">📋 历史补录异常样例（点击体验）：</div>
          <div className="flex flex-wrap gap-2">
            {samples.map((s, i) => (
              <button key={i}
                onClick={() => {
                  if (s.params.borrow_record_id) {
                    setMode('id'); setById(s.params.borrow_record_id);
                    doTraceById(s.params.borrow_record_id);
                  } else {
                    setMode('three'); setBy3({ reader_card_no: s.params.reader_card_no, book_isbn: s.params.book_isbn, borrow_date: s.params.borrow_date });
                    doTraceByThree(s.params.reader_card_no, s.params.book_isbn, s.params.borrow_date);
                  }
                }}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white border border-slate-300 hover:bg-blue-50 hover:border-blue-300 hover:text-blue-700 transition">
                {s.name}
              </button>
            ))}
          </div>
        </div>
      </div>

      {result && (
        <div className="space-y-5">
          <div className="card p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="text-sm font-bold text-slate-800">① 追溯条件</div>
              <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${result.duplicate_intercepted ? 'bg-rose-100 text-rose-700 border border-rose-200' : 'bg-emerald-100 text-emerald-700 border border-emerald-200'}`}>
                {result.duplicate_intercepted ? '🛑 检测到重复补录/覆盖写入' : '✅ 无重复补录冲突'}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-3 text-xs">
              <div><span className="text-slate-500">借阅记录ID：</span><span className="font-mono text-slate-700">{result.trace_criteria.borrow_record_id || '—'}</span></div>
              <div><span className="text-slate-500">读者证号：</span><span className="font-semibold text-slate-700">{result.trace_criteria.reader_card_no || '—'}</span></div>
              <div><span className="text-slate-500">图书ISBN：</span><span className="font-mono text-slate-700">{result.trace_criteria.book_isbn || '—'}</span></div>
              <div><span className="text-slate-500">借阅日期：</span><span className="text-slate-700">{result.trace_criteria.borrow_date || '—'}</span></div>
            </div>
          </div>

          {result.duplicate_intercepted && result.intercept_details && (
            <div className="p-5 rounded-lg border-2 border-rose-400 bg-rose-50">
              <div className="text-sm font-bold text-rose-800 mb-2">🛑 拦截原因说明（历史追溯规则）</div>
              <ul className="space-y-1.5">
                {result.intercept_reasons?.map((r, i) => (
                  <li key={i} className="text-xs text-rose-700 bg-rose-100/80 rounded p-2 border border-rose-200">• {r}</li>
                ))}
              </ul>
              <div className="mt-3 text-xs text-rose-700">
                <div className="font-semibold mb-1">关联借阅记录：</div>
                <div className="flex flex-wrap gap-2">
                  {result.intercept_details.map((d, i) => (
                    <div key={i} className="px-2 py-1 rounded-md bg-white border border-rose-300 text-rose-800">
                      借阅记录 <Link href={`/dashboard/borrow-records/${d.borrow_record_id}`} className="font-mono underline">{d.borrow_record_id}</Link>
                      {' → 覆盖目标 '}
                      <Link href={`/dashboard/borrow-records/${d.historical_borrow_record_id}`} className="font-mono underline font-semibold">{d.historical_borrow_record_id}</Link>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {result.borrow_records && (
            <div className="card p-5">
              <div className="text-sm font-bold text-slate-800 mb-3">② 关联借阅记录列表（按创建时间升序 · 同一主线对象）</div>
              <div className="overflow-x-auto">
                <table className="table">
                  <thead>
                    <tr>
                      <th>借阅记录ID</th><th>读者</th><th>图书</th><th>借阅/归还</th>
                      <th>状态</th><th>信息是否齐全</th><th>是否被拦截</th><th>最新证据/异常</th><th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.borrow_records.map(r => (
                      <tr key={r.id} className={result.valid_borrow_record?.id === r.id ? 'bg-emerald-50' : (r.is_duplicate_blocked ? 'bg-rose-50' : '')}>
                        <td className="font-mono text-xs">
                          {result.valid_borrow_record?.id === r.id && <span className="text-emerald-600 mr-1">✓</span>}
                          {r.id}
                          {r.is_duplicate_blocked && <span className="text-rose-600 ml-1">🛑</span>}
                        </td>
                        <td className="text-xs">{r.reader_name}<span className="text-slate-400 ml-1">({r.reader_card_no})</span></td>
                        <td className="text-xs">{r.book_title}<div className="text-slate-400 text-[10px]">{r.book_isbn}</div></td>
                        <td className="text-xs">
                          <div>借: {r.borrow_date}</div>
                          <div className="text-slate-500">还: {r.return_date || '—'}</div>
                          {r.overdue_days > 0 && <div className="text-red-600">逾期{r.overdue_days}天/¥{r.overdue_fee}</div>}
                        </td>
                        <td><span className={`badge ${STATUS_COLOR[r.status]}`}>{STATUS_LABEL[r.status] || r.status}</span></td>
                        <td className="text-xs">
                          {r.info_incomplete ? (
                            <div>
                              <div className="text-amber-700 font-semibold">❌ 不齐（停原队列）</div>
                              <div className="text-[10px] text-amber-600 mt-0.5 max-w-[140px]" title={(r.info_missing_fields || []).map(k => FIELD_LABEL[k] || k).join(', ')}>
                                缺: {(r.info_missing_fields || []).map(k => FIELD_LABEL[k] || k).join(',')}
                              </div>
                            </div>
                          ) : <span className="text-emerald-600 font-semibold">✓ 齐全</span>}
                        </td>
                        <td className="text-xs">
                          {r.is_duplicate_blocked ? (
                            <div>
                              <span className="text-rose-600 font-semibold">是</span>
                              {r.block_reason && <div className="text-[10px] text-rose-500 mt-0.5 max-w-[140px]" title={r.block_reason}>{r.block_reason}</div>}
                            </div>
                          ) : <span className="text-emerald-600 font-semibold">否（有效）</span>}
                        </td>
                        <td className="text-xs max-w-[180px]">
                          {r.latest_evidence && <div className="text-blue-700" title={`证据：${r.latest_evidence}`}>📎 {r.latest_evidence}</div>}
                          {r.latest_exception_reason && <div className="text-rose-700 mt-0.5" title={`异常：${r.latest_exception_reason}`}>⚠ {r.latest_exception_reason}</div>}
                          {!r.latest_evidence && !r.latest_exception_reason && <span className="text-slate-400">—</span>}
                        </td>
                        <td><Link href={`/dashboard/borrow-records/${r.id}`} className="text-xs text-blue-600 underline font-medium">查看详情</Link></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {result.borrow_status_flow && (
            <div className="card p-5">
              <div className="text-sm font-bold text-slate-800 mb-1">③ 借阅记录状态流转追溯（从审计轨迹追到）</div>
              <div className="text-xs text-slate-500 mb-4">borrow_record.status 每一次变化都写入 borrow_audit_trails，口径唯一</div>
              <div className="flex flex-wrap items-center gap-1">
                {result.borrow_status_flow.map((s, i) => (
                  <div key={i} className="flex items-center gap-1">
                    <div className="px-2 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs max-w-xs">
                      <div className="text-[10px] text-slate-500 mb-0.5">
                        审计ID <code className="font-mono">{s.borrow_audit_trail_id}</code>
                      </div>
                      <div className="flex items-center gap-1">
                        <span className={`px-1.5 py-0.5 rounded text-[10px] ${STATUS_COLOR[s.from_status]}`}>{STATUS_LABEL[s.from_status] || s.from_status}</span>
                        <span className="text-slate-400">→</span>
                        <span className={`px-1.5 py-0.5 rounded text-[10px] ${STATUS_COLOR[s.to_status]}`}>{STATUS_LABEL[s.to_status] || s.to_status}</span>
                      </div>
                      <div className="text-[10px] text-slate-600 mt-0.5">
                        {s.operator_name} · {ROLE_LABEL[s.operator_role] || s.operator_role} · {new Date(s.timestamp).toLocaleString('zh-CN')}
                      </div>
                    </div>
                    {i < result.borrow_status_flow.length - 1 && <div className="text-slate-300 mx-1">➜</div>}
                  </div>
                ))}
              </div>
            </div>
          )}

          {result.borrow_audit_trails && (
            <div className="card p-5">
              <div className="text-sm font-bold text-slate-800 mb-3">④ 借阅记录审计轨迹明细（borrow_audit_trails · 可追溯状态变化、证据、异常原因）</div>
              <div className="timeline">
                {result.borrow_audit_trails.map(at => {
                  const isBlocked = at.from_status === at.to_status &&
                    (at.missing_fields_snapshot && at.missing_fields_snapshot.length > 0 ||
                     /拦截/.test(at.remark || '') || /信息不齐/.test(at.exception_reason || ''));
                  return (
                  <div key={at.id} className={`timeline-item ${isBlocked ? 'ring-2 ring-amber-300 rounded-lg p-3 -m-3 my-3 bg-amber-50/40' : ''}`}>
                    <div className="flex items-center gap-2 flex-wrap mb-1.5">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${isBlocked ? 'bg-amber-600 text-white' : 'bg-blue-600 text-white'}`}>
                        {isBlocked && '🛑 '}{ACTION_LABEL[at.action_type] || at.action_type}
                        {isBlocked && '（拦截·停原队列）'}
                      </span>
                      <span className="text-xs"><strong>{at.operator_name}</strong> · {ROLE_LABEL[at.operator_role]}</span>
                      <span className="text-[11px] font-mono text-slate-400">{at.id}</span>
                      <span className="text-[11px] text-slate-400">{new Date(at.timestamp).toLocaleString('zh-CN')}</span>
                    </div>
                    <div className="text-xs text-slate-600 flex items-center gap-2 flex-wrap mb-1">
                      <span>状态：</span>
                      <span className={`px-1.5 py-0.5 rounded ${STATUS_COLOR[at.from_status]}`}>{STATUS_LABEL[at.from_status] || at.from_status}</span>
                      <span className={`${isBlocked ? 'text-amber-600 font-bold' : 'text-slate-400'}`}>{isBlocked ? '⊘（停原队列）' : '→'}</span>
                      <span className={`px-1.5 py-0.5 rounded ${STATUS_COLOR[at.to_status]}`}>{STATUS_LABEL[at.to_status] || at.to_status}</span>
                    </div>
                    {at.missing_fields_snapshot && at.missing_fields_snapshot.length > 0 && (
                      <div className="mb-2">
                        <div className="text-[11px] font-semibold text-amber-700 mb-1">操作时刻缺失字段快照：</div>
                        <div className="flex flex-wrap gap-1.5">
                          {at.missing_fields_snapshot.map(f => (
                            <span key={f} className="px-2 py-0.5 rounded text-xs bg-amber-100 text-amber-800 border border-amber-300 font-semibold">
                              缺：{FIELD_LABEL[f] || f}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                    <div className="grid grid-cols-3 gap-2 text-xs mt-2">
                      <div className="p-2 bg-blue-50 rounded border border-blue-200">
                        <div className="text-blue-600 font-semibold">证据</div>
                        <div className="text-blue-800 mt-0.5 break-all">{at.evidence || '—'}</div>
                      </div>
                      <div className="p-2 bg-rose-50 rounded border border-rose-200">
                        <div className="text-rose-600 font-semibold">异常原因</div>
                        <div className="text-rose-800 mt-0.5">{at.exception_reason || '—'}</div>
                      </div>
                      <div className={`p-2 rounded border ${isBlocked ? 'bg-amber-50 border-amber-300' : 'bg-slate-50 border-slate-200'}`}>
                        <div className={`font-semibold ${isBlocked ? 'text-amber-700' : 'text-slate-600'}`}>备注{isBlocked && '（拦截说明）'}</div>
                        <div className={`mt-0.5 ${isBlocked ? 'text-amber-800' : 'text-slate-800'}`}>{at.remark || '—'}</div>
                      </div>
                    </div>
                  </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
