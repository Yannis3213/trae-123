import React, { useState, useEffect, useMemo } from 'react';
import { apiFetch } from '../lib/api.js';
import {
  STATUS_NAMES,
  STATUS_COLORS,
  FOLLOWUP_TYPE_NAMES,
  URGENCY_NAMES,
  URGENCY_COLORS,
  ROLE_NAMES,
} from '../lib/constants.js';

export default function ListPage({ user, onOpenDetail }) {
  const [orders, setOrders] = useState([]);
  const [counts, setCounts] = useState({ total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [urgencyFilter, setUrgencyFilter] = useState('');
  const [keyword, setKeyword] = useState('');

  const [selectedIds, setSelectedIds] = useState(new Set());
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [batchAction, setBatchAction] = useState('approve');
  const [batchOpinion, setBatchOpinion] = useState('');
  const [batchAuditNote, setBatchAuditNote] = useState('');
  const [batchException, setBatchException] = useState('');
  const [batchResults, setBatchResults] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const [createForm, setCreateForm] = useState({
    customer_name: '',
    loan_no: '',
    loan_amount: '',
    followup_type: 'return_visit',
    urgency: 'normal',
    title: '',
    description: '',
    responsible_person: '',
    deadline: '',
    opinion: '',
    audit_note: '',
  });
  const [users, setUsers] = useState([]);

  const loadList = async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set('status', statusFilter);
      if (typeFilter) params.set('followup_type', typeFilter);
      if (urgencyFilter) params.set('urgency', urgencyFilter);
      if (keyword) params.set('keyword', keyword);
      const [data, us] = await Promise.all([
        apiFetch(`/api/followup?${params.toString()}`),
        apiFetch('/api/users'),
      ]);
      setOrders(data.list);
      setCounts(data.counts);
      setUsers(us);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadList(); }, [statusFilter, typeFilter, urgencyFilter, keyword]);

  const canCreate = user.role === 'registrar' || user.role === 'credit_officer';

  const handleCreateSubmit = async () => {
    const f = createForm;
    if (!f.customer_name.trim()) { alert('客户姓名不能为空'); return; }
    if (!f.loan_no.trim()) { alert('借据号不能为空'); return; }
    if (!f.title.trim()) { alert('标题不能为空'); return; }
    if (!f.responsible_person) { alert('请选择责任人'); return; }
    if (!f.deadline) { alert('请选择截止时间'); return; }
    if (!f.opinion.trim()) { alert('处理意见不能为空'); return; }
    if (!f.audit_note.trim()) { alert('审计备注不能为空'); return; }
    setSubmitting(true);
    try {
      const res = await apiFetch('/api/followup', {
        method: 'POST',
        body: JSON.stringify({
          customer_name: f.customer_name,
          loan_no: f.loan_no,
          loan_amount: Number(f.loan_amount) || 0,
          followup_type: f.followup_type,
          urgency: f.urgency,
          title: f.title,
          description: f.description,
          responsible_person: f.responsible_person,
          deadline: f.deadline + ':00',
          opinion: f.opinion,
          audit_note: f.audit_note,
        }),
      });
      alert('发起成功：' + res.id);
      setShowCreateModal(false);
      setCreateForm({
        customer_name: '', loan_no: '', loan_amount: '',
        followup_type: 'return_visit', urgency: 'normal',
        title: '', description: '', responsible_person: '',
        deadline: '', opinion: '', audit_note: '',
      });
      loadList();
    } catch (err) {
      alert(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const filteredOrders = useMemo(() => orders, [orders]);

  const toggleSelect = (id) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === filteredOrders.length) setSelectedIds(new Set());
    else setSelectedIds(new Set(filteredOrders.map(o => o.id)));
  };

  const handleBatchSubmit = async () => {
    if (selectedIds.size === 0) { alert('请先选择要处理的单据'); return; }
    if (!batchOpinion || !batchAuditNote) { alert('处理意见和审计备注必填'); return; }
    if (batchAction === 'reject' && !batchException) { alert('退回必须填写异常原因'); return; }
    setSubmitting(true);
    try {
      const data = await apiFetch('/api/followup/batch/process', {
        method: 'POST',
        body: JSON.stringify({
          ids: Array.from(selectedIds),
          action: batchAction,
          opinion: batchOpinion,
          audit_note: batchAuditNote,
          exception_reason: batchException,
        }),
      });
      setBatchResults(data);
      if (data.summary.fail === 0) {
        setTimeout(() => {
          setShowBatchModal(false);
          setBatchResults(null);
          setSelectedIds(new Set());
          loadList();
        }, 2000);
      } else {
        loadList();
      }
    } catch (err) {
      alert(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h2 className="text-xl font-bold text-gray-800">贷后跟进单列表</h2>
        <p className="text-sm text-gray-500 mt-1">当前角色：{ROLE_NAMES[user.role] || user.role}</p>
      </div>
      <div className="flex gap-2">
        <button
          onClick={loadList}
          className="px-4 py-2 bg-white border border-gray-300 text-gray-700 text-sm rounded-lg hover:bg-gray-50 font-medium transition"
        >
          刷新
        </button>
        {canCreate && (
          <button
            onClick={() => setShowCreateModal(true)}
            className="px-4 py-2 bg-emerald-600 text-white text-sm rounded-lg hover:bg-emerald-700 font-medium transition"
          >
            + 发起跟进单
          </button>
        )}
        {selectedIds.size > 0 && (
          <button
            onClick={() => setShowBatchModal(true)}
            className="px-4 py-2 bg-blue-600 text-white text-sm rounded-lg hover:bg-blue-700 font-medium transition"
          >
            批量处理 ({selectedIds.size})
          </button>
        )}
      </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
        <StatCard label="总数" value={counts.total} color="gray" />
        <StatCard label="正常" value={counts.normal} color="green" />
        <StatCard label="临期" value={counts.approaching} color="yellow" />
        <StatCard label="逾期" value={counts.overdue} color="red" />
        <StatCard label="待补正" value={counts.pending_correction || 0} color="orange" />
        <StatCard label="办结" value={counts.completed || 0} color="green" />
      </div>

      <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-200">
        <div className="flex flex-wrap gap-3 items-center">
          <FilterSelect label="状态" value={statusFilter} onChange={setStatusFilter} options={[
          { value: '', label: '全部' },
          { value: 'pending_audit', label: '待审核' },
          { value: 'pending_correction', label: '待补正' },
          { value: 'under_review', label: '复核中' },
          { value: 'completed', label: '办结' },
        ]} />
          <FilterSelect label="类型" value={typeFilter} onChange={setTypeFilter} options={[
          { value: '', label: '全部' },
          { value: 'return_visit', label: '贷后回访' },
          { value: 'risk_warning', label: '风险预警' },
          { value: 'collection', label: '催收跟进' },
        ]} />
          <FilterSelect label="紧急度" value={urgencyFilter} onChange={setUrgencyFilter} options={[
          { value: '', label: '全部' },
          { value: 'normal', label: '正常' },
          { value: 'approaching', label: '临期' },
          { value: 'overdue', label: '逾期' },
        ]} />
          <input
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="搜索客户/借据号/单号"
            className="flex-1 min-w-[200px] px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
          />
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">{error}</div>
      )}

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-gray-400">加载中...</div>
        ) : filteredOrders.length === 0 ? (
          <div className="p-12 text-center text-gray-400">暂无数据</div>
        ) : (
          <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-4 py-3 text-left w-10">
                <input
                  type="checkbox"
                  checked={selectedIds.size === filteredOrders.length && filteredOrders.length > 0}
                  onChange={toggleSelectAll}
                  className="w-4 h-4"
                />
                </th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">单号</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">客户</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">借据号</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">类型</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">金额</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">状态</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">紧急度</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">截止时间</th>
                <th className="px-4 py-3 text-left font-medium text-gray-600">处理人</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredOrders.map((o) => (
                <tr
                  key={o.id}
                  onClick={() => onOpenDetail(o.id)}
                  className="hover:bg-blue-50 cursor-pointer transition"
                >
                  <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      checked={selectedIds.has(o.id)}
                      onChange={() => toggleSelect(o.id)}
                      className="w-4 h-4"
                    />
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-gray-700">{o.id}</td>
                  <td className="px-4 py-3 font-medium text-gray-800">{o.customer_name}</td>
                  <td className="px-4 py-3 text-gray-600">{o.loan_no}</td>
                  <td className="px-4 py-3">
                    <span className="px-2 py-1 rounded text-xs font-medium bg-indigo-100 text-indigo-700">
                      {FOLLOWUP_TYPE_NAMES[o.followup_type]}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-700 font-medium">¥{o.loan_amount?.toLocaleString()}</td>
                  <td className="px-4 py-3">
                    <span className={`px-2.5 py-1 rounded text-xs font-medium ${STATUS_COLORS[o.status] || ''}`}>
                      {STATUS_NAMES[o.status]}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`px-2.5 py-1 rounded text-xs font-medium ${URGENCY_COLORS[o.urgency] || ''}`}>
                      {URGENCY_NAMES[o.urgency]}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-600 text-xs">{o.deadline?.replace('T', ' ').slice(0, 16)}</td>
                  <td className="px-4 py-3 text-gray-600 text-xs">
                    <div>{o.current_handler_name}</div>
                    <div className="text-gray-400">{o.current_role_name}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
          )}
      </div>

      {showBatchModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl p-6 w-full max-w-lg">
            <h3 className="text-lg font-bold text-gray-800 mb-4">
              批量处理 <span className="text-blue-600">({selectedIds.size})</span>
            </h3>
            {batchResults ? (
                <div className="space-y-3">
                  <div className="bg-gray-50 rounded-lg p-4 space-y-2">
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-600">总数</span>
                      <span className="font-medium">{batchResults.summary.total}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-600">成功</span>
                      <span className="font-medium text-green-600">{batchResults.summary.success}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-600">失败</span>
                      <span className="font-medium text-red-600">{batchResults.summary.fail}</span>
                    </div>
                  </div>
                  <div className="max-h-60 overflow-y-auto space-y-2">
                    {batchResults.results.map((r, i) => (
                      <div
                        key={i}
                        className={`p-3 rounded-lg text-sm ${r.success ? 'bg-green-50 text-green-800 border border-green-100' : 'bg-red-50 text-red-800 border border-red-100'}`}
                      >
                        <div className="flex justify-between items-center">
                          <span className="font-mono font-medium">{r.id}</span>
                          <span className="text-xs">{r.success ? '✓ ' + (r.message || '成功') : '✗ ' + (r.error || '失败')}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="flex justify-end pt-2">
                    <button
                      onClick={() => { setShowBatchModal(false); setBatchResults(null); if (batchResults.summary.fail === 0) setSelectedIds(new Set()); loadList(); }}
                      className="px-5 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700"
                    >
                      关闭
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">处理动作</label>
                    <select
                      value={batchAction}
                      onChange={(e) => setBatchAction(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                    >
                      <option value="approve">通过（审核通过/复核归档）</option>
                      <option value="reject">退回（退回补正）</option>
                      <option value="archive">归档（仅复核中）</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">处理意见 *</label>
                    <textarea
                      value={batchOpinion}
                      onChange={(e) => setBatchOpinion(e.target.value)}
                      rows={2}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                      placeholder="请输入处理意见"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">审计备注 *</label>
                    <textarea
                      value={batchAuditNote}
                      onChange={(e) => setBatchAuditNote(e.target.value)}
                      rows={2}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                      placeholder="请输入审计备注"
                    />
                  </div>
                  {batchAction === 'reject' && (
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">异常原因（退回必填）</label>
                      <textarea
                        value={batchException}
                        onChange={(e) => setBatchException(e.target.value)}
                        rows={2}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                        placeholder="请输入异常原因"
                      />
                    </div>
                  )}
                  <div className="flex gap-3 justify-end pt-2">
                    <button
                      onClick={() => setShowBatchModal(false)}
                      className="px-5 py-2 bg-gray-100 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-200"
                    >
                      取消
                    </button>
                    <button
                      onClick={handleBatchSubmit}
                      disabled={submitting}
                      className="px-5 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
                    >
                      {submitting ? '处理中...' : '确认批量处理'}
                    </button>
                  </div>
                </div>
              )}
          </div>
        </div>
      )}

      {showCreateModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-gray-800 mb-4">发起贷后跟进单</h3>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">客户姓名 *</label>
                <input
                  value={createForm.customer_name}
                  onChange={(e) => setCreateForm({ ...createForm, customer_name: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                  placeholder="如：张伟"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">借据号 *</label>
                <input
                  value={createForm.loan_no}
                  onChange={(e) => setCreateForm({ ...createForm, loan_no: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                  placeholder="如：JK2026060001"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">贷款金额（元）</label>
                <input
                  type="number"
                  value={createForm.loan_amount}
                  onChange={(e) => setCreateForm({ ...createForm, loan_amount: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                  placeholder="如：500000"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">跟进类型 *</label>
                <select
                  value={createForm.followup_type}
                  onChange={(e) => setCreateForm({ ...createForm, followup_type: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                >
                  <option value="return_visit">贷后回访</option>
                  <option value="risk_warning">风险预警</option>
                  <option value="collection">催收跟进</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">紧急度</label>
                <select
                  value={createForm.urgency}
                  onChange={(e) => setCreateForm({ ...createForm, urgency: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                >
                  <option value="normal">正常</option>
                  <option value="approaching">临期</option>
                  <option value="overdue">逾期</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">责任人 *</label>
                <select
                  value={createForm.responsible_person}
                  onChange={(e) => setCreateForm({ ...createForm, responsible_person: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                >
                  <option value="">请选择责任人</option>
                  {users.map(u => (
                    <option key={u.id} value={u.id}>{u.name} ({u.roleName})</option>
                  ))}
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">标题 *</label>
                <input
                  value={createForm.title}
                  onChange={(e) => setCreateForm({ ...createForm, title: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                  placeholder="请输入跟进单标题"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">截止时间 *</label>
                <input
                  type="datetime-local"
                  value={createForm.deadline}
                  onChange={(e) => setCreateForm({ ...createForm, deadline: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">跟进详情描述</label>
                <textarea
                  rows={3}
                  value={createForm.description}
                  onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                  placeholder="请描述贷后跟进具体事项"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">处理意见 *</label>
                <textarea
                  rows={2}
                  value={createForm.opinion}
                  onChange={(e) => setCreateForm({ ...createForm, opinion: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                  placeholder="请输入发起处理意见"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">审计备注 *</label>
                <textarea
                  rows={2}
                  value={createForm.audit_note}
                  onChange={(e) => setCreateForm({ ...createForm, audit_note: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                  placeholder="请输入审计备注（留痕）"
                />
              </div>
            </div>
            <div className="flex gap-3 justify-end pt-5">
              <button
                onClick={() => setShowCreateModal(false)}
                className="px-5 py-2 bg-gray-100 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-200"
              >
                取消
              </button>
              <button
                onClick={handleCreateSubmit}
                disabled={submitting}
                className="px-5 py-2 bg-emerald-600 text-white rounded-lg text-sm font-medium hover:bg-emerald-700 disabled:opacity-50"
              >
                {submitting ? '提交中...' : '确认发起'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value, color }) {
  const colors = {
    gray: 'from-gray-50 to-gray-100 text-gray-700',
    green: 'from-green-50 to-green-100 text-green-700',
    yellow: 'from-yellow-50 to-yellow-100 text-yellow-700',
    red: 'from-red-50 to-red-100 text-red-700',
    orange: 'from-orange-50 to-orange-100 text-orange-700',
    blue: 'from-blue-50 to-blue-100 text-blue-700',
  };
  return (
    <div className={`bg-gradient-to-br ${colors[color]} rounded-xl p-4 border border-gray-100`}>
      <div className="text-xs opacity-75">{label}</div>
      <div className="text-2xl font-bold mt-1">{value ?? 0}</div>
    </div>
  );
}

function FilterSelect({ label, value, onChange, options }) {
  return (
    <div>
      <label className="block text-xs text-gray-500 mb-1">{label}</label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="px-3 py-2 border border-gray-300 rounded-lg text-sm min-w-[110px]"
      >
        {options.map((o, i) => (
          <option key={i} value={o.value}>{o.label}</option>
        ))}
      </select>
    </div>
  );
}
