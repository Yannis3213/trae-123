'use client';

import { useEffect, useState } from 'react';
import { api, ACTION_LABEL, FIELD_LABEL, STATUS_LABEL, detectMissingFields } from '@/lib/api';

const ALL_MISSING_FIELDS = [
  { key: 'reader_card_no', label: FIELD_LABEL.reader_card_no },
  { key: 'reader_name', label: FIELD_LABEL.reader_name },
  { key: 'book_isbn', label: FIELD_LABEL.book_isbn },
  { key: 'book_title', label: FIELD_LABEL.book_title },
  { key: 'borrow_date', label: FIELD_LABEL.borrow_date },
  { key: 'due_date', label: FIELD_LABEL.due_date },
  { key: 'return_date', label: FIELD_LABEL.return_date },
  { key: 'overdue_fee', label: FIELD_LABEL.overdue_fee },
  { key: 'overdue_fee_paid_proof', label: FIELD_LABEL.overdue_fee_paid_proof },
];

export default function ActionModal({ open, onClose, mode, record, onSuccess }) {
  const [form, setForm] = useState({
    evidence: '', exceptionReason: '', remark: '',
    missingFields: [], updateData: {},
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [blockedResult, setBlockedResult] = useState(null);
  const [step, setStep] = useState(1);

  useEffect(() => {
    if (open && record) {
      setForm({
        evidence: '', exceptionReason: '', remark: '',
        missingFields: record.info_missing_fields || [],
        updateData: {
          reader_card_no: record.reader_card_no || '',
          reader_name: record.reader_name || '',
          book_isbn: record.book_isbn || '',
          book_title: record.book_title || '',
          borrow_date: record.borrow_date || '',
          due_date: record.due_date || '',
          return_date: record.return_date || '',
          overdue_days: record.overdue_days ?? '',
          overdue_fee: record.overdue_fee ?? '',
          overdue_fee_paid_proof: record.overdue_fee_paid_proof || '',
        },
      });
      setStep(1);
      setError('');
      setBlockedResult(null);
    }
  }, [open, record, mode]);

  if (!open) return null;

  const stillMissing = mode === 'correct' ? detectMissingFields(form.updateData) : [];
  const stillMissingSet = new Set(stillMissing);
  const isMissingNow = (k) => stillMissingSet.has(k);

  const titles = {
    request_correct: '发起补正（借阅登记/逾期处理信息不齐 → 停在原队列）',
    correct: '补正借阅记录信息（借阅登记员）',
    process: '办理核验（借阅审核主管）',
    recheck: '复核（图书馆复核负责人）',
    archive: '归档（图书馆复核负责人）',
  };

  const canNext = () => {
    if (mode === 'request_correct') return form.missingFields.length > 0;
    return true;
  };

  const submit = async () => {
    setError('');
    setBlockedResult(null);
    setLoading(true);
    try {
      const payload = {
        borrow_record_id: record.id,
        evidence: form.evidence,
        exception_reason: form.exceptionReason,
        remark: form.remark,
      };
      let res = null;
      if (mode === 'request_correct') {
        payload.missing_fields = form.missingFields;
        res = await api.requestCorrect(payload);
      } else if (mode === 'correct') {
        const ud = { ...form.updateData };
        if (ud.overdue_days === '') delete ud.overdue_days;
        else ud.overdue_days = Number(ud.overdue_days);
        if (ud.overdue_fee === '') delete ud.overdue_fee;
        else ud.overdue_fee = Number(ud.overdue_fee);
        if (ud.return_date === '') delete ud.return_date;
        if (ud.overdue_fee_paid_proof === '') delete ud.overdue_fee_paid_proof;
        payload.update_data = ud;
        payload.missing_fields = stillMissing.length > 0 ? stillMissing : form.missingFields;
        res = await api.correct(payload);
      } else if (mode === 'process') {
        res = await api.process(payload);
      } else if (mode === 'recheck') {
        res = await api.recheck(payload);
      } else if (mode === 'archive') {
        res = await api.archive(payload);
      }
      setLoading(false);
      if (res && res.blocked) {
        setBlockedResult(res);
      } else {
        onSuccess && onSuccess();
        onClose();
      }
    } catch (err) {
      setLoading(false);
      setError(err.message);
    }
  };

  const closeAndRefresh = () => {
    onSuccess && onSuccess();
    onClose();
  };

  const toggleField = (key) => {
    setForm(prev => ({
      ...prev,
      missingFields: prev.missingFields.includes(key)
        ? prev.missingFields.filter(k => k !== key)
        : [...prev.missingFields, key],
    }));
  };

  const upd = (k, v) => setForm(prev => ({
    ...prev, updateData: { ...prev.updateData, [k]: v },
  }));

  const fieldClass = (k) => `input ${isMissingNow(k) ? 'border-amber-400 bg-amber-50/60 focus:border-amber-500 focus:ring-amber-200' : ''}`;
  const labelClass = (k) => `label ${isMissingNow(k) ? 'text-amber-700 font-semibold' : ''}`;
  const reqMark = (k) => isMissingNow(k) ? <span className="ml-1 text-amber-600 font-bold">⚠缺</span> : null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" style={{ maxWidth: 820 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3 className="font-bold text-slate-800">{titles[mode] || ACTION_LABEL[mode]}</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-2xl leading-none">×</button>
        </div>
        <div className="modal-body">
          <div className="mb-4 flex items-center gap-2 text-xs">
            <div className={`px-2 py-1 rounded-full font-semibold ${step >= 1 ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-500'}`}>1. 借阅记录信息</div>
            <div className="text-slate-300">→</div>
            <div className={`px-2 py-1 rounded-full font-semibold ${step >= 2 ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-500'}`}>2. 状态·证据·异常原因</div>
          </div>

          {error && <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg p-2.5 mb-4">{error}</div>}

          {blockedResult && (
            <div className="mb-4 p-3 rounded-lg border-2 border-amber-400 bg-amber-50">
              <div className="text-sm font-bold text-amber-800 mb-1.5">
                🛑 {blockedResult.block_action_label || '操作'}被拦截：借阅登记/逾期处理信息不齐，借阅记录停在原队列
              </div>
              <div className="text-xs text-amber-700 mb-2">{blockedResult.error}</div>
              <div className="text-xs text-amber-700 mb-1.5">
                <span className="font-semibold">借阅记录ID：</span><code className="bg-amber-100 px-1 rounded">{blockedResult.borrow_record_id}</code>
                <span className="ml-3 font-semibold">当前状态：</span><code className="bg-amber-100 px-1 rounded">{STATUS_LABEL[blockedResult.status] || blockedResult.status}</code>
                <span className="ml-3 font-semibold">缺失字段：</span>
                <span className="inline-flex flex-wrap gap-1 ml-1 align-middle">
                  {(blockedResult.info_missing_fields || []).map(f => (
                    <span key={f} className="px-1.5 py-0.5 rounded text-[10px] bg-amber-100 text-amber-800 border border-amber-300 font-semibold">
                      {FIELD_LABEL[f] || f}
                    </span>
                  ))}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 mt-2 text-xs">
                <div className="p-2 rounded bg-blue-50 border border-blue-200">
                  <div className="text-blue-600 font-semibold">证据（已回写）</div>
                  <div className="text-blue-800 mt-0.5 break-all">{blockedResult.latest_evidence}</div>
                </div>
                <div className="p-2 rounded bg-rose-50 border border-rose-200">
                  <div className="text-rose-600 font-semibold">异常原因（已回写）</div>
                  <div className="text-rose-800 mt-0.5">{blockedResult.latest_exception_reason}</div>
                </div>
                <div className="p-2 rounded bg-amber-50 border border-amber-300">
                  <div className="text-amber-700 font-semibold">拦截说明</div>
                  <div className="text-amber-800 mt-0.5">{blockedResult.remark || '已写入审计轨迹，可在时间线查看'}</div>
                </div>
              </div>
              <div className="text-[10px] text-amber-600 mt-2">
                💡 已同步写入 borrow_records.latest_evidence / latest_exception_reason 与审计轨迹（原状态→原状态）。点击「知道了」后按钮与数据将自动刷新。
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                <div className="text-xs font-semibold text-slate-500 mb-2">当前借阅记录（主线对象）</div>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                  <div><span className="text-slate-500">借阅记录ID：</span><code className="font-mono">{record.id}</code></div>
                  <div><span className="text-slate-500">当前状态：</span><span className="font-semibold">{record.status}</span></div>
                  <div><span className="text-slate-500">读者：</span>{record.reader_name}（{record.reader_card_no}）</div>
                  <div><span className="text-slate-500">图书：</span>{record.book_title}</div>
                  {record.info_incomplete && (
                    <div className="col-span-2 mt-1 p-2 rounded bg-amber-50 border border-amber-200 text-amber-700">
                      <span className="font-semibold">⚠ 信息不齐（停在原队列）</span>
                      <span className="ml-2">缺失字段：{(record.info_missing_fields || []).map(k => FIELD_LABEL[k] || k).join('、')}</span>
                    </div>
                  )}
                </div>
              </div>

              {mode === 'request_correct' && (
                <div>
                  <label className="label">选择需补正的信息缺失字段（借阅登记/逾期处理信息不齐）</label>
                  <div className="grid grid-cols-2 gap-2">
                    {ALL_MISSING_FIELDS.map(f => (
                      <label key={f.key} className={`flex items-center gap-2 p-2 rounded-lg border cursor-pointer transition ${form.missingFields.includes(f.key) ? 'border-amber-400 bg-amber-50' : 'border-slate-200 bg-white hover:bg-slate-50'}`}>
                        <input type="checkbox" checked={form.missingFields.includes(f.key)} onChange={() => toggleField(f.key)} />
                        <span className="text-sm">{f.label}</span>
                      </label>
                    ))}
                  </div>
                  <p className="text-xs text-amber-600 mt-2">
                    勾选后，借阅记录将停在原队列（pending_correction），不进入下一流程。
                    {form.missingFields.length > 0 && <span className="ml-1 font-semibold">已选 {form.missingFields.length} 项。</span>}
                  </p>
                </div>
              )}

              {mode === 'correct' && (
                <>
                  {stillMissing.length > 0 && (
                    <div className="p-3 rounded-lg border-2 border-amber-400 bg-amber-50">
                      <div className="text-sm font-bold text-amber-800 mb-1.5">⚠️ 仍缺 {stillMissing.length} 项 → 提交补正后借阅记录继续停在原队列（pending_correction）</div>
                      <div className="flex flex-wrap gap-1.5">
                        {stillMissing.map(k => (
                          <span key={k} className="px-2 py-0.5 rounded text-xs bg-amber-100 text-amber-800 border border-amber-300 font-semibold">
                            缺：{FIELD_LABEL[k] || k}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  {stillMissing.length === 0 && (
                    <div className="p-3 rounded-lg border-2 border-green-400 bg-green-50 text-sm text-green-800 font-semibold">
                      ✅ 信息齐全，补正后借阅记录将可流转至下一状态
                    </div>
                  )}
                  <div className="field-grid">
                    <div><label className={labelClass('reader_card_no')}>读者证号{reqMark('reader_card_no')}</label><input className={fieldClass('reader_card_no')} value={form.updateData.reader_card_no} onChange={e => upd('reader_card_no', e.target.value)} /></div>
                    <div><label className={labelClass('reader_name')}>读者姓名{reqMark('reader_name')}</label><input className={fieldClass('reader_name')} value={form.updateData.reader_name} onChange={e => upd('reader_name', e.target.value)} /></div>
                    <div><label className={labelClass('book_isbn')}>图书ISBN{reqMark('book_isbn')}</label><input className={fieldClass('book_isbn')} value={form.updateData.book_isbn} onChange={e => upd('book_isbn', e.target.value)} /></div>
                    <div><label className={labelClass('book_title')}>图书题名{reqMark('book_title')}</label><input className={fieldClass('book_title')} value={form.updateData.book_title} onChange={e => upd('book_title', e.target.value)} /></div>
                    <div><label className={labelClass('borrow_date')}>借阅日期{reqMark('borrow_date')}</label><input type="date" className={fieldClass('borrow_date')} value={form.updateData.borrow_date} onChange={e => upd('borrow_date', e.target.value)} /></div>
                    <div><label className={labelClass('due_date')}>应还日期{reqMark('due_date')}</label><input type="date" className={fieldClass('due_date')} value={form.updateData.due_date} onChange={e => upd('due_date', e.target.value)} /></div>
                    <div><label className={labelClass('return_date')}>实际归还日期{reqMark('return_date')}</label><input type="date" className={fieldClass('return_date')} value={form.updateData.return_date} onChange={e => upd('return_date', e.target.value)} /></div>
                    <div><label className="label">逾期天数</label><input type="number" className="input" placeholder=">0 时需填逾期费用与缴费凭证" value={form.updateData.overdue_days} onChange={e => upd('overdue_days', e.target.value === '' ? '' : Number(e.target.value))} /></div>
                    <div><label className={labelClass('overdue_fee')}>逾期费用（元）{Number(form.updateData.overdue_days) > 0 ? reqMark('overdue_fee') : ''}</label><input type="number" step="0.01" className={fieldClass('overdue_fee')} value={form.updateData.overdue_fee} onChange={e => upd('overdue_fee', e.target.value === '' ? '' : Number(e.target.value))} /></div>
                    <div><label className={labelClass('overdue_fee_paid_proof')}>逾期缴费凭证{Number(form.updateData.overdue_days) > 0 ? reqMark('overdue_fee_paid_proof') : ''}</label><input className={fieldClass('overdue_fee_paid_proof')} placeholder="如：缴费凭证_br007.png / 收据号 S202606001" value={form.updateData.overdue_fee_paid_proof} onChange={e => upd('overdue_fee_paid_proof', e.target.value)} /></div>
                  </div>
                </>
              )}

              {(mode === 'process' || mode === 'recheck' || mode === 'archive') && (
                <div className={`rounded-lg p-3 ${record.info_incomplete ? 'bg-amber-50 border border-amber-300' : 'bg-indigo-50 border border-indigo-200'}`}>
                  <p className={`text-xs ${record.info_incomplete ? 'text-amber-700' : 'text-indigo-700'}`}>
                    <strong>下一步状态流转：</strong>
                    {mode === 'process' && ' registered/under_review → reviewed；填写异常原因则 → pending_recheck（需复核）'}
                    {mode === 'recheck' && ' 不填异常原因：复核通过 → reviewed；填异常原因：退回 → rejected'}
                    {mode === 'archive' && ' reviewed → archived'}
                  </p>
                  {record.info_incomplete ? (
                    <p className="text-xs text-amber-700 mt-2 font-semibold">
                      ⚠️ 当前借阅登记/逾期处理信息不齐（缺失：{(record.info_missing_fields || []).map(k => FIELD_LABEL[k] || k).join('、')}），
                      按规则<span className="underline">会被拦截并停在原队列</span>。
                      您仍可提交证据/原因，系统将写入拦截留痕审计并回写 latest_evidence / latest_exception_reason。
                    </p>
                  ) : (
                    <p className="text-xs text-indigo-700 mt-1">若借阅登记/逾期处理信息不齐，将拒绝{mode === 'process' ? '办理' : mode === 'recheck' ? '复核' : '归档'}（停在原队列）</p>
                  )}
                </div>
              )}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div>
                <label className="label">证据（文件名/说明，同步写入审计轨迹与 borrow_records.latest_evidence）</label>
                <input className="input" placeholder="如：逾期缴费凭证_br003.png / 归还确认单.jpg / 归档清单_202606.pdf"
                  value={form.evidence} onChange={e => setForm({ ...form, evidence: e.target.value })} />
              </div>
              <div>
                <label className="label">异常原因
                  <span className="ml-1 text-slate-400 font-normal">
                    ({mode === 'process' ? '填写则进入待复核，留空=正常办理' : mode === 'recheck' ? '填写=退回，留空=复核通过' : '可选'})
                  </span>
                </label>
                <textarea className="textarea" placeholder="若无异常请留空；同步写入 borrow_records.latest_exception_reason"
                  value={form.exceptionReason} onChange={e => setForm({ ...form, exceptionReason: e.target.value })} />
              </div>
              <div>
                <label className="label">操作备注</label>
                <textarea className="textarea" placeholder="可选"
                  value={form.remark} onChange={e => setForm({ ...form, remark: e.target.value })} />
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs text-slate-600 space-y-1">
                <div>📌 提交后同步（唯一口径）：</div>
                <div>• 借阅记录.status 回写（唯一状态口径）</div>
                <div>• borrow_records.info_incomplete / info_missing_fields 回写</div>
                <div>• borrow_records.latest_evidence / latest_exception_reason 持久化</div>
                <div>• 审计轨迹新增 from_status → to_status，可完整追溯</div>
                <div>• 列表、详情、统计、追溯使用同一份借阅记录状态</div>
              </div>
            </div>
          )}
        </div>
        <div className="modal-footer">
          {blockedResult ? (
            <button onClick={closeAndRefresh} className="btn btn-primary">知道了，刷新数据</button>
          ) : (
            <>
              <button onClick={onClose} className="btn btn-secondary" disabled={loading}>取消</button>
              {step === 1 ? (
                <button className="btn btn-primary" onClick={() => setStep(2)} disabled={!canNext() || loading}>下一步：证据与原因 →</button>
              ) : (
                <>
                  <button className="btn btn-secondary" onClick={() => setStep(1)} disabled={loading}>← 上一步</button>
                  <button className="btn btn-success" onClick={submit} disabled={loading}>
                    {loading ? '提交中...' : `确认提交（${mode === 'correct' && stillMissing.length > 0 ? `仍缺${stillMissing.length}项·停原队列` : '写入审计轨迹'}）`}
                  </button>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
