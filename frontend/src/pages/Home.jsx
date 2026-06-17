import { h } from 'preact';
import { useState, useEffect } from 'preact/hooks';
import { route } from 'preact-router';
import { api, STATUS_LIST, CATEGORY_LIST, ROLE_NAME } from '../api.js';

export default function Home({ showToast, user }) {
  const [stats, setStats] = useState({ total: 0, statusCounts: [], categoryCounts: [] });
  const [queues, setQueues] = useState({ '待签收': [], '异常回传': [], '签收完成': [] });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    document.querySelector('.header') && (document.querySelector('.header').textContent = '首页 · 巡检整改单队列');
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const s = await api.queueStats();
      setStats(s.data);
      const qs = {};
      for (const st of STATUS_LIST) {
        const r = await api.listOrders({ status: st, size: 20 });
        qs[st] = r.data.list;
      }
      setQueues(qs);
    } catch (e) {
      showToast(e.message, 'error');
    } finally { setLoading(false); }
  };

  const statusMap = Object.fromEntries(stats.statusCounts.map(x => [x.status, x.count]));
  const categoryMap = Object.fromEntries(stats.categoryCounts.map(x => [x.category, x.count]));

  return (
    <div class="content">
      <div class="page-title">
        欢迎回来，{user.name}（{ROLE_NAME[user.role]}）
        <span class="sub">围绕巡检整改单队列 · 支持证据摘要和详情入口</span>
      </div>

      <div class="stats-grid">
        <div class="stat-card">
          <div class="label">巡检整改单总数</div>
          <div class="num">{stats.total}</div>
          <div class="category-hint">含 {CATEGORY_LIST.join(' / ')}</div>
        </div>
        {STATUS_LIST.map(st => (
          <div key={st} class={`stat-card ${st}`}>
            <div class="label">{st}</div>
            <div class="num">{statusMap[st] || 0}</div>
            <div class="category-hint">点击列表查看巡检整改单</div>
          </div>
        ))}
      </div>

      <div class="card">
        <div class="card-title">
          证据摘要分布（类别维度）
          <span class="sub" style={{fontWeight:'normal',fontSize:12,color:'#909399',marginLeft:8}}>
            {CATEGORY_LIST.map(c => (
              <span key={c} class={`category-tag ${c}`}>{c}：{categoryMap[c] || 0}</span>
            ))}
          </span>
        </div>
        <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:14}}>
          {CATEGORY_LIST.map(cat => (
            <div key={cat} class="card" style={{margin:0,border:'1px solid #ebeef5',borderTop:`3px solid ${cat==='公共巡检'?'#409eff':cat==='隐患整改'?'#e6a23c':'#67c23a'}`}}>
              <div style={{fontWeight:600,marginBottom:8}}>
                <span class={`category-tag ${cat}`}>{cat}</span>
                <span style={{marginLeft:6,fontSize:20,fontWeight:'bold'}}>{categoryMap[cat] || 0}</span>
              </div>
              <div style={{fontSize:12,color:'#909399',marginBottom:10,lineHeight:1.8}}>
                {cat === '公共巡检' && <div>证据摘要 evidence_summary · 公共区域巡检问题登记</div>}
                {cat === '隐患整改' && <div>隐患摘要 hidden_danger_summary · 安全隐患整改追踪</div>}
                {cat === '复查关闭' && <div>复查摘要 recheck_summary · 整改完成后复查确认</div>}
              </div>
              <button class="primary" style={{width:'100%'}} onClick={() => route(`/orders?category=${encodeURIComponent(cat)}`)}>
                查看{cat}详情
              </button>
            </div>
          ))}
        </div>
      </div>

      <div class="page-title" style={{marginTop:8}}>巡检整改单队列</div>
      <div class="queue-section">
        {STATUS_LIST.map(st => (
          <div key={st} class={`queue-box ${st}`}>
            <div class="queue-box-header">
              <span>{st}</span>
              <span style={{fontSize:12}}>共 {queues[st]?.length || 0} 条</span>
            </div>
            <div class="queue-box-list">
              {loading && <div class="empty">加载中...</div>}
              {!loading && (!queues[st] || queues[st].length === 0) && (
                <div class="empty">暂无{st}的巡检整改单</div>
              )}
              {!loading && queues[st]?.map(o => (
                <div key={o.id} class="queue-item" onClick={() => route(`/orders/${o.id}`)}>
                  <div class="q-title">
                    <span class={`category-tag ${o.category}`}>{o.category}</span>
                    {o.title}
                  </div>
                  <div class="q-meta">
                    <span>{o.order_no}</span>
                    <span>v{o.version} · {o.current_handler || '-'}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
