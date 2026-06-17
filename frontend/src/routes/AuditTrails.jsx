import { createSignal, onMount, For } from 'solid-js';
import { useNavigate } from '../router.jsx';
import { api } from '../lib/api.js';
import { ROLE_LABELS } from '../lib/store.js';

const AuditTrails = () => {
  const nav = useNavigate();
  const [trails, setTrails] = createSignal([]);
  const [fOrderId, setFOrderId] = createSignal('');

  const load = async () => {
    try { setTrails(await api.getAuditTrails(fOrderId() || undefined)); } catch (e) {}
  };

  onMount(load);

  return (
    <div>
      <div class="stat-grid">
        <div class="stat-card"><div class="stat-num">{trails().length}</div><div class="stat-label">审计轨迹总数</div></div>
        <div class="stat-card"><div class="stat-num" style={{color:'#409eff'}}>{new Set(trails().map(t => t.user_id)).size}</div><div class="stat-label">操作人数</div></div>
        <div class="stat-card"><div class="stat-num" style={{color:'#67c23a'}}>{new Set(trails().map(t => t.order_id).filter(Boolean)).size}</div><div class="stat-label">关联投放计划单数</div></div>
      </div>

      <div class="card">
        <div class="toolbar">
          <div class="filter-group">
            <input placeholder="投放计划单 ID（留空查全部）" value={fOrderId()} onInput={(e) => setFOrderId(e.target.value)} />
          </div>
          <button class="btn" onClick={load}>查询</button>
          <button class="btn btn-default" onClick={() => { setFOrderId(''); load(); }}>重置</button>
        </div>
        <table>
          <thead>
            <tr>
              <th>时间</th>
              <th>投放计划单ID</th>
              <th>操作人</th>
              <th>角色</th>
              <th>动作</th>
              <th>原值</th>
              <th>新值</th>
              <th>IP地址</th>
            </tr>
          </thead>
          <tbody>
            <For each={trails()}>{t => (
              <tr>
                <td>{t.created_at}</td>
                <td>{t.order_id ? <a onClick={() => nav(`/orders/${t.order_id}`)} style="cursor:pointer;">#{t.order_id}</a> : '-'}</td>
                <td>{t.user_name || '-'}</td>
                <td>{t.user_role ? (ROLE_LABELS[t.user_role] || t.user_role) : '-'}</td>
                <td style={{fontWeight:500}}>{t.action}</td>
                <td style={{color:'#909399'}}>{t.old_value || '-'}</td>
                <td style={{color:'#409eff'}}>{t.new_value || '-'}</td>
                <td style={{fontFamily:'monospace',fontSize:12}}>{t.ip_address || '-'}</td>
              </tr>
            )}</For>
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default AuditTrails;
