import { component$, useClientEffect$, useStore } from '@builder.io/qwik';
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

  useClientEffect$(async () => {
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
          <span class="badge" style="background:#e0e7ff;color:#4338ca">
            {statusLabels[data.status] || data.status}
          </span>
        </div>

        <div class="grid grid-cols-2 gap-6">
          <div class="card">
            <div class="card-header">
              <h2 class="font-bold">基本信息</h2>
            </div>
            <div class="card-body space-y-3">
              <div class="flex">
                <span class="text-gray-500 w-32">关联任务：</span>
                <span class="font-medium">{data.task_no}</span>
              </div>
              <div class="flex">
                <span class="text-gray-500 w-32">患者姓名：</span>
                <span class="font-medium">{data.patient_name}</span>
              </div>
              <div class="flex">
                <span class="text-gray-500 w-32">手术类型：</span>
                <span>{data.surgery_type}</span>
              </div>
              <div class="flex">
                <span class="text-gray-500 w-32">手术眼别：</span>
                <span>{data.eye || '-'}</span>
              </div>
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <h2 class="font-bold">排程信息</h2>
            </div>
            <div class="card-body space-y-3">
              <div class="flex">
                <span class="text-gray-500 w-32">排程状态：</span>
                <span>{data.schedule_status || '-'}</span>
              </div>
              <div class="flex">
                <span class="text-gray-500 w-32">手术日期：</span>
                <span>{formatDate(data.scheduled_date)}</span>
              </div>
              <div class="flex">
                <span class="text-gray-500 w-32">手术室：</span>
                <span>{data.operating_room || '-'}</span>
              </div>
              <div class="flex">
                <span class="text-gray-500 w-32">主刀医生：</span>
                <span>{data.surgeon_name || '-'}</span>
              </div>
            </div>
          </div>

          <div class="card col-span-2">
            <div class="card-header">
              <h2 class="font-bold">手术摘要</h2>
            </div>
            <div class="card-body">
              <p class="text-gray-700 whitespace-pre-wrap">{data.summary}</p>
            </div>
          </div>

          <div class="card col-span-2">
            <div class="card-header">
              <h2 class="font-bold">手术团队</h2>
            </div>
            <div class="card-body">
              <div class="grid grid-cols-3 gap-6">
                <div>
                  <h3 class="font-medium mb-2 text-gray-700">主刀医生</h3>
                  <p>{data.surgeon_name || '-'}</p>
                </div>
                <div>
                  <h3 class="font-medium mb-2 text-gray-700">第一助手</h3>
                  <p>{data.first_assistant || '-'}</p>
                </div>
                <div>
                  <h3 class="font-medium mb-2 text-gray-700">第二助手</h3>
                  <p>{data.second_assistant || '-'}</p>
                </div>
                <div>
                  <h3 class="font-medium mb-2 text-gray-700">麻醉医生</h3>
                  <p>{data.anesthesiologist || '-'}</p>
                </div>
                <div>
                  <h3 class="font-medium mb-2 text-gray-700">巡回护士</h3>
                  <p>{data.circulating_nurse || '-'}</p>
                </div>
                <div>
                  <h3 class="font-medium mb-2 text-gray-700">器械护士</h3>
                  <p>{data.instrument_nurse || '-'}</p>
                </div>
              </div>
            </div>
          </div>

          <div class="card col-span-2">
            <div class="card-header">
              <h2 class="font-bold">术前准备</h2>
            </div>
            <div class="card-body">
              <div class="space-y-3">
                <div class="flex items-center gap-2">
                  <span class={`inline-block w-4 h-4 rounded-full ${data.preop_checklist?.blood_test ? 'bg-green-500' : 'bg-gray-300'}`} />
                  <span>血常规检查</span>
                </div>
                <div class="flex items-center gap-2">
                  <span class={`inline-block w-4 h-4 rounded-full ${data.preop_checklist?.ecg ? 'bg-green-500' : 'bg-gray-300'}`} />
                  <span>心电图检查</span>
                </div>
                <div class="flex items-center gap-2">
                  <span class={`inline-block w-4 h-4 rounded-full ${data.preop_checklist?.chest_xray ? 'bg-green-500' : 'bg-gray-300'}`} />
                  <span>胸部X光</span>
                </div>
                <div class="flex items-center gap-2">
                  <span class={`inline-block w-4 h-4 rounded-full ${data.preop_checklist?.informed_consent ? 'bg-green-500' : 'bg-gray-300'}`} />
                  <span>知情同意书签署</span>
                </div>
                <div class="flex items-center gap-2">
                  <span class={`inline-block w-4 h-4 rounded-full ${data.preop_checklist?.preop_medication ? 'bg-green-500' : 'bg-gray-300'}`} />
                  <span>术前用药</span>
                </div>
              </div>
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <h2 class="font-bold">人工晶体信息</h2>
            </div>
            <div class="card-body space-y-2 text-sm">
              <div class="flex">
                <span class="text-gray-500 w-28">品牌：</span>
                <span>{data.iol_brand || '-'}</span>
              </div>
              <div class="flex">
                <span class="text-gray-500 w-28">型号：</span>
                <span>{data.iol_model || '-'}</span>
              </div>
              <div class="flex">
                <span class="text-gray-500 w-28">度数（右）：</span>
                <span>{data.iol_power_right ? `${data.iol_power_right} D` : '-'}</span>
              </div>
              <div class="flex">
                <span class="text-gray-500 w-28">度数（左）：</span>
                <span>{data.iol_power_left ? `${data.iol_power_left} D` : '-'}</span>
              </div>
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <h2 class="font-bold">麻醉信息</h2>
            </div>
            <div class="card-body space-y-2 text-sm">
              <div class="flex">
                <span class="text-gray-500 w-28">麻醉方式：</span>
                <span>{data.anesthesia_type || '-'}</span>
              </div>
              <div class="flex">
                <span class="text-gray-500 w-28">麻醉评估：</span>
                <span>{data.anesthesia_risk || '-'}</span>
              </div>
              <div class="flex">
                <span class="text-gray-500 w-28">特殊情况：</span>
                <span>{data.anesthesia_notes || '-'}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
});
