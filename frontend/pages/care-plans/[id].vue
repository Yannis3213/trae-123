<template>
  <div class="space-y-6">
    <div class="flex items-center justify-between">
      <div class="flex items-center space-x-4">
        <button @click="goBack" class="text-gray-500 hover:text-gray-700">
          ← 返回列表
        </button>
        <h1 class="text-2xl font-bold text-gray-900">
          护理计划单详情
        </h1>
      </div>
      <div v-if="plan" class="flex items-center space-x-3">
        <span :class="['status-tag', 'status-' + plan.status]" class="text-sm px-3 py-1">
          {{ plan.status_label }}
        </span>
        <div v-if="canVerify" class="space-x-2">
          <button @click="handleVerify(true)" class="btn btn-success btn-sm">核验通过</button>
          <button @click="showVerifyFailModal = true" class="btn btn-danger btn-sm">核验不通过</button>
        </div>
        <div v-if="canReview" class="space-x-2">
          <button @click="handleReview(true)" class="btn btn-success btn-sm">复核通过归档</button>
          <button @click="showReviewFailModal = true" class="btn btn-danger btn-sm">复核不通过</button>
        </div>
        <div v-if="canCorrect">
          <button @click="showCorrectModal = true" class="btn btn-primary btn-sm">补正</button>
        </div>
        <div v-if="canAppeal">
          <button @click="showAppealModal = true" class="btn btn-secondary btn-sm">异常申诉</button>
        </div>
      </div>
    </div>

    <div v-if="plan" class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div class="lg:col-span-2 space-y-6">
        <div class="card p-6">
          <h2 class="text-lg font-medium text-gray-900 mb-4">基本信息</h2>
          <div class="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
            <div>
              <span class="text-gray-500">计划单号：</span>
              <span class="font-medium">{{ plan.plan_no }}</span>
            </div>
            <div>
              <span class="text-gray-500">老人姓名：</span>
              <span class="font-medium">{{ plan.resident_name }}</span>
            </div>
            <div>
              <span class="text-gray-500">性别/年龄：</span>
              <span>{{ plan.resident_gender }} / {{ plan.resident_age }}岁</span>
            </div>
            <div>
              <span class="text-gray-500">房间/床位：</span>
              <span>{{ plan.room_no }}-{{ plan.bed_no }}</span>
            </div>
            <div>
              <span class="text-gray-500">护理级别：</span>
              <span class="px-2 py-0.5 bg-blue-50 text-blue-700 rounded text-xs">{{ plan.nursing_level }}</span>
            </div>
            <div>
              <span class="text-gray-500">入住日期：</span>
              <span>{{ plan.admission_date }}</span>
            </div>
            <div class="col-span-2 md:col-span-1">
              <span class="text-gray-500">入住评估编号：</span>
              <span class="text-blue-600">{{ plan.admission_assessment_id }}</span>
            </div>
            <div class="col-span-2">
              <span class="text-gray-500">主要诊断：</span>
              <span>{{ plan.primary_diagnosis }}</span>
            </div>
            <div>
              <span class="text-gray-500">过敏史：</span>
              <span :class="{ 'text-red-600': plan.allergies && plan.allergies !== '无' }">
                {{ plan.allergies || '无' }}
              </span>
            </div>
          </div>
        </div>

        <div v-if="plan.status === 'verification_failed' && plan.fail_reason" class="card p-6 border-red-200 bg-red-50">
          <h2 class="text-lg font-medium text-red-800 mb-2">⚠️ 失败原因</h2>
          <p class="text-sm text-red-700">{{ plan.fail_reason }}</p>
        </div>

        <div class="card p-6">
          <div class="flex justify-between items-center mb-4">
            <h2 class="text-lg font-medium text-gray-900">护理项目</h2>
            <span class="text-sm text-gray-500">共 {{ items.length }} 项</span>
          </div>
          <div class="overflow-x-auto">
            <table class="min-w-full divide-y divide-gray-200">
              <thead class="bg-gray-50">
                <tr>
                  <th class="px-3 py-2 text-left text-xs font-medium text-gray-500">项目名称</th>
                  <th class="px-3 py-2 text-left text-xs font-medium text-gray-500">类型</th>
                  <th class="px-3 py-2 text-left text-xs font-medium text-gray-500">频次</th>
                  <th class="px-3 py-2 text-left text-xs font-medium text-gray-500">剂量</th>
                  <th class="px-3 py-2 text-left text-xs font-medium text-gray-500">状态</th>
                  <th v-if="canVerify" class="px-3 py-2 text-left text-xs font-medium text-gray-500">失败原因</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-gray-200">
                <tr v-for="item in items" :key="item.id" class="hover:bg-gray-50">
                  <td class="px-3 py-2 text-sm">{{ item.item_name }}</td>
                  <td class="px-3 py-2 text-sm text-gray-500">{{ item.item_type }}</td>
                  <td class="px-3 py-2 text-sm text-gray-500">{{ item.frequency }}</td>
                  <td class="px-3 py-2 text-sm text-gray-500">{{ item.dosage }}</td>
                  <td class="px-3 py-2">
                    <span :class="['text-xs px-2 py-0.5 rounded', itemStatusClass(item.status)]">
                      {{ itemStatusLabel(item.status) }}
                    </span>
                  </td>
                  <td v-if="canVerify" class="px-3 py-2">
                    <input
                      v-if="item.status === 'failed'"
                      v-model="itemVerifyResults[item.id].fail_reason"
                      type="text"
                      class="form-input text-xs py-1"
                      placeholder="失败原因"
                    />
                    <select
                      v-model="itemVerifyResults[item.id].status"
                      class="form-input text-xs py-1"
                      @change="updateItemFailReason(item)"
                    >
                      <option value="pending">待核验</option>
                      <option value="completed">通过</option>
                      <option value="failed">不通过</option>
                    </select>
                  </td>
                  <td v-else-if="item.status === 'failed'" class="px-3 py-2 text-xs text-red-600">
                    {{ item.fail_reason }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div class="card p-6">
          <h2 class="text-lg font-medium text-gray-900 mb-4">附件资料</h2>
          <div v-if="attachments.length === 0" class="text-sm text-gray-400 text-center py-6">
            暂无附件
          </div>
          <div v-else class="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div
              v-for="att in attachments"
              :key="att.id"
              class="flex items-center p-3 border border-gray-200 rounded hover:bg-gray-50"
            >
              <div class="w-10 h-10 bg-blue-50 rounded flex items-center justify-center mr-3">
                📄
              </div>
              <div class="flex-1 min-w-0">
                <div class="text-sm font-medium text-gray-900 truncate">{{ att.original_name }}</div>
                <div class="text-xs text-gray-500">
                  {{ att.uploader_name }} · {{ formatDate(att.uploaded_at) }}
                  <span v-if="att.source" class="ml-2 text-blue-600">({{ sourceLabel(att.source) }})</span>
                </div>
              </div>
            </div>
          </div>
          <div class="mt-3 text-xs text-gray-400">
            入住评估负责入口数据，护理计划负责过程核对，家属确认负责最终证据
          </div>
        </div>
      </div>

      <div class="space-y-6">
        <div class="card p-6">
          <h2 class="text-lg font-medium text-gray-900 mb-4">处理人员</h2>
          <div class="space-y-3 text-sm">
            <div class="flex justify-between">
              <span class="text-gray-500">登记发起</span>
              <span class="font-medium">{{ plan.creator_name }}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-gray-500">核验办理</span>
              <span class="font-medium">{{ plan.verifier_name || '-' }}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-gray-500">复核归档</span>
              <span class="font-medium">{{ plan.reviewer_name || '-' }}</span>
            </div>
          </div>
        </div>

        <div class="card p-6">
          <h2 class="text-lg font-medium text-gray-900 mb-4">处理轨迹</h2>
          <div v-if="auditTrails.length === 0" class="text-sm text-gray-400 text-center py-4">
            暂无轨迹
          </div>
          <div v-else class="relative">
            <div class="absolute left-3 top-0 bottom-0 w-0.5 bg-gray-200"></div>
            <div class="space-y-4">
              <div
                v-for="(trail, idx) in auditTrails"
                :key="trail.id"
                class="relative pl-8"
              >
                <div class="absolute left-0 top-1 w-6 h-6 rounded-full bg-white border-2 border-blue-500 flex items-center justify-center">
                  <div class="w-2 h-2 rounded-full bg-blue-500"></div>
                </div>
                <div class="text-sm font-medium text-gray-900">
                  {{ actionLabel(trail.action) }}
                </div>
                <div class="text-xs text-gray-500 mt-0.5">
                  {{ trail.user_name }} · {{ trail.user_role_label || roleLabels[trail.user_role] }}
                </div>
                <div v-if="trail.reason" class="text-xs text-gray-600 mt-1">
                  原因：{{ trail.reason }}
                </div>
                <div v-if="trail.remark" class="text-xs text-gray-600">
                  备注：{{ trail.remark }}
                </div>
                <div class="text-xs text-gray-400 mt-1">
                  {{ formatDate(trail.created_at) }}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div v-if="appeals.length > 0" class="card p-6">
          <h2 class="text-lg font-medium text-gray-900 mb-4">异常申诉记录</h2>
          <div class="space-y-3">
            <div
              v-for="appeal in appeals"
              :key="appeal.id"
              class="p-3 border border-gray-200 rounded"
            >
              <div class="flex justify-between items-center">
                <span class="text-sm font-medium">{{ appeal.appeal_no }}</span>
                <span class="text-xs px-2 py-0.5 bg-orange-100 text-orange-800 rounded">
                  {{ appealStatusLabel(appeal.status) }}
                </span>
              </div>
              <div class="text-xs text-gray-600 mt-2">
                申诉原因：{{ appeal.appeal_reason }}
              </div>
              <div v-if="appeal.handle_remark" class="text-xs text-gray-600 mt-1">
                处理意见：{{ appeal.handle_remark }}
              </div>
              <div class="text-xs text-gray-400 mt-2">
                {{ formatDate(appeal.submitted_at) }}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div v-if="showVerifyFailModal" class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div class="bg-white rounded-lg shadow-xl max-w-md w-full mx-4">
        <div class="px-6 py-4 border-b border-gray-200 flex justify-between items-center">
          <h3 class="text-lg font-medium text-gray-900">核验不通过</h3>
          <button @click="showVerifyFailModal = false" class="text-gray-400 hover:text-gray-600">✕</button>
        </div>
        <div class="px-6 py-4">
          <label class="form-label">失败原因</label>
          <textarea v-model="verifyFailReason" class="form-input" rows="4" placeholder="请详细说明核验不通过的原因"></textarea>
        </div>
        <div class="px-6 py-4 border-t border-gray-200 flex justify-end space-x-3">
          <button @click="showVerifyFailModal = false" class="btn btn-secondary">取消</button>
          <button @click="handleVerify(false)" class="btn btn-danger" :disabled="operating">
            {{ operating ? '提交中...' : '确认不通过' }}
          </button>
        </div>
      </div>
    </div>

    <div v-if="showReviewFailModal" class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div class="bg-white rounded-lg shadow-xl max-w-md w-full mx-4">
        <div class="px-6 py-4 border-b border-gray-200 flex justify-between items-center">
          <h3 class="text-lg font-medium text-gray-900">复核不通过</h3>
          <button @click="showReviewFailModal = false" class="text-gray-400 hover:text-gray-600">✕</button>
        </div>
        <div class="px-6 py-4">
          <label class="form-label">退回原因</label>
          <textarea v-model="reviewFailReason" class="form-input" rows="4" placeholder="请说明复核不通过的原因"></textarea>
        </div>
        <div class="px-6 py-4 border-t border-gray-200 flex justify-end space-x-3">
          <button @click="showReviewFailModal = false" class="btn btn-secondary">取消</button>
          <button @click="handleReview(false)" class="btn btn-danger" :disabled="operating">
            {{ operating ? '提交中...' : '确认退回' }}
          </button>
        </div>
      </div>
    </div>

    <div v-if="showCorrectModal" class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div class="bg-white rounded-lg shadow-xl max-w-lg w-full mx-4 max-h-[90vh] overflow-y-auto">
        <div class="px-6 py-4 border-b border-gray-200 flex justify-between items-center">
          <h3 class="text-lg font-medium text-gray-900">补正护理计划单</h3>
          <button @click="showCorrectModal = false" class="text-gray-400 hover:text-gray-600">✕</button>
        </div>
        <div class="px-6 py-4 space-y-4">
          <div class="bg-red-50 border border-red-200 rounded p-3 text-sm text-red-700">
            <div class="font-medium mb-1">失败原因：</div>
            <div>{{ plan?.fail_reason }}</div>
          </div>
          <div>
            <label class="form-label">补正说明</label>
            <textarea v-model="correctForm.remark" class="form-input" rows="3" placeholder="请说明补正内容"></textarea>
          </div>
          <div class="text-sm text-gray-500">
            提交补正后，护理计划单状态将变为「待核验」，等待审核主管重新核验。
          </div>
        </div>
        <div class="px-6 py-4 border-t border-gray-200 flex justify-end space-x-3">
          <button @click="showCorrectModal = false" class="btn btn-secondary">取消</button>
          <button @click="handleCorrect" class="btn btn-primary" :disabled="operating">
            {{ operating ? '提交中...' : '提交补正' }}
          </button>
        </div>
      </div>
    </div>

    <div v-if="showAppealModal" class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div class="bg-white rounded-lg shadow-xl max-w-md w-full mx-4">
        <div class="px-6 py-4 border-b border-gray-200 flex justify-between items-center">
          <h3 class="text-lg font-medium text-gray-900">异常申诉</h3>
          <button @click="showAppealModal = false" class="text-gray-400 hover:text-gray-600">✕</button>
        </div>
        <div class="px-6 py-4 space-y-4">
          <div>
            <label class="form-label">申诉原因 <span class="text-red-500">*</span></label>
            <textarea v-model="appealForm.reason" class="form-input" rows="4" placeholder="请详细说明申诉原因"></textarea>
          </div>
          <div class="text-xs text-gray-400">
            申诉流程：提交 → 受理 → 驳回补正 → 再次提交
          </div>
        </div>
        <div class="px-6 py-4 border-t border-gray-200 flex justify-end space-x-3">
          <button @click="showAppealModal = false" class="btn btn-secondary">取消</button>
          <button @click="handleAppeal" class="btn btn-primary" :disabled="operating">
            {{ operating ? '提交中...' : '提交申诉' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
const route = useRoute();
const router = useRouter();
const { hasRole, roleLabels } = useAuth();

const plan = ref<any>(null);
const items = ref<any[]>([]);
const attachments = ref<any[]>([]);
const auditTrails = ref<any[]>([]);
const appeals = ref<any[]>([]);
const itemVerifyResults = ref<Record<number, { status: string; fail_reason: string }>>({});

const operating = ref(false);
const showVerifyFailModal = ref(false);
const showReviewFailModal = ref(false);
const showCorrectModal = ref(false);
const showAppealModal = ref(false);
const verifyFailReason = ref('');
const reviewFailReason = ref('');

const correctForm = ref({ remark: '' });
const appealForm = ref({ reason: '' });

const canVerify = computed(() => {
  if (!plan.value) return false;
  return hasRole('supervisor') &&
    (plan.value.status === 'pending_verification' || plan.value.status === 'verification_failed');
});

const canReview = computed(() => {
  if (!plan.value) return false;
  return hasRole('reviewer') && plan.value.status === 'verifying';
});

const canCorrect = computed(() => {
  if (!plan.value) return false;
  return hasRole('registrar') && plan.value.status === 'verification_failed';
});

const canAppeal = computed(() => {
  if (!plan.value) return false;
  return hasRole('registrar') && plan.value.status === 'verification_failed';
});

const roleLabelsMap = computed(() => ({
  registrar: '护理计划登记员',
  supervisor: '护理计划审核主管',
  reviewer: '养老护理院复核负责人',
  admin: '系统管理员',
}));

const fetchDetail = async () => {
  const id = route.params.id;
  try {
    const res: any = await useApi(`/care-plans/${id}`);
    plan.value = res.plan;
    items.value = res.items;
    attachments.value = res.attachments;
    auditTrails.value = res.auditTrails;
    appeals.value = res.appeals;

    items.value.forEach((item: any) => {
      itemVerifyResults.value[item.id] = {
        status: item.status || 'pending',
        fail_reason: item.fail_reason || '',
      };
    });
  } catch (err: any) {
    alert(err.data?.error || '获取详情失败');
    router.push('/care-plans');
  }
};

const goBack = () => {
  router.push('/care-plans');
};

const itemStatusLabel = (status: string) => {
  const map: Record<string, string> = {
    pending: '待核验',
    completed: '通过',
    failed: '不通过',
  };
  return map[status] || status;
};

const itemStatusClass = (status: string) => {
  const map: Record<string, string> = {
    pending: 'bg-yellow-100 text-yellow-800',
    completed: 'bg-green-100 text-green-800',
    failed: 'bg-red-100 text-red-800',
  };
  return map[status] || 'bg-gray-100 text-gray-800';
};

const sourceLabel = (source: string) => {
  const map: Record<string, string> = {
    admission_assessment: '入住评估',
    care_plan: '护理计划',
    family_confirm: '家属确认',
  };
  return map[source] || source;
};

const actionLabel = (action: string) => {
  const map: Record<string, string> = {
    create: '创单',
    verify_pass: '核验通过',
    verify_fail: '核验不通过',
    batch_verify_pass: '批量核验通过',
    batch_verify_fail: '批量核验不通过',
    review_pass: '复核通过',
    review_fail: '复核不通过',
    correct: '补正',
    appeal_submit: '异常申诉提交',
    appeal_accept: '申诉受理',
    appeal_reject_correction: '申诉驳回补正',
    appeal_resubmit: '申诉再次提交',
    appeal_complete: '申诉处理完成',
  };
  return map[action] || action;
};

const appealStatusLabel = (status: string) => {
  const map: Record<string, string> = {
    submitted: '已提交',
    accepted: '已受理',
    pending_correction: '待补正',
    resubmitted: '已再次提交',
    completed: '已完成',
    rejected: '已驳回',
  };
  return map[status] || status;
};

const updateItemFailReason = (item: any) => {
};

const handleVerify = async (pass: boolean) => {
  if (!pass && !verifyFailReason.value) {
    alert('请填写失败原因');
    return;
  }

  const item_results = Object.entries(itemVerifyResults.value).map(([id, val]) => ({
    id: Number(id),
    status: val.status,
    fail_reason: val.status === 'failed' ? val.fail_reason : '',
  }));

  operating.value = true;
  try {
    await useApi(`/care-plans/${plan.value.id}/verify`, {
      method: 'POST',
      body: {
        pass,
        fail_reason: pass ? '' : verifyFailReason.value,
        item_results,
      },
    });
    showVerifyFailModal.value = false;
    verifyFailReason.value = '';
    fetchDetail();
  } catch (err: any) {
    alert(err.data?.error || '操作失败');
  } finally {
    operating.value = false;
  }
};

const handleReview = async (pass: boolean) => {
  if (!pass && !reviewFailReason.value) {
    alert('请填写退回原因');
    return;
  }
  operating.value = true;
  try {
    await useApi(`/care-plans/${plan.value.id}/review`, {
      method: 'POST',
      body: {
        pass,
        fail_reason: pass ? '' : reviewFailReason.value,
      },
    });
    showReviewFailModal.value = false;
    reviewFailReason.value = '';
    fetchDetail();
  } catch (err: any) {
    alert(err.data?.error || '操作失败');
  } finally {
    operating.value = false;
  }
};

const handleCorrect = async () => {
  operating.value = true;
  try {
    await useApi(`/care-plans/${plan.value.id}/correct`, {
      method: 'POST',
      body: correctForm.value,
    });
    showCorrectModal.value = false;
    correctForm.value.remark = '';
    fetchDetail();
  } catch (err: any) {
    alert(err.data?.error || '操作失败');
  } finally {
    operating.value = false;
  }
};

const handleAppeal = async () => {
  if (!appealForm.value.reason) {
    alert('请填写申诉原因');
    return;
  }
  operating.value = true;
  try {
    await useApi('/appeals', {
      method: 'POST',
      body: {
        care_plan_id: plan.value.id,
        appeal_reason: appealForm.value.reason,
      },
    });
    showAppealModal.value = false;
    appealForm.value.reason = '';
    fetchDetail();
  } catch (err: any) {
    alert(err.data?.error || '提交失败');
  } finally {
    operating.value = false;
  }
};

const formatDate = (dateStr: string) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

onMounted(() => {
  fetchDetail();
});
</script>
