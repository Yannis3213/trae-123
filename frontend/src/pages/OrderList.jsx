import { h } from 'preact';
import { useState, useEffect } from 'preact/hooks';
import { route } from 'preact-router';
import { api, STATUS_LIST, CATEGORY_LIST } from '../api.js';

function CreateModal({ onClose, onSuccess, showToast }) {
  const [f, setF] = useState({
    title: '', description: '', location: '', category: '公共巡检',
    current_handler: '', evidence_summary: '', hidden_danger_summary: '', recheck_summary: ''
  });
  const [handlers, setH] = useState([]);
  const [loading, setL] = useState(false);

  useEffect(() => {
    api.getHandlers('maintenance_supervisor').then(r => setH(r.data)).catch(e => showToast(e.message, 'error'));
  }, []);

  const set = (k, v) => setF({ ...f, [k]: v });
  const submit = async () => {
    if (!f.title.trim()) return showToast('整改单标题不能为空', 'warning');
    setL(true);
    try {
      await api.createOrder(f);
      showToast('创建成功', 'success');
      onSuccess();
    } catch (e) { showToast(e.message, 'error'); }
    finally { setL(false); }
  };

  return (
    <div class="modal-mask" onClick={e => e.target === e.currentTarget && onClose()}>
      <div class="modal">
        <div class="modal-header">
          <span>客服管家 · 创建巡检整改单</span>
          <button class="link-btn" onClick={onClose}>✕</button>
        </div>
        <div class="modal-body">
          <div class="form-row">
            <div class="field">
              <label>整改单标题<span class="req">*</span></label>
              <input value={f.title} onInput={e => set('title', e.target.value)} placeholder="例：1号楼消防通道堵塞" />
            </div>
            <div class="field">
              <label>类别<span class="req">*</span></label>
              <select value={f.category} onChange={e => set('category', e.target.value)}>
                {CATEGORY_LIST.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>
          <div class="form-row">
            <div class="field">
              <label>地点</label>
              <input value={f.location} onInput={e => set('location', e.target.value)} placeholder="例：1号楼B1层停车场" />
            </div>
            <div class="field">
              <label>当前处理人（维修主管）</label>
              <select value={f.current_handler} onChange={e => set('current_handler', e.target.value)}>
                <option value="">暂不指定</option>
                {handlers.map(h => <option key={h.username} value={h.username}>{h.name} ({h.username})</option>)}
              </select>
            </div>
          </div>
          <div class="form-row full">
            <div class="field">
              <label>问题描述</label>
              <textarea value={f.description} onInput={e => set('description', e.target.value)} placeholder="详细描述巡检整改单问题" />
            </div>
          </div>

          <div class="section-title">证据摘要（按类别填写，对应页面入口）</div>
          <div class="form-row full">
            <div class="field">
              <label>证据摘要 <span style={{color:'#e6a23c'}}>[公共巡检必填]</span></label>
              <textarea value={f.evidence_summary} onInput={e => set('evidence_summary', e.target.value)}
                placeholder="公共巡检发现问题的证据描述，如：消防通道堆物照片3张、巡检记录截图" />
            </div>
          </div>
          <div class="form-row full">
            <div class="field">
              <label>隐患摘要 <span style={{color:'#e6a23c'}}>[隐患整改必填]</span></label>
              <textarea value={f.hidden_danger_summary} onInput={e => set('hidden_danger_summary', e.target.value)}
                placeholder="安全隐患细节描述，如：电线老化裸露、电梯异常声响" />
            </div>
          </div>
          <div class="form-row full">
            <div class="field">
              <label>复查摘要 <span style={{color:'#e6a23c'}}>[复查关闭必填]</span></label>
              <textarea value={f.recheck_summary} onInput={e => set('recheck_summary', e.target.value)}
                placeholder="整改后的复查结果，如：堆物已清理、电线已更换" />
            </div>
          </div>
        </div>
        <div class="modal-footer">
          <button onClick={onClose}>取消</button>
          <button class="primary" onClick={submit} disabled={loading}>
            {loading ? '提交中...' : '创建巡检整改单'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function OrderList({ showToast, user }) {
  const [list, setList] = useState([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [size] = useState(15);
  const [status, setStatus] = useState('');
  const [category, setCategory] = useState('');
  const [keyword, setKw] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    document.querySelector('.header') && (document.querySelector('.header').textContent = '巡检整改单列表');
    const urlParams = new URLSearchParams(location.search);
    if (urlParams.get('status')) setStatus(urlParams.get('status'));
    if (urlParams.get('category')) setCategory(urlParams.get('category'));
    load();
  }, []);

  const load = async () => {
    setLoading(true);
    try {
      const r = await api.listOrders({ status, category, keyword, page, size });
      setList(r.data.list);
      setTotal(r.data.total);
    } catch (e) { showToast(e.message, 'error'); }
    finally { setLoading(false); }
  };

  useEffect(() => { setPage(1); load(); }, [status, category, keyword]);
  useEffect(() => { load(); }, [page]);

  const totalPages = Math.ceil(total / size);

  return (
    <div class="content">
      <div class="page-title">
        巡检整改单列表
        <span class="sub">不混用其他名词 · 状态统一：待签收 / 异常回传 / 签收完成</span>
      </div>

      <div class="card">
        <div class="toolbar">
          <select value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}>
            <option value="">全部状态</option>
            {STATUS_LIST.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
          <select value={category} onChange={e => { setCategory(e.target.value); setPage(1); }}>
            <option value="">全部类别</option>
            {CATEGORY_LIST.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          <input placeholder="搜索单号/标题/地点" value={keyword}
                 onInput={e => setKw(e.target.value)}
                 onKeyDown={e => e.key === 'Enter' && load()} />
          <button onClick={load}>搜索</button>
          <div class="spacer" />
          {user.role === 'customer_service' && (
            <button class="primary" onClick={() => setShowCreate(true)}>+ 新建巡检整改单</button>
          )}
          <button class="success" onClick={() => route('/batch/import')}>批量导入</button>
        </div>

        <table>
          <thead>
            <tr>
              <th>单号</th>
              <th>标题</th>
              <th>类别</th>
              <th>地点</th>
              <th>状态</th>
              <th>当前处理人</th>
              <th>版本</th>
              <th>创建人</th>
              <th>创建时间</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colspan="10" class="empty">加载中...</td></tr>}
            {!loading && list.length === 0 && <tr><td colspan="10" class="empty">暂无巡检整改单数据</td></tr>}
            {list.map(o => (
              <tr key={o.id}>
                <td style={{fontFamily:'monospace',fontSize:12}}>{o.order_no}</td>
                <td>{o.title}</td>
                <td><span class={`category-tag ${o.category}`}>{o.category}</span></td>
                <td>{o.location || '-'}</td>
                <td><span class={`status-tag ${o.status}`}>{o.status}</span></td>
                <td>{o.current_handler || '-'}</td>
                <td>v{o.version}</td>
                <td>{o.created_by}</td>
                <td style={{fontSize:12,color:'#909399'}}>{o.created_at}</td>
                <td>
                  <button class="link-btn" onClick={() => route(`/orders/${o.id}`)}>详情</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div class="pagination">
          <button onClick={() => setPage(1)} disabled={page <= 1}>首页</button>
          <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page <= 1}>上一页</button>
          <span class="info">第 {page} / {totalPages || 1} 页，共 {total} 条</span>
          <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page >= totalPages}>下一页</button>
          <button onClick={() => setPage(totalPages || 1)} disabled={page >= totalPages}>末页</button>
        </div>
      </div>

      {showCreate && (
        <CreateModal onClose={() => setShowCreate(false)} onSuccess={() => { setShowCreate(false); load(); }} showToast={showToast} />
      )}
    </div>
  );
}
