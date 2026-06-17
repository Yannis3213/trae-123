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
      const res = await api.summaries.preoperativeDetail(id);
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
          <h1 class="page-title" style="margin:0">术前评估详情</h1>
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
                <span class="text-gray-500 w-32">评估日期：</span>
                <span>{formatDate(data.assessment_date)}</span>
              </div>
              <div class="flex">
                <span class="text-gray-500 w-32">评估医生：</span>
                <span>{data.assessor_name}</span>
              </div>
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <h2 class="font-bold">评估摘要</h2>
            </div>
            <div class="card-body">
              <p class="text-gray-700 whitespace-pre-wrap">{data.summary}</p>
            </div>
          </div>

          <div class="card col-span-2">
            <div class="card-header">
              <h2 class="font-bold">评估详情</h2>
            </div>
            <div class="card-body">
              <div class="grid grid-cols-2 gap-6">
                <div>
                  <h3 class="font-medium mb-3 text-gray-700">视力检查</h3>
                  <div class="space-y-2 text-sm">
                    <div class="flex">
                      <span class="text-gray-500 w-28">裸眼视力（右）：</span>
                      <span>{data.vision_right || '-'}</span>
                    </div>
                    <div class="flex">
                      <span class="text-gray-500 w-28">裸眼视力（左）：</span>
                      <span>{data.vision_left || '-'}</span>
                    </div>
                    <div class="flex">
                      <span class="text-gray-500 w-28">矫正视力（右）：</span>
                      <span>{data.corrected_vision_right || '-'}</span>
                    </div>
                    <div class="flex">
                      <span class="text-gray-500 w-28">矫正视力（左）：</span>
                      <span>{data.corrected_vision_left || '-'}</span>
                    </div>
                  </div>
                </div>
                <div>
                  <h3 class="font-medium mb-3 text-gray-700">眼压检查</h3>
                  <div class="space-y-2 text-sm">
                    <div class="flex">
                      <span class="text-gray-500 w-28">眼压（右）：</span>
                      <span>{data.iop_right ? `${data.iop_right} mmHg` : '-'}</span>
                    </div>
                    <div class="flex">
                      <span class="text-gray-500 w-28">眼压（左）：</span>
                      <span>{data.iop_left ? `${data.iop_left} mmHg` : '-'}</span>
                    </div>
                  </div>
                </div>
                <div>
                  <h3 class="font-medium mb-3 text-gray-700">角膜检查</h3>
                  <div class="space-y-2 text-sm">
                    <div class="flex">
                      <span class="text-gray-500 w-28">角膜厚度（右）：</span>
                      <span>{data.cornea_thickness_right ? `${data.cornea_thickness_right} μm` : '-'}</span>
                    </div>
                    <div class="flex">
                      <span class="text-gray-500 w-28">角膜厚度（左）：</span>
                      <span>{data.cornea_thickness_left ? `${data.cornea_thickness_left} μm` : '-'}</span>
                    </div>
                  </div>
                </div>
                <div>
                  <h3 class="font-medium mb-3 text-gray-700">眼底检查</h3>
                  <div class="space-y-2 text-sm">
                    <div class="flex">
                      <span class="text-gray-500 w-28">眼底（右）：</span>
                      <span>{data.fundus_right || '-'}</span>
                    </div>
                    <div class="flex">
                      <span class="text-gray-500 w-28">眼底（左）：</span>
                      <span>{data.fundus_left || '-'}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div class="card col-span-2">
            <div class="card-header">
              <h2 class="font-bold">评估结论</h2>
            </div>
            <div class="card-body">
              <div class="space-y-4">
                <div>
                  <h3 class="font-medium mb-2 text-gray-700">手术适应症</h3>
                  <p class="text-gray-600">{data.surgical_indication || '暂无'}</p>
                </div>
                <div>
                  <h3 class="font-medium mb-2 text-gray-700">手术禁忌症</h3>
                  <p class="text-gray-600">{data.surgical_contraindication || '暂无'}</p>
                </div>
                <div>
                  <h3 class="font-medium mb-2 text-gray-700">建议手术方式</h3>
                  <p class="text-gray-600">{data.recommended_surgery || '-'}</p>
                </div>
                <div>
                  <h3 class="font-medium mb-2 text-gray-700">风险评估</h3>
                  <p class="text-gray-600">{data.risk_assessment || '暂无'}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
});
