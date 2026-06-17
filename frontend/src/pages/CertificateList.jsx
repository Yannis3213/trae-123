import { useState, useEffect } from 'preact/hooks';
import { route } from 'preact-router';
import { api } from '../api.js';
import Modal from '../components/Modal.jsx';
import CreateCertificateModal from '../components/CreateCertificateModal.jsx';
import ProcessCertificateModal from '../components/ProcessCertificateModal.jsx';

const STATUSES = ['全部', '待签收', '异常回传', '签收完成', '顺利办结', '缺料', '超时', '退回补正', '状态冲突'];
const WARNINGS = ['全部', '红色预警', '橙色预警', '黄色预警', '无'];

export default function CertificateList({ user, showToast }) {
  const [list, setList] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState({ status: '', role: user.role, warningLevel: '' });
  const [selected, setSelected] = useState([]);
  const [showCreate, setShowCreate] = useState(false);
  const [showProcess, setShowProcess] = useState(null);
  const [showBatchProcess, setShowBatchProcess] = useState(false);
  const [batchResult, setBatchResult] = useState(null);

  const loadList = async () => {
    setLoading(true);
    try {
      const data = await api.listCertificates({
        status: filter.status || undefined,
        role: filter.role || undefined,
        warningLevel: filter.warningLevel || undefined,
      });
      setList(data);
    } catch (e) {
      showToast(e.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const loadUsers = async () => {
    try {
      const data = await api.getUsers();
      setUsers(data);
    } catch (e) {}
  };

  useEffect(() => {
    loadList();
    loadUsers();
  }, [filter.status, filter.role, filter.warningLevel]);

  const handleCreate = async (form) => {
    try {
      await api.createCertificate(form);
      showToast('证书申请单新建成功', 'success');
      setShowCreate(false);
      loadList();
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  const handleProcess = async (payload) => {
    try {
      await api.processCertificate(showProcess.id, payload);
      showToast(`处理成功：${payload.targetStatus}`, 'success');
      setShowProcess(null);
      loadList();
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  const handleBatchProcess = async (payload) => {
    try {
      const res = await api.batchProcess(selected, payload);
      const successCount = res.success?.length || 0;
      const failedCount = res.failed?.length || 0;
      setBatchResult(res);
      setShowBatchProcess(false);
      setSelected([]);
      loadList();
      try { await api.refreshWarnings(); } catch (_) {}
      const msg = `批量处理完成：成功 ${successCount} 条，失败 ${failedCount} 条`;
      showToast(msg, failedCount === 0 ? 'success' : 'warning');
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  const toggleSelect = (id) => {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const toggleSelectAll = () => {
    if (selected.length === list.length) setSelected([]);
    else setSelected(list.map((x) => x.id));
  };

  const canCreate = user.role === '招生顾问';

  return (
    <div>
      <div class="page-header">
        <div>
          <div class="page-title">📋 证书申请单列表</div>
          <div class="page-subtitle">当前视角：{user.role}（{user.realName}）</div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button class="btn btn-default" onClick={loadList} disabled={loading}>
            🔄 刷新
          </button>
          {canCreate && (
            <button class="btn btn-primary" onClick={() => setShowCreate(true)}>
              + 新建证书申请单
            </button>
          )}
        </div>
      </div>

      <div class="card">
        <div class="filter-bar">
          <label>
            状态筛选：
            <select
              value={filter.status}
              onInput={(e) => setFilter((f) => ({ ...f, status: e.target.value }))}
            >
              {STATUSES.map((s) => (
                <option key={s} value={s === '全部' ? '' : s}>{s}</option>
              ))}
            </select>
          </label>
          <label>
            岗位视角：
            <select
              value={filter.role}
              onInput={(e) => setFilter((f) => ({ ...f, role: e.target.value }))}
            >
              <option value="">全部岗位</option>
              <option value="招生顾问">招生顾问</option>
              <option value="教务主管">教务主管</option>
              <option value="校务负责人">校务负责人</option>
            </select>
          </label>
          <label>
            预警等级：
            <select
              value={filter.warningLevel}
              onInput={(e) => setFilter((f) => ({ ...f, warningLevel: e.target.value }))}
            >
              {WARNINGS.map((w) => (
                <option key={w} value={w === '全部' ? '' : w}>{w}</option>
              ))}
            </select>
          </label>
          <span style={{ color: '#909399', marginLeft: 'auto' }}>
            共 {list.length} 条
          </span>
        </div>

        {selected.length > 0 && (
          <div class="batch-bar">
            <span>已选 <strong>{selected.length}</strong> 条证书申请单</span>
            <button class="btn btn-sm btn-primary" onClick={() => setShowBatchProcess(true)}>
              批量处理
            </button>
            <button class="btn btn-sm btn-default" onClick={() => setSelected([])}>
              取消选择
            </button>
          </div>
        )}

        <table>
          <thead>
            <tr>
              <th style={{ width: 40 }}>
                <input
                  type="checkbox"
                  checked={list.length > 0 && selected.length === list.length}
                  onChange={toggleSelectAll}
                />
              </th>
              <th>申请单号</th>
              <th>学生姓名</th>
              <th>证书类型</th>
              <th>状态</th>
              <th>优先级</th>
              <th>责任人</th>
              <th>当前处理人</th>
              <th>截止时间</th>
              <th>预警等级</th>
              <th>异常标签</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={12} style={{ textAlign: 'center', padding: 40, color: '#909399' }}>加载中...</td></tr>
            ) : list.length === 0 ? (
              <tr><td colSpan={12} style={{ textAlign: 'center', padding: 40, color: '#909399' }}>暂无证书申请单数据</td></tr>
            ) : (
              list.map((app) => (
                <tr key={app.id}>
                  <td>
                    <input
                      type="checkbox"
                      checked={selected.includes(app.id)}
                      onChange={() => toggleSelect(app.id)}
                    />
                  </td>
                  <td>
                    <button
                      class="link-btn"
                      onClick={() => route(`/cert/${app.id}`)}
                    >
                      {app.applicationNo}
                    </button>
                  </td>
                  <td>{app.studentName}</td>
                  <td>{app.certificateType}（{app.certificateLevel}）</td>
                  <td>
                    <span class={`tag tag-status-${app.status}`}>{app.status}</span>
                  </td>
                  <td>
                    <span class={`tag tag-priority-${app.priority}`}>{app.priority}</span>
                  </td>
                  <td>{app.responsiblePerson}</td>
                  <td>
                    <span class="tag tag-role">{app.currentHandler}（{app.currentHandlerRole}）</span>
                  </td>
                  <td>{app.deadline}</td>
                  <td>
                    <span class={`tag tag-warning-${app.warningLevel}`}>{app.warningLevel}</span>
                  </td>
                  <td>
                    {app.exceptionTag ? (
                      <span class="tag tag-exception">{app.exceptionTag}</span>
                    ) : (
                      <span style={{ color: '#c0c4cc' }}>-</span>
                    )}
                  </td>
                  <td>
                    <div class="action-btns">
                      <button
                        class="btn btn-sm btn-default"
                        onClick={() => route(`/cert/${app.id}`)}
                      >
                        详情
                      </button>
                      <button
                        class="btn btn-sm btn-primary"
                        onClick={() => setShowProcess(app)}
                      >
                        处理
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {showCreate && (
        <Modal
          title="新建证书申请单"
          onClose={() => setShowCreate(false)}
          width={640}
        >
          <CreateCertificateModal
            onClose={() => setShowCreate(false)}
            onSuccess={handleCreate}
            users={users}
          />
        </Modal>
      )}

      {showProcess && (
        <Modal
          title="处理证书申请单"
          onClose={() => setShowProcess(null)}
          width={640}
        >
          <ProcessCertificateModal
            app={showProcess}
            user={user}
            users={users}
            onClose={() => setShowProcess(null)}
            onSuccess={handleProcess}
          />
        </Modal>
      )}

      {showBatchProcess && (
        <Modal
          title={`批量处理（${selected.length} 条）`}
          onClose={() => setShowBatchProcess(false)}
          width={640}
        >
          <ProcessCertificateModal
            user={user}
            users={users}
            selectedIds={selected}
            selectedApps={list.filter((x) => selected.includes(x.id))}
            onClose={() => setShowBatchProcess(false)}
            onSuccess={handleBatchProcess}
          />
        </Modal>
      )}

      {batchResult && (
        <Modal
          title={`批量处理结果：成功 ${batchResult.success?.length || 0} 条，失败 ${batchResult.failed?.length || 0} 条`}
          onClose={() => setBatchResult(null)}
          width={720}
        >
          <div style={{ maxHeight: '70vh', overflow: 'auto' }}>
            {batchResult.success?.length > 0 && (
              <div style={{ marginBottom: 16 }}>
                <div style={{ fontSize: 14, fontWeight: 600, color: '#67c23a', marginBottom: 8 }}>
                  ✅ 成功处理（{batchResult.success.length} 条）
                </div>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr style={{ background: '#f5f7fa' }}>
                      <th style={{ padding: '8px 10px', textAlign: 'left', border: '1px solid #ebeef5' }}>申请单号</th>
                      <th style={{ padding: '8px 10px', textAlign: 'left', border: '1px solid #ebeef5' }}>当前状态</th>
                      <th style={{ padding: '8px 10px', textAlign: 'left', border: '1px solid #ebeef5' }}>流转后状态</th>
                      <th style={{ padding: '8px 10px', textAlign: 'left', border: '1px solid #ebeef5' }}>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {batchResult.success.map((s) => (
                      <tr key={s.id}>
                        <td style={{ padding: '8px 10px', border: '1px solid #ebeef5' }}>
                          <button class="link-btn" onClick={() => { setBatchResult(null); route(`/cert/${s.id}`); }}>
                            {s.applicationNo}
                          </button>
                        </td>
                        <td style={{ padding: '8px 10px', border: '1px solid #ebeef5' }}>
                          <span class={`tag tag-status-${s.currentStatus}`}>{s.currentStatus}</span>
                        </td>
                        <td style={{ padding: '8px 10px', border: '1px solid #ebeef5' }}>
                          <span class={`tag tag-status-${s.toStatus}`}>{s.toStatus}</span>
                        </td>
                        <td style={{ padding: '8px 10px', border: '1px solid #ebeef5' }}>
                          <button class="link-btn" onClick={() => { setBatchResult(null); route(`/cert/${s.id}`); }}>
                            查看详情
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {batchResult.failed?.length > 0 && (
              <div>
                <div style={{ fontSize: 14, fontWeight: 600, color: '#f56c6c', marginBottom: 8 }}>
                  ❌ 处理失败（{batchResult.failed.length} 条）
                </div>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr style={{ background: '#fef0f0' }}>
                      <th style={{ padding: '8px 10px', textAlign: 'left', border: '1px solid #ebeef5' }}>申请单号</th>
                      <th style={{ padding: '8px 10px', textAlign: 'left', border: '1px solid #ebeef5' }}>当前状态</th>
                      <th style={{ padding: '8px 10px', textAlign: 'left', border: '1px solid #ebeef5' }}>目标状态</th>
                      <th style={{ padding: '8px 10px', textAlign: 'left', border: '1px solid #ebeef5' }}>操作者</th>
                      <th style={{ padding: '8px 10px', textAlign: 'left', border: '1px solid #ebeef5' }}>失败类型</th>
                      <th style={{ padding: '8px 10px', textAlign: 'left', border: '1px solid #ebeef5' }}>失败原因</th>
                      <th style={{ padding: '8px 10px', textAlign: 'left', border: '1px solid #ebeef5' }}>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {batchResult.failed.map((f) => (
                      <tr key={f.id}>
                        <td style={{ padding: '8px 10px', border: '1px solid #ebeef5' }}>
                          <button class="link-btn" onClick={() => { setBatchResult(null); route(`/cert/${f.id}`); }}>
                            {f.applicationNo}
                          </button>
                        </td>
                        <td style={{ padding: '8px 10px', border: '1px solid #ebeef5' }}>
                          <span class={`tag tag-status-${f.currentStatus}`}>{f.currentStatus}</span>
                        </td>
                        <td style={{ padding: '8px 10px', border: '1px solid #ebeef5' }}>
                          <span class={`tag tag-status-${f.targetStatus}`}>{f.targetStatus}</span>
                        </td>
                        <td style={{ padding: '8px 10px', border: '1px solid #ebeef5' }}>
                          {f.operator}（{f.operatorRole}）
                        </td>
                        <td style={{ padding: '8px 10px', border: '1px solid #ebeef5' }}>
                          <span class={`tag tag-priority-${f.failureType === '已最终办结' ? '高' : '中'}`}>
                            {f.failureType}
                          </span>
                        </td>
                        <td style={{ padding: '8px 10px', border: '1px solid #ebeef5', color: '#f56c6c', maxWidth: 280 }}>
                          {f.error}
                        </td>
                        <td style={{ padding: '8px 10px', border: '1px solid #ebeef5' }}>
                          <button class="link-btn" onClick={() => { setBatchResult(null); route(`/cert/${f.id}`); }}>
                            查看详情
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <div class="modal-footer" style={{ padding: '12px 0 0', margin: '20px 0 0', borderTop: '1px solid #ebeef5', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button class="btn btn-primary" onClick={() => setBatchResult(null)}>
              确定
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
