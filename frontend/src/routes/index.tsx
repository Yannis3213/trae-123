import { component$, useStore, useTask$, $ } from '@builder.io/qwik';
import { useNavigate } from '@builder.io/qwik-city';
import {
  bookingApi,
  statisticsApi,
  type BookingApplication,
  type Statistics,
  getStatusTagClass,
  formatDate,
} from '~/api';
import ImportModal from '~/components/ImportModal/ImportModal';

interface ListState {
  activeTab: string;
  keyword: string;
  bookings: BookingApplication[];
  total: number;
  page: number;
  pageSize: number;
  loading: boolean;
  stats: Statistics | null;
  showImportModal: boolean;
}

const STATUS_GROUPS = [
  { key: 'pending_review', label: '待审核', class: 'tag-blue' },
  { key: 'review_passed', label: '审核通过', class: 'tag-green' },
  { key: 'synced', label: '已同步', class: 'tag-purple' },
  { key: 'needs_correction', label: '待补正', class: 'tag-orange' },
  { key: 'rejected', label: '已驳回', class: 'tag-red' },
];

export default component$(() => {
  const nav = useNavigate();
  const state = useStore<ListState>({
    activeTab: '',
    keyword: '',
    bookings: [],
    total: 0,
    page: 1,
    pageSize: 20,
    loading: true,
    stats: null,
    showImportModal: false,
  });

  const loadData = $(async () => {
    state.loading = true;
    try {
      const [statsRes, listRes] = await Promise.all([
        statisticsApi.get(),
        bookingApi.list({
          status: state.activeTab,
          keyword: state.keyword,
          page: state.page,
          page_size: state.pageSize,
        }),
      ]);
      state.stats = statsRes;
      state.bookings = listRes.items;
      state.total = listRes.total;
    } finally {
      state.loading = false;
    }
  });

  useTask$(async () => {
    await loadData();
  });

  const handleTabChange = $((key: string) => {
    state.activeTab = key;
    state.page = 1;
    loadData();
  });

  const handleSearch = $((e: Event) => {
    e.preventDefault();
    state.page = 1;
    loadData();
  });

  const handleImportSuccess = $(() => {
    state.showImportModal = false;
    loadData();
  });

  return (
    <div>
      <div class="stat-cards">
        <div class="stat-card" onClick$={() => handleTabChange('pending_review')} style={{ cursor: 'pointer' }}>
          <div class="stat-card-title">待审核</div>
          <div class="stat-card-value primary">{state.stats?.pending_review ?? 0}</div>
        </div>
        <div class="stat-card" onClick$={() => handleTabChange('review_passed')} style={{ cursor: 'pointer' }}>
          <div class="stat-card-title">审核通过</div>
          <div class="stat-card-value success">{state.stats?.review_passed ?? 0}</div>
        </div>
        <div class="stat-card" onClick$={() => handleTabChange('synced')} style={{ cursor: 'pointer' }}>
          <div class="stat-card-title">已同步</div>
          <div class="stat-card-value" style={{ color: '#722ed1' }}>{state.stats?.synced ?? 0}</div>
        </div>
        <div class="stat-card" onClick$={() => handleTabChange('needs_correction')} style={{ cursor: 'pointer' }}>
          <div class="stat-card-title">待补正</div>
          <div class="stat-card-value warning">{state.stats?.needs_correction ?? 0}</div>
        </div>
        <div class="stat-card" onClick$={() => handleTabChange('rejected')} style={{ cursor: 'pointer' }}>
          <div class="stat-card-title">已驳回</div>
          <div class="stat-card-value error">{state.stats?.rejected ?? 0}</div>
        </div>
      </div>

      <div class="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <h2 style={{ fontSize: '18px' }}>订舱申请列表</h2>
          <div style={{ display: 'flex', gap: '8px' }}>
            <form onSubmit$={handleSearch} style={{ display: 'flex', gap: '8px' }}>
              <input
                type="text"
                class="form-input"
                style={{ width: '240px' }}
                placeholder="搜索订舱号/客户名称/货物"
                value={state.keyword}
                onInput$={(e: any) => (state.keyword = e.target.value)}
              />
              <button type="submit" class="btn btn-primary">搜索</button>
            </form>
            <button class="btn btn-primary" onClick$={() => (state.showImportModal = true)}>
              批量导入
            </button>
          </div>
        </div>

        <div class="nav-tabs">
          <div
            class={`nav-tab ${state.activeTab === '' ? 'active' : ''}`}
            onClick$={() => handleTabChange('')}
          >
            全部
            <span class="badge" style={{ display: state.stats ? 'inline-block' : 'none' }}>
              {state.stats?.total || 0}
            </span>
          </div>
          {STATUS_GROUPS.map((group) => (
            <div
              key={group.key}
              class={`nav-tab ${state.activeTab === group.key ? 'active' : ''}`}
              onClick$={() => handleTabChange(group.key)}
            >
              {group.label}
            </div>
          ))}
        </div>

        {state.loading ? (
          <div style={{ textAlign: 'center', padding: '40px' }}>
            <div class="spin"></div>
          </div>
        ) : state.bookings.length === 0 ? (
          <div class="empty">暂无数据</div>
        ) : (
          <table class="table">
            <thead>
              <tr>
                <th>订舱号</th>
                <th>客户名称</th>
                <th>装货港 / 卸货港</th>
                <th>柜型 / 柜量</th>
                <th>状态</th>
                <th>业务员</th>
                <th>创建时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {state.bookings.map((booking) => (
                <tr key={booking.id}>
                  <td>
                    <strong>{booking.booking_no}</strong>
                  </td>
                  <td>{booking.customer_name}</td>
                  <td>
                    {booking.pol} → {booking.pod}
                  </td>
                  <td>
                    {booking.container_type} × {booking.container_qty}
                  </td>
                  <td>
                    <span class={`tag ${getStatusTagClass(booking.status)}`}>
                      {booking.status_display}
                    </span>
                  </td>
                  <td>{booking.sales_person || '-'}</td>
                  <td>{formatDate(booking.created_at)}</td>
                  <td>
                    <button
                      class="link-btn"
                      onClick$={() => nav(`/booking/${booking.id}`)}
                    >
                      详情
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {state.total > state.pageSize && (
          <div style={{ display: 'flex', justifyContent: 'center', marginTop: '16px', gap: '8px' }}>
            <button
              class="btn btn-sm"
              disabled={state.page <= 1}
              onClick$={() => {
                state.page--;
                loadData();
              }}
            >
              上一页
            </button>
            <span style={{ padding: '4px 12px' }}>
              第 {state.page} 页 / 共 {Math.ceil(state.total / state.pageSize)} 页
            </span>
            <button
              class="btn btn-sm"
              disabled={state.page >= Math.ceil(state.total / state.pageSize)}
              onClick$={() => {
                state.page++;
                loadData();
              }}
            >
              下一页
            </button>
          </div>
        )}
      </div>

      {state.showImportModal && (
        <ImportModal
          onClose$={() => (state.showImportModal = false)}
          onSuccess$={handleImportSuccess}
        />
      )}
    </div>
  );
});
