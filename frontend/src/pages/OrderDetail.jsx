import { h } from 'preact';
import { useState, useEffect } from 'preact/hooks';
import { route } from 'preact-router';
import { api, STATUS_LIST, CATEGORY_LIST, ROLE_NAME } from '../api.js';

function StatusModal({ order, user, onClose, onSuccess, showToast }) {
  const [status, setStatus] = useState(order.status);
  const [remark, setRemark] = useState('');
  const [loading, setL] = useState(false);

  const allowedMap = {
    customer_service: { '待签收': ['待签收', '异常回传'] },
    maintenance_supervisor: { '待签收': ['异常回传', '签收完成'], '异常回传': ['异常回传', '签收完成'] },
    project_manager: { '异常回传': ['异常回传', '签收完成'], '签收完成': ['签收完成', '异常回传'] }
  };
  const allowed = allowedMap[user.role]?.[order.status] || [];

  const submit = async () => {
    setL(true);
    try {
      await api.updateStatus(order.id, { status, remark, version: order.version });
      showToast(`状态变更为 [${status}] 成功`, 'success');
      onSuccess();
    } catch (e) { showToast(e.message, 'error'); }
    finally { setL(false); }
  };

  return (
    <div class="modal-mask" onClick={e => e.target === e.currentTarget && onClose()}>
      <div class="modal sm">
        <div class="modal-header">
          <span>{ROLE_NAME[user.role]} · 状态流转</span>
          <button class="link-btn" onClick={onClose}>✕</button>
        </div>
        <div class="modal-body">
          <div style={{fontSize:12,color:'#909399',marginBottom:12}}>
            巡检整改单：<strong style={{color:'#303133'}}>{order.order_no}</strong> · 当前版本：
            <strong style={{color:'#409eff'}}>v{order.version}</strong> · 当前状态：
            <span class={`status-tag ${order.status}`} style={{marginLeft:4}}>{order.status}</span>
          </div>
          <div class="form-row">
            <div class="field">
              <label>目标状态<span class="req">*</span></label>
              <select value={status} onChange={e => setStatus(e.target.value)}>
                {allowed.map(s => <option key={s} value={s}>{s}{s === order.status ? ' (保持不变)' : ''}</option>)}
              </select>
              <div style={{fontSize:11,color:'#f56c6c',marginTop:4}}>
                允许变更：{allowed.length ? allowed.join(' / ') : '无权限变更'}
              </div>
            </div>
          </div>
          <div class="form-row full">
            <div class="field">
              <label>审计备注（写入版本 v{order.version + 1} 的审计轨迹）</label>
              <textarea value={remark} onInput={e => setRemark(e.target.value)}
                placeholder="请描述状态变更原因，该备注会写入审计轨迹和巡检整改单审计备注栏" />
            </div>
          </div>
        </div>
        <div class="modal-footer">
          <button onClick={onClose}>取消</button>
          <button class="primary" onClick={submit} disabled={loading || allowed.length === 0}>
            {loading ? '提交中...' : '确认流转'}
          </button>
        </div>
      </div>
    </div>
  );
}

