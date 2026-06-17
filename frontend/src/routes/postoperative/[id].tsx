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
      const res = await api.summaries.postoperativeDetail(id);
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
          <h1 class="page-title" style="margin:0">术后随访详情</h1>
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
                <span class="text-gray-500 w-32">随访日期：</span>
                <span>{formatDate(data.followup_date)}</span>
              </div>
              <div class="flex">
                <span class="text-gray-500 w-32">随访医生ID：</span>
                <span>{data.followup_by}</span>
              </div>
              <div class="flex">
                <span class="text-gray-500 w-32">创建时间：</span>
                <span>{formatDate(data.created_at)}</span>
              </div>
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <h2 class="font-bold">术后检查</h2>
            </div>
            <div class="card-body space-y-3">
              <div class="flex">
                <span class="text-gray-500 w-32">术后视力：</span>
                <span>{data.visual_acuity_postop || '-'}</span>
              </div>
              <div class="flex">
                <span class="text-gray-500 w-32">术后眼压：</span>
                <span>{data.intraocular_pressure_postop || '-'}</span>
              </div>
              <div class="flex">
                <span class="text-gray-500 w-32">伤口愈合：</span>
                <span>{data.wound_healing || '-'}</span>
              </div>
              <div class="flex">
                <span class="text-gray-500 w-32">并发症：</span>
                <span>{data.complications || '无'}</span>
              </div>
              <div class="flex">
                <span class="text-gray-500 w-32">用药：</span>
                <span>{data.medication || '-'}</span>
              </div>
              <div class="flex">
                <span class="text-gray-500 w-32">下次随访：</span>
                <span>{data.next_followup ? formatDate(data.next_followup) : '遵医嘱'}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
});
