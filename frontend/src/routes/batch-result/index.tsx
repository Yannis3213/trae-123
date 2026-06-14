import { component$, useContext, useSignal, $, useVisibleTask$ } from '@builder.io/qwik';
import { useNavigate, type DocumentHead } from '@builder.io/qwik-city';
import { getToken, type BatchResult } from '~/api';
import { AppContext } from '../layout';
import AppShell from '~/components/AppShell';

export default component$(() => {
  const nav = useNavigate();
  const app = useContext(AppContext);
  const result = useSignal<BatchResult | null>(null);
  const lastAction = useSignal<string>('');
  const filter = useSignal<'all' | 'success' | 'failed'>('all');

  useVisibleTask$(() => {
    const t = getToken();
    if (!t) { nav('/'); return; }
    const raw = sessionStorage.getItem('last_batch_result');
    const action = sessionStorage.getItem('last_batch_action');
    if (raw) {
      try {
        result.value = JSON.parse(raw);
      } catch {}
    }
    if (action) lastAction.value = action;
  });

  const r = result.value;
  const list = r?.results || [];
  const filteredList = filter.value === 'all' ? list :
    filter.value === 'success' ? list.filter(x => x.success) :
    list.filter(x => !x.success);

  const goDetailWithFail = $((item: any) => {
    if (!item.success && item.id) {
      try {
        sessionStorage.setItem(`batch_fail_${item.id}`, JSON.stringify({
          reason: item.reason,
          error_type: item.error_type || null,
          evidence_stage: item.evidence_stage || null,
          current_status: item.current_status || null,
          current_version: item.current_version || null,
          current_warning: item.current_warning || null,
          fromBatch: true,
          batchAction: lastAction.value,
        }));
      } catch {}
    }
    nav(`/orders/${item.id}`);
  });

  return (
    <AppShell>
      <div class="page-head">
        <h2 class="page-title">
          <span class="back-btn" onClick$={() => nav('/orders')} title="返回列表">←</span>
          批量处理结果
        </h2>
        <div style={{ display: 'flex', gap: '10px' }}>
          <button onClick$={() => nav('/orders')}>📋 返回单据列表</button>
          <button class="primary" onClick$={() => {
            const firstFail = list.find(x => !x.success);
            if (firstFail) goDetailWithFail(firstFail);
            else app.showToast('没有失败的单据', 'info');
          }}>
            🔧 处理第一条失败单据
          </button>
        </div>
      </div>

      {!r && (
        <div class="card">
          <div class="empty">
            <div style={{ fontSize: '40px', marginBottom: '10px' }}>🔍</div>
            <div>暂无批量处理结果</div>
            <div style={{ fontSize: '12px', marginTop: '8px' }}>
              请先到单据列表选择多条单据并执行批量操作
            </div>
            <button class="primary" style={{ marginTop: '16px' }} onClick$={() => nav('/orders')}>
              去列表
            </button>
          </div>
        </div>
      )}

      {r && (
        <>
          <div class="card" style={{ padding: '16px 20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
              <div>
                <strong style={{ fontSize: '15px' }}>🔨 动作：</strong>
                <span style={{ marginLeft: '8px', color: '#1e40af', fontWeight: 600 }}>
                  {lastAction.value}
                </span>
                <span style={{ marginLeft: '16px', color: '#64748b', fontSize: '13px' }}>
                  执行时间：{new Date().toLocaleString('zh-CN')}
                </span>
              </div>
              <div class="tabs" style={{ borderBottom: 'none', marginBottom: 0 }}>
                <div class={`tab ${filter.value === 'all' ? 'active' : ''}`} onClick$={() => (filter.value = 'all')}>
                  全部 ({list.length})
                </div>
                <div class={`tab ${filter.value === 'success' ? 'active' : ''}`} onClick$={() => (filter.value = 'success')}>
                  ✅ 成功 ({r.success})
                </div>
                <div class={`tab ${filter.value === 'failed' ? 'active' : ''}`} onClick$={() => (filter.value = 'failed')}>
                  ❌ 失败 ({r.failed})
                </div>
              </div>
            </div>

            <div class="batch-result-card">
              <div class="stat total">
                <div class="num" style={{ color: '#1e40af' }}>{r.total}</div>
                <div class="label">处理总数</div>
              </div>
              <div class="stat success">
                <div class="num">{r.success}</div>
                <div class="label">成功条数</div>
              </div>
              <div class="stat failed">
                <div class="num">{r.failed}</div>
                <div class="label">失败条数</div>
              </div>
            </div>
          </div>

          <div class="card">
            <h3 class="card-title">
              <span>📝 逐条处理明细（{filteredList.length} 条）</span>
              {r.failed > 0 && (
                <span style={{ fontSize: '12px', color: '#dc2626', fontWeight: 'normal' }}>
                  💡 失败的单据可点击单号进入详情补正后再次办理
                </span>
              )}
            </h3>
            <div>
              {filteredList.length === 0 && (
                <div style={{ padding: '40px', textAlign: 'center', color: '#94a3b8' }}>
                  没有符合条件的记录
                </div>
              )}
              {filteredList.map((item, idx) => (
                <div key={idx} class={`result-item ${item.success ? 'success' : 'failed'}`}>
                  <div class="icon">{item.success ? '✅' : '❌'}</div>
                  <div class="content">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                      <div
                        class="order-no"
                        style={{ cursor: !item.success ? 'pointer' : 'default', color: !item.success ? '#1e40af' : undefined }}
                        onClick$={() => !item.success && goDetailWithFail(item)}
                      >
                        {item.order_no || `ID: ${item.id}`}
                        {!item.success && <span style={{ marginLeft: '8px', fontSize: '12px' }}>→ 点击去详情补正</span>}
                      </div>
                      <span class={`badge ${item.success ? 'badge-success' : 'badge-danger'}`}>
                        {item.success ? '成功' : '失败'}
                      </span>
                    </div>
                    <div class="reason">{item.reason}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {r.failed > 0 && (
            <div class="card" style={{ borderLeft: '4px solid #dc2626', background: '#fff' }}>
              <h3 class="card-title">
                <span>🔧 失败单据排查指南</span>
              </h3>
              <div style={{ fontSize: '13px', lineHeight: 1.9 }}>
                <div>📌 <strong>越权/角色冲突：</strong>请切换到正确角色后重新执行。可点击右上角角色切换按钮。</div>
                <div>📌 <strong>状态冲突：</strong>单据已被其他用户处理过，请刷新列表重新确认状态。</div>
                <div>📌 <strong>版本冲突：</strong>他人已修改该单据，请刷新后重新选择（版本号已变化）。</div>
                <div>📌 <strong>缺少证据：</strong>到详情页的【三阶段证据链】上传对应附件（借用/使用/归还）。</div>
                <div>📌 <strong>逾期拦截：</strong>逾期单据需先在详情页补充逾期说明和催还记录，再单独推进。</div>
                <div>📌 <strong>处理人不匹配：</strong>该单据已分配给其他处理人，需要先认领或由原处理人办理。</div>
              </div>
            </div>
          )}
        </>
      )}
    </AppShell>
  );
});

export const head: DocumentHead = {
  title: '批量处理结果 - 高校实验室-月底集中处理仪器借用单系统',
};