function EditModal({ order, user, onClose, onSuccess, showToast }) {
  const [f, setF] = useState({
    title: order.title, description: order.description || '', location: order.location || '',
    category: order.category,
    evidence_summary: order.evidence_summary || '',
    hidden_danger_summary: order.hidden_danger_summary || '',
    recheck_summary: order.recheck_summary || ''
  });
  const [loading, setL] = useState(false);
  const set = (k, v) => setF({ ...f, [k]: v });

  const submit = async () => {
    if (!f.title.trim()) return showToast('整改单标题不能为空', 'warning');
    setL(true);
    try {
      await api.updateOrder(order.id, { ...f, version: order.version });
      showToast(`编辑成功，版本 v${order.version} → v${order.version + 1}`, 'success');
      onSuccess();
    } catch (e) { showToast(e.message, 'error'); }
    finally { setL(false); }
  };

  const canEditMap = {
    customer_service: true,
    maintenance_supervisor: ['待签收', '异常回传'].includes(order.status),
    project_manager: ['异常回传', '签收完成'].includes(order.status)
  };
  const canEdit = canEditMap[user.role];

  return (
    <div class="modal-mask" onClick={e => e.target === e.currentTarget && onClose()}>
      <div class="modal">
        <div class="modal-header">
          <span>编辑巡检整改单 · 版本 v{order.version} → v{order.version + 1}</span>
          <button class="link-btn" onClick={onClose}>✕</button>
        </div>
        <div class="modal-body">
          {!canEdit && <div style={{padding:10,background:'#fef0f0',color:'#f56c6c',borderRadius:4,marginBottom:14,fontSize:12}}>
            警告：{ROLE_NAME[user.role]} 在此状态下编辑可能造成状态冲突，请谨慎操作。
          </div>}
          <div class="form-row">
            <div class="field">
              <label>整改单标题<span class="req">*</span></label>
              <input value={f.title} onInput={e => set('title', e.target.value)} />
            </div>
            <div class="field">
              <label>类别<span class="req">*</span></label>
              <select value={f.category} onChange={e => set('category', e.target.value)}>
                {CATEGORY_LIST.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>
          <div class="form-row">
            <div class="field"><label>地点</label><input value={f.location} onInput={e => set('location', e.target.value)} /></div>
          </div>
          <div class="form-row full">
            <div class="field"><label>问题描述</label>
              <textarea value={f.description} onInput={e => set('description', e.target.value)} />
            </div>
          </div>

          <div class="section-title">证据摘要</div>
          <div class="form-row full">
            <div class="field"><label>证据摘要（公共巡检入口）</label>
              <textarea value={f.evidence_summary} onInput={e => set('evidence_summary', e.target.value)} />
            </div>
          </div>
          <div class="form-row full">
            <div class="field"><label>隐患摘要（隐患整改入口）</label>
              <textarea value={f.hidden_danger_summary} onInput={e => set('hidden_danger_summary', e.target.value)} />
            </div>
          </div>
          <div class="form-row full">
            <div class="field"><label>复查摘要（复查关闭入口）</label>
              <textarea value={f.recheck_summary} onInput={e => set('recheck_summary', e.target.value)} />
            </div>
          </div>
        </div>
        <div class="modal-footer">
          <button onClick={onClose}>取消</button>
          <button class="primary" onClick={submit} disabled={loading}>
            {loading ? '保存中...' : '保存修改'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function OrderDetail({ showToast, user, matches }) {
  const id = parseInt(matches.id);
  const [order, setOrder] = useState(null);
  const [audits, setAudits] = useState([]);
  const [loading, setL] = useState(true);
  const [showStatus, setShowStatus] = useState(false);
  const [showEdit, setShowEdit] = useState(false);

  useEffect(() => {
    document.querySelector('.header') && (document.querySelector('.header').textContent = '巡检整改单详情');
    load();
  }, [id]);

  const load = async () => {
    setL(true);
    try {
      const [o, a] = await Promise.all([api.getOrder(id), api.getOrderAudit(id)]);
      setOrder(o.data);
      setAudits(a.data.trails);
    } catch (e) { showToast(e.message, 'error'); }
    finally { setL(false); }
  };

  if (loading && !order) return <div class="content"><div class="empty">加载中...</div></div>;
  if (!order) return <div class="content"><div class="empty">巡检整改单不存在</div></div>;

  return (
    <div class="content">
      <div class="page-title">
        巡检整改单详情
        <span class="sub">单号：{order.order_no} · v{order.version} ·
          <span class={`status-tag ${order.status}`} style={{marginLeft:6}}>{order.status}</span>
        </span>
      </div>

      <div class="card">
        <div class="toolbar">
          <button onClick={() => route('/orders')}>← 返回列表</button>
          <div class="spacer" />
          {user.role !== 'project_manager' && (
            <button class="warning" onClick={() => setShowEdit(true)}>编辑信息</button>
          )}
          <button class="primary" onClick={() => setShowStatus(true)}>状态流转</button>
          <button onClick={() => route('/audit')}>查看全部审计</button>
        </div>

        <div class="section-title">基础信息</div>
        <div class="detail-grid">
          <div class="item"><div class="k">整改单号</div><div class="v" style={{fontFamily:'monospace'}}>{order.order_no}</div></div>
          <div class="item"><div class="k">版本</div><div class="v">v{order.version}</div></div>
          <div class="item"><div class="k">标题</div><div class="v">{order.title}</div></div>
          <div class="item"><div class="k">类别</div><div class="v"><span class={`category-tag ${order.category}`}>{order.category}</span></div></div>
          <div class="item"><div class="k">地点</div><div class="v">{order.location || '-'}</div></div>
          <div class="item"><div class="k">状态</div><div class="v"><span class={`status-tag ${order.status}`}>{order.status}</span></div></div>
          <div class="item"><div class="k">当前处理人</div><div class="v">{order.current_handler || '-'}</div></div>
          <div class="item"><div class="k">创建人</div><div class="v">{order.created_by}</div></div>
          <div class="item"><div class="k">创建时间</div><div class="v">{order.created_at}</div></div>
          <div class="item"><div class="k">更新时间</div><div class="v">{order.updated_at}</div></div>
        </div>

        <div class="detail-grid full">
          <div class="item"><div class="k">问题描述</div><div class="v">{order.description || '-'}</div></div>
        </div>

        <div class="section-title">证据摘要 · 详情入口</div>
        <div class="detail-grid full">
          <div class="item">
            <div class="k"><span class="category-tag">公共巡检</span>证据</div>
            <div class="v">{order.evidence_summary || <span style={{color:'#f56c6c'}}>⚠ 缺证据</span>}</div>
          </div>
          <div class="item">
            <div class="k"><span class="category-tag 隐患整改">隐患整改</span>摘要</div>
            <div class="v">{order.hidden_danger_summary || <span style={{color:'#f56c6c'}}>⚠ 缺证据</span>}</div>
          </div>
          <div class="item">
            <div class="k"><span class="category-tag 复查关闭">复查关闭</span>摘要</div>
            <div class="v">{order.recheck_summary || <span style={{color:'#f56c6c'}}>⚠ 缺证据</span>}</div>
          </div>
        </div>

        {order.audit_remark && (
          <>
            <div class="section-title">审计备注</div>
            <div style={{padding:10,background:'#f5f7fa',borderRadius:4,fontSize:13,color:'#606266'}}>
              {order.audit_remark}
            </div>
          </>
        )}
      </div>

      <div class="card">
        <div class="card-title">审计轨迹（共 {audits.length} 条 · 版本/状态/操作人全记录）</div>
        {audits.length === 0 && <div class="empty">暂无审计轨迹</div>}
        <div class="timeline">
          {audits.map(a => (
            <div key={a.id} class={`timeline-item ${a.action}`}>
              <div class="time">{a.created_at}</div>
              <div class="action">
                {a.action}
                <span class="badge">{a.operator} ({ROLE_NAME[a.operator_role] || a.operator_role})</span>
                {a.old_version != null && a.new_version != null && (
                  <span class="badge">v{a.old_version} → v{a.new_version}</span>
                )}
              </div>
              <div class="meta">
                {a.from_status && a.to_status && (
                  <>
                    状态：
                    {a.from_status === a.to_status
                      ? <span class={`status-tag ${a.from_status}`}>{a.from_status}（未变）</span>
                      : <>
                        <span class={`status-tag ${a.from_status}`}>{a.from_status}</span>
                        <span style={{margin:'0 6px'}}>→</span>
                        <span class={`status-tag ${a.to_status}`}>{a.to_status}</span>
                      </>
                    }
                  </>
                )}
              </div>
              {a.remark && <div class="remark">📝 {a.remark}</div>}
            </div>
          ))}
        </div>
      </div>

      {showStatus && (
        <StatusModal order={order} user={user} onClose={() => setShowStatus(false)}
          onSuccess={() => { setShowStatus(false); load(); }} showToast={showToast} />
      )}
      {showEdit && (
        <EditModal order={order} user={user} onClose={() => setShowEdit(false)}
          onSuccess={() => { setShowEdit(false); load(); }} showToast={showToast} />
      )}
    </div>
  );
}
