'use client';

import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import Link from 'next/link';
import { api, auth, STATUS_LABEL, STATUS_COLOR, ACTION_LABEL, ROLE_LABEL, FIELD_LABEL } from '@/lib/api';
import ActionModal from '@/components/ActionModal';

function InfoField({ label, value, isMissing }) {
  return (
    <div className={`p-2.5 rounded-lg border ${isMissing ? 'border-amber-300 bg-amber-50' : 'border-slate-200 bg-white'}`}>
      <div className="text-[11px] font-semibold text-slate-500">{label}</div>
      <div className={`text-sm mt-0.5 ${isMissing ? 'text-amber-700 font-semibold' : 'text-slate-800'}`}>
        {value !== null && value !== undefined && value !== '' ? String(value) : (isMissing ? '⚠ 缺失（停在原队列）' : '—')}
      </div>
    </div>
  );
}

function ActionArea({ role, record, onAction }) {
  const [section, setSection] = useState('');
  if (!record) return null;
  const s = record.status;
  const infoBad = record.info_incomplete;

  const registrarActions = [];
  if (role === 'registrar') {
    if (s === 'registered' || s === 'pending_correction')
      registrarActions.push({ key: 'request_correct', label: '发起补正', style: 'btn-warning', hint: '标记借阅登记/逾期处理信息不齐，借阅记录将停在原队列（pending_correction）' });
    if (s === 'pending_correction' || s === 'pending_registration')
      registrarActions.push({ key: 'correct', label: '补正信息', style: 'btn-indigo', hint: '补齐借阅登记/逾期处理缺失字段后，借阅记录可流转' });
  }

  const reviewerActions = [];
  if (role === 'reviewer') {
    const isUnderReview = (s === 'registered' || s === 'under_review');
    const processHint = infoBad
      ? '信息不齐，点击后仍可提交证据/原因，系统会拦截并写入审计轨迹（原状态→原状态），借阅记录停在原队列'
      : '借阅审核主管办理核验：正常→已核验(reviewed)；异常→待复核(pending_recheck)';
    reviewerActions.push({
      key: 'process',
      label: isUnderReview && infoBad ? '办理核验·信息不齐将拦截留痕' : '办理核验',
      style: isUnderReview && infoBad ? 'btn-secondary' : 'btn-primary',
      disabled: !isUnderReview,
      hint: processHint,
    });
  }

  const archivistActions = [];
  if (role === 'archivist') {
    if (s === 'pending_recheck' || s === 'reviewed') {
      const recheckHint = s === 'reviewed' && infoBad
        ? '信息不齐，点击后仍可提交证据/原因，系统会拦截并写入审计轨迹（原状态→原状态），借阅记录停在原队列'
        : '图书馆复核负责人：填异常→退回(rejected)，不填→回为已核验(reviewed)';
      archivistActions.push({
        key: 'recheck',
        label: s === 'reviewed' && infoBad ? '复核·信息不齐将拦截留痕' : '复核',
        style: s === 'reviewed' && infoBad ? 'btn-secondary' : 'btn-indigo',
        hint: recheckHint,
      });
    }
    if (s === 'reviewed') {
      const archiveHint = infoBad
        ? '信息不齐，点击后仍可提交证据/原因，系统会拦截并写入审计轨迹（原状态→原状态），借阅记录停在原队列'
        : '图书馆复核负责人执行归档，借阅记录到终态 archived';
      archivistActions.push({
        key: 'archive',
        label: infoBad ? '归档·信息不齐将拦截留痕' : '归档',
        style: infoBad ? 'btn-secondary' : 'btn-success',
        hint: archiveHint,
      });
    }
  }

  const sections = [
    { key: 'registrar', title: '① 借阅记录登记区域（借阅登记员）', items: registrarActions, roleName: '借阅登记员' },
    { key: 'reviewer', title: '② 过程核验区域（借阅审核主管）', items: reviewerActions, roleName: '借阅审核主管' },
    { key: 'archivist', title: '③ 复核归档区域（图书馆复核负责人）', items: archivistActions, roleName: '图书馆复核负责人' },
  ];

  return (
    <div className="action-area">
      <div className="flex items-center justify-between mb-4">
        <div>
          <div className="text-sm font-bold text-slate-800">可操作区域（只露出当前身份 {ROLE_LABEL[role] || '—'} 可做的动作）</div>
          <div className="text-xs text-slate-500 mt-0.5">三个区域并行展示，点击动作按钮同步留下状态、证据和异常原因，写入审计轨迹</div>
        </div>
      </div>
      <div className="space-y-4">
        {sections.map(sec => (
          <div key={sec.key} className="bg-white border border-slate-200 rounded-lg p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="text-sm font-semibold text-slate-700">{sec.title}</div>
              {role === sec.key && (
                <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-blue-100 text-blue-700">当前身份区域</span>
              )}
            </div>
            {sec.items.length === 0 ? (
              <div className="text-xs text-slate-400 py-2">当前借阅记录状态下，{sec.roleName}无可执行动作</div>
            ) : (
              <div className="space-y-2">
                {sec.items.map(it => (
                  <div key={it.key} className={`flex items-start gap-3 p-3 rounded-lg border ${role === sec.key ? 'border-blue-200 bg-blue-50/50' : 'border-slate-200 bg-slate-50'}`}>
                    <button
                      onClick={() => !it.disabled && onAction(it.key, record)}
                      disabled={it.disabled || role !== sec.key}
                      className={`btn ${it.style} shrink-0`}
                      title={role !== sec.key ? `需切换为${sec.roleName}身份` : it.hint}>
                      {it.label}
                    </button>
                    <div className="text-xs text-slate-600 pt-1.5">
                      <div className="font-medium text-slate-700">操作说明</div>
                      <div className="mt-0.5">{it.hint}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function BorrowRecordDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id;

  const [user, setUser] = useState(null);
  const [record, setRecord] = useState(null);
  const [trails, setTrails] = useState([]);
  const [stats, setStats] = useState(null);
  const [actionModal, setActionModal] = useState({ open: false, mode: '', record: null });

  const load = async () => {
    try {
      const u = auth.getUser();
      if (!u) { router.replace('/login'); return; }
      setUser(u);
      const [r1, r2, r3] = await Promise.all([
        api.getRecord(id),
        api.getAuditTrails(id),
        api.getStats(),
      ]);
      setRecord(r1.borrow_record);
      setTrails(r2.borrow_audit_trails || []);
      setStats(r3.borrow_stats);
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => { if (id) load(); }, [id]);

  if (!record) {
    return <div className="text-center py-20 text-slate-500">加载借阅记录详情中...</div>;
  }

  const role = user?.role;
  const missingSet = new Set(record.info_missing_fields || []);

  const fieldMissing = (k) => record.info_incomplete && missingSet.has(k);

  const roleLabel = (r) => ROLE_LABEL[r] || r;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link href="/dashboard/borrow-records" className="btn btn-secondary" style={{ padding: '0.3rem 0.7rem' }}>
          ← 返回借阅记录列表
        </Link>
        <div className="text-lg font-bold text-slate-800">借阅记录详情</div>
        <code className="font-mono text-sm bg-slate-100 px-2 py-1 rounded text-slate-600">borrow_record.id = {record.id}</code>
        <span className={`badge ${STATUS_COLOR[record.status]}`}>{STATUS_LABEL[record.status] || record.status}</span>
        {record.info_incomplete && (
          <span className="px-2 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-700 border border-amber-300">
            ⚠ 借阅登记/逾期处理信息不齐，停在原队列
          </span>
        )}
      </div>

      {stats && (
        <div className="grid grid-cols-5 gap-3">
          <div className="card p-3"><div className="text-xs text-slate-500">借阅记录总数</div><div className="text-xl font-bold text-slate-800 mt-0.5">{stats.total}</div></div>
          <div className="card p-3"><div className="text-xs text-slate-500">已登记</div><div className="text-xl font-bold text-sky-700 mt-0.5">{stats.registered}</div></div>
          <div className="card p-3"><div className="text-xs text-slate-500">待补正/待登记</div><div className="text-xl font-bold text-amber-700 mt-0.5">{stats.pending_correction + stats.pending_registration}</div></div>
          <div className="card p-3"><div className="text-xs text-slate-500">核验+已核验</div><div className="text-xl font-bold text-indigo-700 mt-0.5">{stats.under_review + stats.reviewed}</div></div>
          <div className="card p-3"><div className="text-xs text-slate-500">已归档</div><div className="text-xl font-bold text-emerald-700 mt-0.5">{stats.archived}</div></div>
        </div>
      )}

      {record.is_duplicate_blocked && (
        <div className="p-4 rounded-lg border-2 border-rose-400 bg-rose-50">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xl">🛑</span>
            <div className="font-bold text-rose-800">历史追溯拦截：借阅记录重复补录/覆盖写入</div>
          </div>
          <div className="text-sm text-rose-700">{record.block_reason}</div>
          <div className="mt-2 flex items-center gap-2">
            <Link href={`/dashboard/trace?borrow_record_id=${record.id}`} className="btn btn-indigo" style={{ padding: '0.3rem 0.7rem' }}>
              查看完整追溯链路
            </Link>
            {record.historical_record_id && (
              <Link href={`/dashboard/borrow-records/${record.historical_record_id}`} className="btn btn-secondary" style={{ padding: '0.3rem 0.7rem' }}>
                跳转至历史记录 {record.historical_record_id}
              </Link>
            )}
          </div>
        </div>
      )}

      <div className="card p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="text-sm font-bold text-slate-800">借阅记录（borrow_record）基础信息</div>
          <Link href={`/dashboard/trace?borrow_record_id=${record.id}`} className="text-xs text-blue-600 underline font-medium">🔗 历史追溯此借阅记录</Link>
        </div>
        <div className="grid grid-cols-4 gap-3 mb-4">
          <InfoField label="借阅记录ID" value={record.id} />
          <InfoField label="读者证号" value={record.reader_card_no} isMissing={fieldMissing('reader_card_no')} />
          <InfoField label="读者姓名" value={record.reader_name} isMissing={fieldMissing('reader_name')} />
          <InfoField label="当前状态" value={STATUS_LABEL[record.status] || record.status} />
          <InfoField label="图书ISBN" value={record.book_isbn} isMissing={fieldMissing('book_isbn')} />
          <InfoField label="图书题名" value={record.book_title} isMissing={fieldMissing('book_title')} />
          <InfoField label="借阅日期" value={record.borrow_date} isMissing={fieldMissing('borrow_date')} />
          <InfoField label="应还日期" value={record.due_date} isMissing={fieldMissing('due_date')} />
          <InfoField label="实际归还日期" value={record.return_date} isMissing={fieldMissing('return_date')} />
          <InfoField label="逾期天数" value={record.overdue_days} />
          <InfoField label="逾期费用(元)" value={record.overdue_fee} isMissing={fieldMissing('overdue_fee')} />
          <InfoField label="逾期缴费凭证" value={record.overdue_fee_paid_proof} isMissing={fieldMissing('overdue_fee_paid_proof')} />
          <InfoField label="信息是否齐全" value={record.info_incomplete ? '❌ 不齐' : '✅ 齐全'} />
          <InfoField label="最新证据" value={record.latest_evidence} />
          <InfoField label="最新异常原因" value={record.latest_exception_reason} />
          <InfoField label="重复拦截原因" value={record.block_reason} />
        </div>
        {record.info_incomplete && (
          <div className="mb-4 p-3 rounded-lg bg-amber-50 border-2 border-amber-300">
            <div className="text-xs font-bold text-amber-800 mb-1.5">⚠️ 借阅登记/逾期处理信息不齐，借阅记录停在原队列不流转</div>
            <div className="text-xs text-amber-700 mb-1.5">缺失字段清单（共 {(record.info_missing_fields || []).length} 项）：</div>
            <div className="flex flex-wrap gap-1.5">
              {(record.info_missing_fields || []).map(f => (
                <span key={f} className="px-2 py-0.5 rounded text-xs bg-amber-100 text-amber-800 border border-amber-300 font-semibold">缺：{FIELD_LABEL[f] || f}</span>
              ))}
            </div>
          </div>
        )}
        {(record.latest_evidence || record.latest_exception_reason) && (
          <div className="mb-4 grid grid-cols-2 gap-3">
            {record.latest_evidence && (
              <div className="p-3 rounded-lg bg-blue-50 border border-blue-200">
                <div className="text-xs font-semibold text-blue-700 mb-1">📎 最新证据（latest_evidence）</div>
                <div className="text-sm text-blue-800 break-all">{record.latest_evidence}</div>
              </div>
            )}
            {record.latest_exception_reason && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200">
                <div className="text-xs font-semibold text-rose-700 mb-1">⚠️ 最新异常原因（latest_exception_reason）</div>
                <div className="text-sm text-rose-800">{record.latest_exception_reason}</div>
              </div>
            )}
          </div>
        )}
        <div className="grid grid-cols-3 gap-3 text-xs">
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
            <div className="text-slate-500">借阅登记员</div>
            <div className="text-slate-800 font-semibold mt-0.5">{record.registrar_name || '—'}</div>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
            <div className="text-slate-500">借阅审核主管</div>
            <div className="text-slate-800 font-semibold mt-0.5">{record.reviewer_name || '—'}</div>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
            <div className="text-slate-500">图书馆复核负责人</div>
            <div className="text-slate-800 font-semibold mt-0.5">{record.archivist_name || '—'}</div>
          </div>
        </div>
        {record.remark && (
          <div className="mt-4 p-3 rounded-lg bg-slate-50 border border-slate-200">
            <div className="text-xs text-slate-500">借阅记录备注</div>
            <div className="text-sm text-slate-700 mt-1">{record.remark}</div>
          </div>
        )}
      </div>

      <ActionArea role={role} record={record}
        onAction={(mode, r) => setActionModal({ open: true, mode, record: r })} />

      <div className="card p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <div className="text-sm font-bold text-slate-800">借阅记录审计轨迹（borrow_audit_trails）</div>
            <div className="text-xs text-slate-500 mt-0.5">状态变化可从此时间线完整追溯；与 borrow_record.status 口径唯一</div>
          </div>
          <div className="text-xs text-slate-400">共 {trails.length} 条</div>
        </div>
        <div className="timeline">
          {trails.length === 0 && (
            <div className="text-sm text-slate-400 py-6 text-center">暂无审计轨迹</div>
          )}
          {trails.map(at => {
            const isBlocked = at.from_status === at.to_status &&
              (at.missing_fields_snapshot && at.missing_fields_snapshot.length > 0 ||
               /拦截/.test(at.remark || '') || /信息不齐/.test(at.exception_reason || ''));
            return (
            <div key={at.id} className={`timeline-item ${isBlocked ? 'ring-2 ring-amber-300 rounded-lg p-3 -m-3 my-3 bg-amber-50/40' : ''}`}>
              <div className="flex items-start gap-3">
                <div className="flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${isBlocked ? 'bg-amber-600 text-white' : 'bg-blue-600 text-white'}`}>
                      {isBlocked && '🛑 '}{ACTION_LABEL[at.action_type] || at.action_type}
                      {isBlocked && '（拦截·停原队列）'}
                    </span>
                    <span className="text-xs text-slate-500">
                      <span className="font-medium text-slate-700">{at.operator_name}</span>
                      <span className="mx-1">·</span>
                      {roleLabel(at.operator_role)}
                    </span>
                    <span className="text-[11px] text-slate-400 font-mono">{new Date(at.timestamp).toLocaleString('zh-CN')}</span>
                    <span className="text-[11px] font-mono text-slate-400">audit_id: {at.id}</span>
                  </div>
                  <div className="mt-1.5 text-xs text-slate-600 flex items-center gap-2 flex-wrap">
                    <span>状态流转：</span>
                    <span className={`px-1.5 py-0.5 rounded ${STATUS_COLOR[at.from_status]}`}>{STATUS_LABEL[at.from_status] || at.from_status}</span>
                    <span className={`${isBlocked ? 'text-amber-600 font-bold' : 'text-slate-400'}`}>{isBlocked ? '⊘（停原队列）' : '→'}</span>
                    <span className={`px-1.5 py-0.5 rounded ${STATUS_COLOR[at.to_status]}`}>{STATUS_LABEL[at.to_status] || at.to_status}</span>
                  </div>
                  {at.missing_fields_snapshot && at.missing_fields_snapshot.length > 0 && (
                    <div className="mt-2">
                      <div className="text-[11px] font-semibold text-amber-700 mb-1">操作时刻缺失字段快照（missing_fields_snapshot）：</div>
                      <div className="flex flex-wrap gap-1.5">
                        {at.missing_fields_snapshot.map(f => (
                          <span key={f} className="px-2 py-0.5 rounded text-xs bg-amber-100 text-amber-800 border border-amber-300 font-semibold">
                            缺：{FIELD_LABEL[f] || f}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  {(at.evidence || at.exception_reason || at.remark) && (
                    <div className="mt-2 grid grid-cols-3 gap-2 text-xs">
                      {at.evidence && (
                        <div className="p-2 rounded bg-blue-50 border border-blue-200">
                          <div className="text-blue-600 font-semibold">证据</div>
                          <div className="text-blue-800 mt-0.5 break-all">{at.evidence}</div>
                        </div>
                      )}
                      {at.exception_reason && (
                        <div className="p-2 rounded bg-rose-50 border border-rose-200">
                          <div className="text-rose-600 font-semibold">异常原因</div>
                          <div className="text-rose-800 mt-0.5">{at.exception_reason}</div>
                        </div>
                      )}
                      {at.remark && (
                        <div className={`p-2 rounded ${isBlocked ? 'bg-amber-50 border border-amber-300' : 'bg-slate-50 border border-slate-200'}`}>
                          <div className={`font-semibold ${isBlocked ? 'text-amber-700' : 'text-slate-600'}`}>备注{isBlocked && '（拦截说明）'}</div>
                          <div className={`mt-0.5 ${isBlocked ? 'text-amber-800' : 'text-slate-800'}`}>{at.remark}</div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
            );
          })}
        </div>
      </div>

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
