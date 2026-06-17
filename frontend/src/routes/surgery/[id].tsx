import { component$, useVisibleTask$, useStore } from '@builder.io/qwik';
import { useLocation, useNavigate } from '@builder.io/qwik-city';
import { api, statusLabels } from '~/lib/api';
import { Layout } from '~/components/Layout';

export default component$(() => {
  const loc = useLocation();
  const nav = useNavigate();
  const id = loc.params.id;
  const user = api.auth.getCurrentUser();
  const store = useStore({
    data: null as any,
    loading: true,
  });

  useVisibleTask$(async () => {
    if (!api.auth.getToken()) {
      nav('/login');
      return;
    }

    try {
      const res = await api.summaries.surgeryDetail(id);
      if (res.code === 0 && res.data) {
        store.data = res.data;
      }
    } catch (e) {
      console.error('Failed to load data:', e);
    } finally {
      store.loading = false;
    }
  });

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  if (!user) return null;

  if (store.loading) {
    return (
      <Layout>
        <div class="p-8 text-center text-gray-500">加载中...</div>
      </Layout>
    );
  }

  if (!store.data) {
    return (
      <Layout>
        <div class="p-8 text-center text-gray-500">数据不存在</div>
      </Layout>
    );
  }

  const data = store.data;

  return (
    <Layout>
      <div>
        <div class="flex items-center gap-4 mb-6">
          <button class="btn btn-outline btn-sm" onClick$={() => nav('/')}>
            ← 返回首页
          </button>
          <h1 class="page-title" style="margin:0">手术排程详情</h1>
        </div>

        <div class="grid grid-cols-2 gap-6">
          <div class="card">
            <div class="card-header">
              <h2 class="font-bold">基本信息</h2>
            </div>
            <div class="card-body space-y-3">
              <div class="flex">
                <span class="text-gray-500 w-32">任务编号：</span>
                <span class="font-medium">{data.task_no || '-'}</span>
              </div>
              <div class="flex">
                <span class="text-gray-500 w-32">患者姓名：</span>
                <span class="font-medium">{data.patient_name || '-'}</span>
              </div>
              <div class="flex">
                <span class="text-gray-500 w-32">排程日期：</span>
                <span>{formatDate(data.scheduled_date)}</span>
              </div>
              <div class="flex">
                <span class="text-gray-500 w-32">创建时间：</span>
                <span>{formatDate(data.created_at)}</span>
              </div>
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <h2 class="font-bold">手术信息</h2>
            </div>
            <div class="card-body space-y-3">
              <div class="flex">
                <span class="text-gray-500 w-32">手术室：</span>
                <span>{data.operating_room || '-'}</span>
              </div>
              <div class="flex">
                <span class="text-gray-500 w-32">主刀：</span>
                <span>{data.chief_surgeon || '-'}</span>
              </div>
              <div class="flex">
                <span class="text-gray-500 w-32">助手：</span>
                <span>{data.assistant || '-'}</span>
              </div>
              <div class="flex">
                <span class="text-gray-500 w-32">麻醉：</span>
                <span>{data.anesthesia_type || '-'}</span>
              </div>
              <div class="flex">
                <span class="text-gray-500 w-32">器械是否准备：</span>
                <span>{data.instruments_prepared ? '是' : '否'}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
});
