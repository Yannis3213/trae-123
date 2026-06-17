import { h } from 'preact';
import { useState, useEffect } from 'preact/hooks';
import { route } from 'preact-router';
import { api, ROLE_NAME } from '../api.js';

const FAIL_TYPE_STYLE = {
  '越权': { background: '#fef0f0', color: '#f56c6c', border: '1px solid #fbc4c4' },
  '缺证据': { background: '#fdf6ec', color: '#e6a23c', border: '1px solid #f5dab1' },
  '旧版本': { background: '#ecf5ff', color: '#409eff', border: '1px solid #d9ecff' },
  '状态冲突': { background: '#f4f4f5', color: '#909399', border: '1px solid #e9e9eb' },
  '校验失败': { background: '#f4f4f5', color: '#909399', border: '1px solid #e9e9eb' }
};

export default function BatchDetail({ showToast, matches }) {
  const id = parseInt(matches.id);
  const [batch, setBatch] = useState(null);
  const [batchAudits, setBatchAudits] = useState([]);
  const [tab, setTab] = useState('all');
  const [loading, setL] = useState(true);
  const [ftFilter, setFtFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('');

  useEffect(() => {
    load();
  }, [id]);

  const load = async () => {
    setL(true);
    try {
      const [b, a] = await Promise.all([api.getBatch(id), api.getBatchAudit(id)]);
      setBatch(b.data);
      setBatchAudits(a.data.audits);
    } catch (e) { showToast(e.message, 'error'); }
    finally { setL(false); }
  };

  if (loading && !batch) return <div class="content"><div class="empty">加载中...</div></div>;
  if (!batch) return <div class="content"><div class="empty">批次不存在</div></div>;

  const items = batch.items || [];
  const ftOptions = Array.from(new Set(items.filter(i => i.fail_type).map(i => i.fail_type)));
  const roleOptions = Array.from(new Set(items.filter(i => i.operator_role).map(i => i.operator_role)));
  let filtered = tab === 'fail' ? items.filter(i => !i.success)
                : tab === 'success' ? items.filter(i => i.success)
                : items;
  if (ftFilter) filtered = filtered.filter(i => i.fail_type === ftFilter);
  if (roleFilter) filtered = filtered.filter(i => i.operator_role === roleFilter);
  const rate = batch.total_count > 0 ? Math.round(batch.success_count / batch.total_count * 100) : 0;

  const failTypeStats = {};
  const failTypeRoleStats = {};
  items.filter(i => !i.success).forEach(i => {
    const ft = i.fail_type || '未分类';
    failTypeStats[ft] = (failTypeStats[ft] || 0) + 1;
    const key = `${ft}__${i.operator_role || ''}`;
    failTypeRoleStats[key] = (failTypeRoleStats[key] || 0) + 1;
  });
  const ftRoleEntries = Object.entries(failTypeRoleStats)
    .map(([k, c]) => { const [ft, role] = k.split('__'); return { ft, role, c }; })
    .sort((a, b) => b.c - a.c);

  return (
    <div>
      <div class="page-title">
        批量结果详情
        <span class="sub">批次号 {batch.batch_no} · 成功 {batch.success_count} / 失败 {batch.fail_count} / 总数 {batch.total_count}</span>
      </div>

      <div class="card">
        <div class="toolbar">
          <button onClick={() => route('/batch')}>← 返回批次列表</button>
          <button onClick={() => route('/batch/import')}>继续导入</button>
          <div class="spacer" />
          <button onClick={() => load()}>刷新</button>
        </div>

        <div class="batch-summary">
          <div class="box t"><div class="n">{batch.total_count}</div><div class="l">导入总数</div></div>
          <div class="box s"><div class="n">{batch.success_count}</div><div class="l">成功条数</div></div>
          <div class="box f"><div class="n">{batch.fail_count}</div><div class="l">失败条数</div></div>
          <div class="box" style={rate < 60 ? {background:'#fef0f0',color:'#f56c6c'} : rate < 90 ? {background:'#fdf6ec',color:'#e6a23c'} : {}}>
            <div class="n">{rate}%</div><div class="l">成功率</div>
          </div>
        </div>

        <div class="detail-grid">
          <div class="item"><div class="k">批次号</div><div class="v" style={{fontFamily:'monospace'}}>{batch.batch_no}</div></div>
          <div class="item"><div class="k">导入人</div><div class="v">{batch.imported_by}</div></div>
          <div class="item"><div class="k">导入时间</div><div class="v">{batch.created_at}</div></div>
          <div class="item"><div class="k">处理状态</div><div class="v">{batch.status}</div></div>
        </div>

        {ftRoleEntries.length > 0 && (
          <>
            <div class="section-title">失败类型 × 操作者岗位（联合分布，点击跳转审计批量筛选）</div>
            <div style={{display:'flex',gap:10,flexWrap:'wrap'}}>
              {ftRoleEntries.map(({ ft, role, c }) => {
                const p = new URLSearchParams();
                p.set('type', 'batch');
                p.set('fail_type', ft);
                if (role) p.set('operator_role', role);
                const target = '/audit?' + p.toString();
                return (
                  <a key={`${ft}-${role}`} href="javascript:;" onClick={() => route(target)}
                     title={`点击跳转到审计批量筛选：失败类型=${ft}${role ? '，岗位=' + (ROLE_NAME[role] || role) : ''}`}
                     style={Object.assign({padding:'6px 14px',borderRadius:4,fontSize:13,cursor:'pointer',textDecoration:'none'}, FAIL_TYPE_STYLE[ft] || FAIL_TYPE_STYLE['校验失败'])}>
                    {ft}
                    {role && <span style={{marginLeft:6,opacity:.8}}>· {ROLE_NAME[role] || role}</span>}
                    ：<strong>{c}</strong> 条
                  </a>
                );
              })}
            </div>
          </>
        )}
      </div>

      <div class="card">
        <div class="card-title">
          导入明细
          <span style={{marginLeft:10}}>
            <button class={tab==='all'?'primary':''} onClick={() => setTab('all')}>全部 ({items.length})</button>
            <button class={tab==='success'?'primary':''} style={{marginLeft:4}} onClick={() => setTab('success')}>成功 ({batch.success_count})</button>
            <button class={tab==='fail'?'primary':''} style={{marginLeft:4}} onClick={() => setTab('fail')}>失败 ({batch.fail_count})</button>
          </span>
          <span style={{marginLeft:16}}>
            {ftOptions.length > 0 && (
              <select value={ftFilter} onChange={e => setFtFilter(e.target.value)}>
                <option value="">全部失败类型</option>
                {ftOptions.map(f => <option key={f} value={f}>{f}</option>)}
              </select>
            )}
            {roleOptions.length > 0 && (
              <select value={roleFilter} style={{marginLeft:6}} onChange={e => setRoleFilter(e.target.value)}>
                <option value="">全部操作者岗位</option>
                {roleOptions.map(r => <option key={r} value={r}>{ROLE_NAME[r] || r}</option>)}
              </select>
            )}
            {(ftFilter || roleFilter) && (
              <button style={{marginLeft:6}} onClick={() => { setFtFilter(''); setRoleFilter(''); }}>清除筛选</button>
            )}
          </span>
        </div>
        <table>
          <thead>
            <tr>
              <th style={{width:50}}>行号</th>
              <th style={{width:56}}>结果</th>
              <th>单号</th>
              <th>失败类型</th>
              <th>操作者岗位</th>
              <th>关联状态</th>
              <th>当前处理人</th>
              <th>版本</th>
              <th>失败原因（可读）</th>
              <th style={{width:80}}>操作</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && <tr><td colspan="10" class="empty">暂无数据</td></tr>}
            {filtered.map(i => (
              <tr key={i.id} style={{background: i.success ? 'transparent' : '#fef0f0'}}>
                <td>{i.row_index + 1}</td>
                <td>{i.success
                  ? <span class="badge-mini ok">成功</span>
                  : <span class="badge-mini no">失败</span>}</td>
                <td style={{fontFamily:'monospace',fontSize:12}}>{i.order_no || '-'}</td>
                <td>{i.fail_type
                  ? (() => {
                      const p = new URLSearchParams();
                      p.set('type', 'batch');
                      p.set('fail_type', i.fail_type);
                      if (i.operator_role) p.set('operator_role', i.operator_role);
                      return <a href="javascript:;" onClick={() => route('/audit?' + p.toString())} title="跳转到审计批量筛选（按失败类型，保留本岗位）"
                           style={Object.assign({padding:'1px 8px',borderRadius:3,fontSize:11,textDecoration:'none'}, FAIL_TYPE_STYLE[i.fail_type] || {})}>{i.fail_type}</a>;
                    })()
                  : '-'}</td>
                <td style={{fontSize:12}}>
                  {i.operator_role
                    ? (() => {
                        const p = new URLSearchParams();
                        p.set('type', 'batch');
                        p.set('operator_role', i.operator_role);
                        if (i.fail_type) p.set('fail_type', i.fail_type);
                        return <a href="javascript:;" onClick={() => route('/audit?' + p.toString())} title="跳转到审计批量筛选（按岗位，保留本失败类型）"
                                 style={{color:'#409eff',textDecoration:'none'}}>{ROLE_NAME[i.operator_role] || i.operator_role}</a>;
                      })()
                    : '-'}</td>
                <td>{i.order_status ? <span class={`status-tag ${i.order_status}`}>{i.order_status}</span> : '-'}</td>
                <td style={{fontSize:12}}>{i.current_handler || '-'}</td>
                <td>{i.version ? 'v' + i.version : '-'}</td>
                <td style={{color:'#f56c6c',fontSize:12,whiteSpace:'pre-wrap',maxWidth:320}}>{i.fail_reason || '-'}</td>
                <td>{i.order_id
                  ? <button class="link-btn" onClick={() => route(`/orders/${i.order_id}`)}>查看订单</button>
                  : '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div class="card">
        <div class="card-title">批量审计轨迹（共 {batchAudits.length} 条）</div>
        {batchAudits.length === 0 && <div class="empty">暂无批量审计记录</div>}
        <div class="timeline">
          {batchAudits.map(a => (
            <div key={a.id} class={`timeline-item ${a.action}`}>
              <div class="time">{a.created_at}</div>
              <div class="action">
                {a.action}
                <span class="badge">{a.operator} ({ROLE_NAME[a.operator_role] || a.operator_role})</span>
              </div>
              {a.remark && <div class="remark">📝 {a.remark}</div>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
