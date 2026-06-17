import { h } from 'preact';
import { useState, useEffect } from 'preact/hooks';
import { route } from 'preact-router';
import { api, ROLE_NAME } from '../api.js';

const FAIL_TYPES = ['越权', '缺证据', '旧版本', '状态冲突', '校验失败'];
const ROLE_OPTIONS = [
  { k: 'customer_service', v: '客服管家' },
  { k: 'maintenance_supervisor', v: '维修主管' },
  { k: 'project_manager', v: '项目经理' }
];

export default function BatchList({ showToast }) {
  const [list, setList] = useState([]);
  const [page, setPage] = useState(() => {
    try { return parseInt(new URLSearchParams(location.search).get('page')) || 1; } catch { return 1; }
  });
  const [total, setTotal] = useState(0);
  const [size] = useState(15);
  const [kw, setKw] = useState(() => {
    try { return new URLSearchParams(location.search).get('keyword') || ''; } catch { return ''; }
  });
  const [loading, setL] = useState(false);
  const [failType, setFailType] = useState(() => {
    try { return new URLSearchParams(location.search).get('fail_type') || ''; } catch { return ''; }
  });
  const [opRole, setOpRole] = useState(() => {
    try { return new URLSearchParams(location.search).get('operator_role') || ''; } catch { return ''; }
  });

  const syncUrl = (nextPage, nextKw, nextFailType, nextOpRole) => {
    const p = new URLSearchParams();
    if (nextPage && nextPage > 1) p.set('page', String(nextPage));
    if (nextKw) p.set('keyword', nextKw);
    if (nextFailType) p.set('fail_type', nextFailType);
    if (nextOpRole) p.set('operator_role', nextOpRole);
    const qs = p.toString();
    const newUrl = '/batch' + (qs ? '?' + qs : '');
    if (newUrl !== location.pathname + location.search) {
      history.replaceState(history.state, '', newUrl);
    }
  };

  useEffect(() => {
    const syncFromUrl = () => {
      const p = new URLSearchParams(location.search);
      const np = parseInt(p.get('page')) || 1;
      const nk = p.get('keyword') || '';
      const nf = p.get('fail_type') || '';
      const no = p.get('operator_role') || '';
      if (np !== page) setPage(np);
      if (nk !== kw) setKw(nk);
      if (nf !== failType) setFailType(nf);
      if (no !== opRole) setOpRole(no);
    };
    window.addEventListener('popstate', syncFromUrl);
    return () => window.removeEventListener('popstate', syncFromUrl);
  }, []);

  useEffect(() => {
    load();
  }, [page, kw, failType, opRole]);

  const load = async () => {
    setL(true);
    try {
      const params = { page, size };
      if (kw) params.keyword = kw;
      if (failType) params.fail_type = failType;
      if (opRole) params.operator_role = opRole;
      const r = await api.listBatches(params);
      setList(r.data.list);
      setTotal(r.data.total);
      syncUrl(page, kw, failType, opRole);
    } catch (e) { showToast(e.message, 'error'); }
    finally { setL(false); }
  };

  const totalPages = Math.ceil(total / size);
  const rate = (s, t) => t > 0 ? Math.round(s / t * 100) + '%' : '-';
  const reset = () => {
    setKw('');
    setFailType('');
    setOpRole('');
    setPage(1);
  };


  return (
    <div class="content">
      <div class="page-title">
        批量结果查询
        <span class="sub">批量导入后的部分成功、失败原因和批量审计查询入口</span>
      </div>

      <div class="card">
        <div class="toolbar">
          <input placeholder="搜索批次号/操作人" value={kw} onInput={e => setKw(e.target.value)}
                 onKeyDown={e => e.key === 'Enter' && (setPage(1), load())} />
          <select value={opRole} onChange={e => { setOpRole(e.target.value); setPage(1); }}>
            <option value="">全部岗位</option>
            {ROLE_OPTIONS.map(o => <option key={o.k} value={o.k}>{o.v}</option>)}
          </select>
          <select value={failType} onChange={e => { setFailType(e.target.value); setPage(1); }}>
            <option value="">全部失败类型</option>
            {FAIL_TYPES.map(f => <option key={f} value={f}>{f}</option>)}
          </select>
          <button onClick={() => { setPage(1); load(); }}>搜索</button>
          <button onClick={reset}>重置</button>
          <div class="spacer" />
          <button class="primary" onClick={() => route('/batch/import')}>+ 新建批量导入</button>
          <button onClick={() => route('/audit')}>批量审计轨迹 →</button>
        </div>

        <table>
          <thead>
            <tr>
              <th>批次号</th>
              <th>导入人</th>
              <th style={{textAlign:'center'}}>总数</th>
              <th style={{textAlign:'center',color:'#67c23a'}}>成功</th>
              <th style={{textAlign:'center',color:'#f56c6c'}}>失败</th>
              <th style={{textAlign:'center'}}>成功率</th>
              <th>导入时间</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colspan="8" class="empty">加载中...</td></tr>}
            {!loading && list.length === 0 && <tr><td colspan="8" class="empty">暂无批量导入记录</td></tr>}
            {list.map(b => (
              <tr key={b.id}>
                <td style={{fontFamily:'monospace',fontSize:12,color:'#409eff'}}>{b.batch_no}</td>
                <td>{b.imported_by}</td>
                <td style={{textAlign:'center'}}>{b.total_count}</td>
                <td style={{textAlign:'center',color:'#67c23a'}}>{b.success_count}</td>
                <td style={{textAlign:'center',color:'#f56c6c'}}>{b.fail_count}</td>
                <td style={{textAlign:'center'}}>{rate(b.success_count, b.total_count)}</td>
                <td style={{fontSize:12,color:'#909399'}}>{b.created_at}</td>
                <td>
                  <button class="link-btn" onClick={() => route(`/batch/${b.id}`)}>批次详情</button>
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
    </div>
  );
}
