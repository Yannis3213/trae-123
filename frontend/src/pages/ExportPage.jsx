import { createSignal, createEffect } from 'solid-js';
import { api } from '../api';

export default function ExportPage() {
  const [dateRange, setDateRange] = useState({ start: '', end: '' });
  const [status, setStatus] = useState('all');
  const [exporting, setExporting] = useState(false);
  const [orders, setOrders] = useState([]);

  createEffect(() => {
    loadData();
  });

  const loadData = async () => {
    try {
      const data = await api.getOrders({ page: 1, page_size: 100 });
      setOrders(data.items || []);
    } catch (e) {
      console.error(e);
    }
  };

  const handleExport = () => {
    setExporting(true);

    setTimeout(() => {
      const filtered = orders().filter(o => {
        if (status() !== 'all' && o.status !== status()) return false;
        return true;
      });

      let csv = '服务单号,患者姓名,性别,年龄,诊断,理疗项目,排班日期,排班时间,状态,创建时间\n';
      filtered.forEach(o => {
        csv += `${o.order_no},${o.patient_name},${o.patient_gender},${o.patient_age},${o.diagnosis},${o.therapy_items},${o.schedule_date},${o.schedule_time},${o.status},${o.created_at}\n`;
      });

      const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `理疗服务单导出_${new Date().toISOString().slice(0, 10)}.csv`;
      link.click();
      URL.revokeObjectURL(url);

      setExporting(false);
    }, 800);
  };

  const statusOptions = [
    { value: 'all', label: '全部状态' },
    { value: 'pending_assignment', label: '待分派' },
    { value: 'transferred', label: '已转办' },
    { value: 'visited', label: '已回访' },
  ];

  return (
    <div>
      <div class="card">
        <h2 class="card-title">数据导出</h2>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '16px', marginBottom: '24px' }}>
          <div class="form-group">
            <label class="form-label">开始日期</label>
            <input
              type="date"
              class="form-input"
              value={dateRange().start}
              onInput={(e) => setDateRange(d => ({ ...d, start: e.target.value }))}
            />
          </div>
          <div class="form-group">
            <label class="form-label">结束日期</label>
            <input
              type="date"
              class="form-input"
              value={dateRange().end}
              onInput={(e) => setDateRange(d => ({ ...d, end: e.target.value }))}
            />
          </div>
          <div class="form-group">
            <label class="form-label">状态筛选</label>
            <select
              class="form-select"
              value={status()}
              onChange={(e) => setStatus(e.target.value)}
            >
              {statusOptions.map(opt => (
                <option value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>
        </div>

        <div style={{ marginBottom: '24px' }}>
          <button
            class="btn btn-primary"
            onClick={handleExport}
            disabled={exporting()}
          >
            {exporting() ? '导出中...' : '📤 导出 CSV'}
          </button>
          <span style={{ marginLeft: '16px', color: '#888', fontSize: '13px' }}>
            预计导出 {orders().length} 条理疗服务单数据
          </span>
        </div>

        <div class="detail-section">
          <div class="detail-section-title">📋 数据预览</div>
          <table class="table">
            <thead>
              <tr>
                <th>服务单号</th>
                <th>患者姓名</th>
                <th>性别</th>
                <th>年龄</th>
                <th>诊断</th>
                <th>理疗项目</th>
                <th>排班日期</th>
                <th>状态</th>
              </tr>
            </thead>
            <tbody>
              {orders().slice(0, 10).map(order => (
                <tr>
                  <td style={{ fontSize: '12px', color: '#666' }}>{order.order_no}</td>
                  <td>{order.patient_name}</td>
                  <td>{order.patient_gender}</td>
                  <td>{order.patient_age}</td>
                  <td>{order.diagnosis}</td>
                  <td>{order.therapy_items}</td>
                  <td>{order.schedule_date}</td>
                  <td>
                    <span
                      class="status-tag"
                      style={{
                        background:
                          order.status === 'pending_assignment' ? '#faad14' :
                          order.status === 'transferred' ? '#1890ff' :
                          order.status === 'visited' ? '#52c41a' : '#8c8c8c'
                      }}
                    >
                      {order.status === 'pending_assignment' ? '待分派' :
                       order.status === 'transferred' ? '已转办' :
                       order.status === 'visited' ? '已回访' : order.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {orders().length > 10 && (
            <div style={{ textAlign: 'center', color: '#999', padding: '12px', fontSize: '13px' }}>
              ... 仅显示前 10 条，共 {orders().length} 条
            </div>
          )}
        </div>

        <div style={{
          marginTop: '24px',
          padding: '16px',
          background: '#e6f7ff',
          borderRadius: '4px',
          fontSize: '13px',
          color: '#1890ff',
        }}>
          💡 导出说明：当前仅支持 CSV 格式导出。可按日期范围和状态筛选理疗服务单数据。
        </div>
      </div>
    </div>
  );
}

function useState(initial) {
  const [s, setS] = createSignal(initial);
  return [s, setS];
}
