import { createSignal, createEffect, Show } from 'solid-js';
import { useNavigate } from '@solidjs/router';
import { api, statusMap } from '../api';

const TABS = [
  { key: 'pending_assignment', label: '待分派' },
  { key: 'transferred', label: '已转办' },
  { key: 'visited', label: '已回访' },
];

export default function OrderList() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = createSignal('pending_assignment');
  const [orders, setOrders] = createSignal([]);
  const [loading, setLoading] = createSignal(false);
  const [keyword, setKeyword] = createSignal('');
  const [page, setPage] = createSignal(1);
  const [total, setTotal] = createSignal(0);
  const [pageSize] = createSignal(10);

  const user = JSON.parse(localStorage.getItem('user') || '{}');

  const loadOrders = async () => {
    setLoading(true);
    try {
      const data = await api.getOrders({
        status: activeTab(),
        page: page(),
        page_size: pageSize(),
        keyword: keyword(),
      });
      setOrders(data.items || []);
      setTotal(data.total || 0);
    } catch (err) {
      console.error('加载失败:', err);
    } finally {
      setLoading(false);
    }
  };

  createEffect(() => {
    loadOrders();
  });

  const handleTabChange = (key) => {
    setActiveTab(key);
    setPage(1);
    loadOrders();
  };

  const handleSearch = () => {
    setPage(1);
    loadOrders();
  };

  const handleCreate = () => {
    alert('新建功能请使用批量导入');
  };

  const handleView = (id) => {
    navigate(`/orders/${id}`);
  };

  const totalPages = () => Math.ceil(total() / pageSize());

  return (
    <div>
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">理疗服务单列表</h2>
          <div style="display: flex; gap: 12px; align-items: center;">
            <input
              type="text"
              class="form-input"
              style="width: 240px;"
              placeholder="搜索患者姓名/服务单号"
              value={keyword()}
              onInput={(e) => setKeyword(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
            />
            <button class="btn btn-default" onClick={handleSearch}>搜索</button>
            <button class="btn btn-primary" onClick={handleCreate}>新建服务单</button>
          </div>
        </div>

        <div class="tabs">
          {TABS.map(tab => (
            <button
              class={`tab-item ${activeTab() === tab.key ? 'active' : ''}`}
              onClick={() => handleTabChange(tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div class="table-container">
          <table class="table">
            <thead>
              <tr>
                <th>服务单号</th>
                <th>患者姓名</th>
                <th>理疗项目</th>
                <th>排班日期</th>
                <th>状态</th>
                <th>当前处理人</th>
                <th>登记时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <Show when={!loading() && orders().length > 0}>
                {orders().map(order => (
                  <tr>
                    <td>{order.order_no}</td>
                    <td>{order.patient_name}</td>
                    <td>{order.therapy_item}</td>
                    <td>{order.schedule_date}</td>
                    <td>
                      <span class={`status-tag status-${order.status}`}>
                        {statusMap[order.status]?.label || order.status}
                      </span>
                    </td>
                    <td>{order.current_handler || '-'}</td>
                    <td>{order.created_at?.slice(0, 16)}</td>
                    <td>
                      <button class="btn-link" onClick={() => handleView(order.id)}>查看</button>
                    </td>
                  </tr>
                ))}
              </Show>
              <Show when={!loading() && orders().length === 0}>
                <tr>
                  <td colspan="8" style="text-align: center; color: #999; padding: 40px;">
                  暂无数据
                  </td>
                </tr>
              </Show>
            </tbody>
          </table>
        </div>

        <div class="pagination">
          <span style="color: #666; font-size: 13px;">共 {total()} 条</span>
          <div style="display: flex; gap: 4px;">
            <button
              class="btn btn-default btn-sm"
              disabled={page() <= 1}
              onClick={() => { setPage(p => p - 1); loadOrders(); }}
            >
              上一页
            </button>
            <span style="padding: '6px 12px'; font-size: 13px;">
              {page()} / {totalPages() || 1}
            </span>
            <button
              class="btn btn-default btn-sm"
              disabled={page() >= totalPages()}
              onClick={() => { setPage(p => p + 1); loadOrders(); }}
            >
              下一页
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
