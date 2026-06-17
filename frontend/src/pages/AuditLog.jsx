import { h } from 'preact';
import { useState, useEffect } from 'preact/hooks';
import { route } from 'preact-router';
import { api, ROLE_NAME } from '../api.js';

const ROLE_OPTIONS = [
  { k: 'customer_service', v: '客服管家' },
  { k: 'maintenance_supervisor', v: '维修主管' },
  { k: 'project_manager', v: '项目经理' }
];

export default function AuditLog({ showToast }) {
  const [type, setType] = useState('order');
  const [list, setList] = useState([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [size] = useState(30);
  const [loading, setL] = useState(false);
  const [opRole, setOpRole] = useState('');
  const [kw, setKw] = useState('');

  useEffect(() => { setPage(1); }, [type, opRole, kw]);
  useEffect(() => { load(); }, [type, page, opRole, kw]);

  const load = async () => {
    setL(true);
    try {
      const params = { type, page, size };
      if (opRole) params.operator_role = opRole;
      if (kw) params.keyword = kw;
      const r = await api.getAllAudit(params);
      setList(r.data.list);
      setTotal(r.data.total);
    } catch (e) { showToast(e.message, 'error'); }
    finally { setL(false); }
  };

  const totalPages = Math.ceil(total / size);
  const reset = () => { setKw(''); setOpRole(''); setPage(1); };

  return (
    <div class="content">
      <div class="page-title">
        审计轨迹
        <span class="sub">巡检整改单审计 + 批量审计 · 状态回写同口径</span>
      </div>

      <div class="card">
        <div class="toolbar">
          <div style={{fontSize:13,color:'#606266'}}>审计类型：</div>
          <button class={type==='order'?'primary':''} onClick={() => setType('order')}>巡检整改单审计</button>
          <button class={type==='batch'?'primary':''} onClick={() => setType('batch')}>批量审计</button>
          <input placeholder={type === 'order' ? '搜索单号/标题/操作人/备注' : '搜索批次号/操作人/备注'}
                 value={kw} onInput={e => setKw(e.target.value)}
                 onKeyDown={e => e.key === 'Enter' && (setPage(1), load())} />
          <select value={opRole} onChange={e => { setOpRole(e.target.value); setPage(1); }}>
            <option value="">全部岗位</option>
            {ROLE_OPTIONS.map(o => <option key={o.k} value={o.k}>{o.v}</option>)}
          </select>
          <button onClick={() => { setPage(1); load(); }}>搜索</button>
          <button onClick={reset}>重置</button>
          <div class="spacer" />
          <button onClick={load}>刷新</button>
        </div>

        {type === 'order' ? (
          <>
            <table>
              <thead>
                <tr>
                  <th style={{width:50}}>ID</th>
                  <th>关联单号</th>
                  <th>操作</th>
                  <th>状态变化</th>
                  <th>版本</th>
                  <th>操作人（岗位）</th>
                  <th>审计备注</th>
                  <th>时间</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {loading && <tr><td colspan="9" class="empty">加载中...</td></tr>}
                {!loading && list.length === 0 && <tr><td colspan="9" class="empty">暂无巡检整改单审计记录</td></tr>}
                {list.map(a => (
                  <tr key={a.id}>
                    <td>{a.id}</td>
                    <td>
                      <a href="javascript:;" onClick={() => route(`/orders/${a.order_id}`)} style={{fontFamily:'monospace',fontSize:12}}>
                        {a.order_no || '#' + a.order_id}
                      </a>
                    </td>
                    <td>{a.action}</td>
                    <td>
                      {a.from_status === a.to_status
                        ? <span class={`status-tag ${a.from_status || ''}`}>{a.from_status}（未变）</span>
                        : a.from_status
                          ? <>
                            <span class={`status-tag ${a.from_status}`}>{a.from_status}</span>
                            <span style={{margin:'0 4px'}}>→</span>
                            <span class={`status-tag ${a.to_status || ''}`}>{a.to_status}</span>
                          </>
                          : <span style={{color:'#909399'}}>初始创建</span>
                      }
                    </td>
                    <td style={{fontSize:12}}>
                      {a.old_version != null ? `v${a.old_version} → v${a.new_version}` : '-'}
                    </td>
                    <td style={{fontSize:12}}>
                      {a.operator}<br />
                      <span style={{color:'#909399'}}>{ROLE_NAME[a.operator_role] || a.operator_role}</span>
                    </td>
                    <td style={{fontSize:12,color:'#606266',maxWidth:260}}>{a.remark || '-'}</td>
                    <td style={{fontSize:12,color:'#909399'}}>{a.created_at}</td>
                    <td>
                      <button class="link-btn" onClick={() => route(`/orders/${a.order_id}`)}>详情</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        ) : (
          <>
            <table>
              <thead>
                <tr>
                  <th style={{width:50}}>ID</th>
                  <th>关联批次号</th>
                  <th>操作</th>
                  <th>操作人（岗位）</th>
                  <th>审计备注</th>
                  <th>时间</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {loading && <tr><td colspan="7" class="empty">加载中...</td></tr>}
                {!loading && list.length === 0 && <tr><td colspan="7" class="empty">暂无批量审计记录</td></tr>}
                {list.map(a => (
                  <tr key={a.id}>
                    <td>{a.id}</td>
                    <td>
                      <a href="javascript:;" onClick={() => route(`/batch/${a.batch_id}`)} style={{fontFamily:'monospace',fontSize:12}}>
                        {a.batch_no || '#' + a.batch_id}
                      </a>
                    </td>
                    <td>{a.action}</td>
                    <td style={{fontSize:12}}>
                      {a.operator}<br />
                      <span style={{color:'#909399'}}>{ROLE_NAME[a.operator_role] || a.operator_role}</span>
                    </td>
                    <td style={{fontSize:12,color:'#606266',maxWidth:320}}>{a.remark || '-'}</td>
                    <td style={{fontSize:12,color:'#909399'}}>{a.created_at}</td>
                    <td>
                      <button class="link-btn" onClick={() => route(`/batch/${a.batch_id}`)}>详情</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}

        <div class="pagination">
          <button onClick={() => setPage(1)} disabled={page <= 1}>首页</button>
          <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page <= 1}>上一页</button>
          <span class="info">第 {page} / {totalPages || 1} 页，共 {total} 条</span>
          <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page >= totalPages}>下一页</button>
          <button onClick={() => setPage(totalPages || 1)} disabled={page >= totalPages}>末页</button>
        </div>
      </div>
    </div>
  );
}
