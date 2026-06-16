import { createSignal, createEffect } from 'solid-js';
import { api } from '../api';

export default function Statistics() {
  const [statistics, setStatistics] = useState(null);
  const [loading, setLoading] = useState(false);

  createEffect(() => {
    loadData();
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const data = await api.getStatistics();
      setStatistics(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <div class="card">
        <h2 class="card-title">统计分析</h2>

        <div class="stat-cards">
          <div class="stat-card primary">
            <div class="stat-value">{statistics()?.total_orders || 0}</div>
            <div class="stat-label">全部理疗服务单</div>
          </div>
          <div class="stat-card warning">
            <div class="stat-value">{statistics()?.pending_assignment || 0}</div>
            <div class="stat-label">待分派</div>
          </div>
          <div class="stat-card info">
            <div class="stat-value">{statistics()?.transferred || 0}</div>
            <div class="stat-label">已转办</div>
          </div>
          <div class="stat-card success">
            <div class="stat-value">{statistics()?.visited || 0}</div>
            <div class="stat-label">已回访</div>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '16px' }}>
          <div class="stat-card">
            <div class="stat-value" style={{ fontSize: '24px' }}>
              {statistics()?.today_orders || 0}
            </div>
            <div class="stat-label">今日新增理疗服务单</div>
          </div>
          <div class="stat-card">
            <div class="stat-value" style={{ fontSize: '24px' }}>
              {statistics()?.this_week_orders || 0}
            </div>
            <div class="stat-label">本周理疗服务单</div>
          </div>
          <div class="stat-card">
            <div class="stat-value" style={{ fontSize: '24px' }}>
              {statistics()?.this_month_orders || 0}
            </div>
            <div class="stat-label">本月理疗服务单</div>
          </div>
        </div>

        <div class="detail-section">
          <div class="detail-section-title">📊 理疗服务单状态分布</div>
          <div style={{ padding: '20px 0' }}>
            <div style={{ marginBottom: '12px', display: 'flex', alignItems: 'center' }}>
              <span style={{ width: '100px', fontSize: '13px', color: '#666' }}>待分派</span>
              <div style={{ flex: 1, height: '20px', background: '#f0f0f0', borderRadius: '10px', overflow: 'hidden' }}>
                <div style={{
                  width: `${statistics() ? (statistics().pending_assignment / (statistics().total_orders || 1)) * 100 : 0}%`,
                  height: '100%',
                  background: '#faad14',
                  transition: 'width 0.3s',
                }}></div>
              </div>
              <span style={{ width: '60px', textAlign: 'right', fontSize: '13px' }}>
                {statistics()?.pending_assignment || 0}
              </span>
            </div>

            <div style={{ marginBottom: '12px', display: 'flex', alignItems: 'center' }}>
              <span style={{ width: '100px', fontSize: '13px', color: '#666' }}>已转办</span>
              <div style={{ flex: 1, height: '20px', background: '#f0f0f0', borderRadius: '10px', overflow: 'hidden' }}>
                <div style={{
                  width: `${statistics() ? (statistics().transferred / (statistics().total_orders || 1)) * 100 : 0}%`,
                  height: '100%',
                  background: '#1890ff',
                  transition: 'width 0.3s',
                }}></div>
              </div>
              <span style={{ width: '60px', textAlign: 'right', fontSize: '13px' }}>
                {statistics()?.transferred || 0}
              </span>
            </div>

            <div style={{ marginBottom: '12px', display: 'flex', alignItems: 'center' }}>
              <span style={{ width: '100px', fontSize: '13px', color: '#666' }}>已回访</span>
              <div style={{ flex: 1, height: '20px', background: '#f0f0f0', borderRadius: '10px', overflow: 'hidden' }}>
                <div style={{
                  width: `${statistics() ? (statistics().visited / (statistics().total_orders || 1)) * 100 : 0}%`,
                  height: '100%',
                  background: '#52c41a',
                  transition: 'width 0.3s',
                }}></div>
              </div>
              <span style={{ width: '60px', textAlign: 'right', fontSize: '13px' }}>
                {statistics()?.visited || 0}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function useState(initial) {
  const [s, setS] = createSignal(initial);
  return [s, setS];
}
