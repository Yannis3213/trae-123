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
                <span class="text-gray-500 w-32">手术日期：</span>
                <span>{formatDate(data.surgery_date)}</span>
              </div>
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <h2 class="font-bold">随访信息</h2>
            </div>
            <div class="card-body space-y-3">
              <div class="flex">
                <span class="text-gray-500 w-32">随访阶段：</span>
                <span>{data.followup_stage || '-'}</span>
              </div>
              <div class="flex">
                <span class="text-gray-500 w-32">随访日期：</span>
                <span>{formatDate(data.followup_date)}</span>
              </div>
              <div class="flex">
                <span class="text-gray-500 w-32">随访医生：</span>
                <span>{data.followup_doctor_name || '-'}</span>
              </div>
              <div class="flex">
                <span class="text-gray-500 w-32">随访方式：</span>
                <span>{data.followup_method || '-'}</span>
              </div>
            </div>
          </div>

          <div class="card col-span-2">
            <div class="card-header">
              <h2 class="font-bold">随访摘要</h2>
            </div>
            <div class="card-body">
              <p class="text-gray-700 whitespace-pre-wrap">{data.summary}</p>
            </div>
          </div>

          <div class="card col-span-2">
            <div class="card-header">
              <h2 class="font-bold">术后检查结果</h2>
            </div>
            <div class="card-body">
              <div class="grid grid-cols-2 gap-6">
                <div>
                  <h3 class="font-medium mb-3 text-gray-700">视力</h3>
                  <div class="space-y-2 text-sm">
                    <div class="flex">
                      <span class="text-gray-500 w-28">裸眼视力（右）：</span>
                      <span>{data.postop_vision_right || '-'}</span>
                    </div>
                    <div class="flex">
                      <span class="text-gray-500 w-28">裸眼视力（左）：</span>
                      <span>{data.postop_vision_left || '-'}</span>
                    </div>
                    <div class="flex">
                      <span class="text-gray-500 w-28">矫正视力（右）：</span>
                      <span>{data.postop_corrected_right || '-'}</span>
                    </div>
                    <div class="flex">
                      <span class="text-gray-500 w-28">矫正视力（左）：</span>
                      <span>{data.postop_corrected_left || '-'}</span>
                    </div>
                  </div>
                </div>
                <div>
                  <h3 class="font-medium mb-3 text-gray-700">眼压</h3>
                  <div class="space-y-2 text-sm">
                    <div class="flex">
                      <span class="text-gray-500 w-28">眼压（右）：</span>
                      <span>{data.postop_iop_right ? `${data.postop_iop_right} mmHg` : '-'}</span>
                    </div>
                    <div class="flex">
                      <span class="text-gray-500 w-28">眼压（左）：</span>
                      <span>{data.postop_iop_left ? `${data.postop_iop_left} mmHg` : '-'}</span>
                    </div>
                  </div>
                </div>
                <div>
                  <h3 class="font-medium mb-3 text-gray-700">验光结果</h3>
                  <div class="space-y-2 text-sm">
                    <div class="flex">
                      <span class="text-gray-500 w-28">球镜（右）：</span>
                      <span>{data.refraction_sphere_right ? `${data.refraction_sphere_right} D` : '-'}</span>
                    </div>
                    <div class="flex">
                      <span class="text-gray-500 w-28">球镜（左）：</span>
                      <span>{data.refraction_sphere_left ? `${data.refraction_sphere_left} D` : '-'}</span>
                    </div>
                    <div class="flex">
                      <span class="text-gray-500 w-28">柱镜（右）：</span>
                      <span>{data.refraction_cylinder_right ? `${data.refraction_cylinder_right} D` : '-'}</span>
                    </div>
                    <div class="flex">
                      <span class="text-gray-500 w-28">柱镜（左）：</span>
                      <span>{data.refraction_cylinder_left ? `${data.refraction_cylinder_left} D` : '-'}</span>
                    </div>
                  </div>
                </div>
                <div>
                  <h3 class="font-medium mb-3 text-gray-700">角膜情况</h3>
                  <div class="space-y-2 text-sm">
                    <div class="flex">
                      <span class="text-gray-500 w-28">角膜透明性：</span>
                      <span>{data.cornea_clarity || '-'}</span>
                    </div>
                    <div class="flex">
                      <span class="text-gray-500 w-28">切口愈合：</span>
                      <span>{data.wound_healing || '-'}</span>
                    </div>
                    <div class="flex">
                      <span class="text-gray-500 w-28">角膜水肿：</span>
                      <span>{data.cornea_edema || '-'}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div class="card col-span-2">
            <div class="card-header">
              <h2 class="font-bold">术后情况</h2>
            </div>
            <div class="card-body space-y-4">
              <div>
                <h3 class="font-medium mb-2 text-gray-700">主观症状</h3>
                <p class="text-gray-600">{data.subjective_symptoms || '无特殊不适'}</p>
              </div>
              <div>
                <h3 class="font-medium mb-2 text-gray-700">并发症</h3>
                <p class="text-gray-600">{data.complications || '无并发症'}</p>
              </div>
              <div>
                <h3 class="font-medium mb-2 text-gray-700">用药情况</h3>
                <p class="text-gray-600 whitespace-pre-wrap">{data.medications || '-'}</p>
              </div>
            </div>
          </div>

          <div class="card col-span-2">
            <div class="card-header">
              <h2 class="font-bold">评估与处置</h2>
            </div>
            <div class="card-body space-y-4">
              <div>
                <h3 class="font-medium mb-2 text-gray-700">恢复评估</h3>
                <p class="text-gray-600">{data.recovery_assessment || '恢复良好'}</p>
              </div>
              <div>
                <h3 class="font-medium mb-2 text-gray-700">处置建议</h3>
                <p class="text-gray-600 whitespace-pre-wrap">{data.treatment_plan || '继续观察，定期复查'}</p>
              </div>
              <div>
                <h3 class="font-medium mb-2 text-gray-700">下次随访</h3>
                <p class="text-gray-600">
                  {data.next_followup_date ? formatDate(data.next_followup_date) : '遵医嘱'}
                  {data.next_followup_stage ? `（${data.next_followup_stage}）` : ''}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
});
