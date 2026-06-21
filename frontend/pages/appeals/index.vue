<template>
  <div class="space-y-6">
    <div class="flex flex-col md:flex-row justify-between md:items-center gap-4">
      <div>
        <h1 class="text-2xl font-bold text-gray-900">异常申诉管理</h1>
        <p class="text-sm text-gray-500 mt-1">
          提交 → 受理 → 驳回补正 → 再次提交 → 处理完成
        </p>
        <div v-if="roleScope" class="text-xs text-gray-400 mt-1">
          角色范围：{{ roleScope.allowed_status_labels?.join(' / ') }}
        </div>
      </div>
    </div>

    <div :class="['grid gap-4', gridCols]">
      <div
        v-for="s in statCards"
        :key="s.key"
        @click="handleStatusCardClick(s.key)"
        :class="['card p-4 cursor-pointer transition-all hover:shadow-md', filters.status === (s.key === 'all' ? '' : s.key) ? 'ring-2 ring-primary-500 ring-offset-2' : '']"
      >
        <div class="text-sm text-gray-500">{{ s.label }}</div>
        <div :class="['text-2xl font-bold mt-1', s.color]">{{ stats[s.key] || 0 }}</div>
      </div>
    </div>

    <div class="card p-4">
      <div class="flex flex-wrap gap-4 items-end">
        <div class="w-48">
          <label class="form-label">关键词</label>
          <input v-model="filters.keyword" class="form-input" placeholder="姓名/编号/房间" @keyup.enter="fetchList" />
        </div>
        <div class="w-48">
          <label class="form-label">状态</label>
          <select v-model="filters.status" class="form-input" @change="fetchList">
            <option value="">全部状态</option>
            <option v-for="opt in statusOptions" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
          </select>
        </div>
        <button @click="fetchList" class="btn btn-primary btn-sm">查询</button>
        <button @click="resetFilters" class="btn btn-secondary btn-sm">重置</button>
      </div>
    </div>

    <div class="card overflow-hidden">
      <div class="overflow-x-auto">
        <table class="min-w-full divide-y divide-gray-200">
          <thead class="bg-gray-50">
          <tr>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">申诉编号</th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">关联计划单</th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">老人姓名</th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">计划单状态</th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">提交人</th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">状态</th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">提交时间</th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">处理人</th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">操作</th>
          </tr>
          </thead>
          <tbody class="bg-white divide-y divide-gray-200">
          <tr v-for="appeal in list" :key="appeal.id" class="hover:bg-gray-50">
            <td class="px-4 py-3 text-sm font-medium text-blue-600">
              {{ appeal.appeal_no }}
            </td>
            <td class="px-4 py-3 text-sm">
              <NuxtLink :to="`/care-plans/${appeal.care_plan_id}`" class="text-blue-600 hover:underline">
                {{ appeal.plan_no }}
              </NuxtLink>
            </td>
            <td class="px-4 py-3 text-sm text-gray-900">{{ appeal.resident_name }}</td>
            <td class="px-4 py-3">
              <span class="text-xs px-2 py-0.5 rounded bg-gray-100 text-gray-700">
                {{ appeal.plan_status_label }}
              </span>
            </td>
            <td class="px-4 py-3 text-sm text-gray-500">{{ appeal.submitter_name }}</td>
            <td class="px-4 py-3">
              <span :class="['status-tag', appealStatusClass(appeal.status)]">
                {{ appeal.status_label }}
              </span>
            </td>
            <td class="px-4 py-3 text-sm text-gray-500">{{ formatDate(appeal.submitted_at) }}</td>
            <td class="px-4 py-3 text-sm text-gray-500">{{ appeal.handler_name || '-' }}</td>
            <td class="px-4 py-3 text-sm space-x-2">
              <button @click="openDetail(appeal)" class="text-blue-600 hover:text-blue-800">详情</button>
              <button
                v-if="canAccept(appeal)"
                @click="handleAccept(appeal)"
                class="text-green-600 hover:text-green-800"
              >
                受理
              </button>
              <button
                v-if="canReject(appeal)"
                @click="openRejectModal(appeal)"
                class="text-orange-600 hover:text-orange-800"
              >
                驳回补正
              </button>
              <button
                v-if="canResubmit(appeal)"
                @click="openResubmitModal(appeal)"
                class="text-blue-600 hover:text-blue-800"
              >
                再次提交
              </button>
              <button
                v-if="canComplete(appeal)"
                @click="openCompleteModal(appeal)"
                class="text-green-600 hover:text-green-800"
              >
                处理完成
              </button>
            </td>
          </tr>
          <tr v-if="list.length === 0">
            <td colspan="9" class="px-4 py-12 text-center text-gray-400">
              暂无数据
            </td>
          </tr>
          </tbody>
        </table>
      </div>

      <div class="px-4 py-3 bg-gray-50 border-t border-gray-200 flex items-center justify-between">
        <div class="text-sm text-gray-500">
          共 {{ total }} 条
        </div>
      </div>
    </div>

    <div v-if="showDetailModal && currentAppeal" class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div class="bg-white rounded-lg shadow-xl max-w-lg w-full mx-4 max-h-[90vh] overflow-y-auto">
        <div class="px-6 py-4 border-b border-gray-200 flex justify-between items-center sticky top-0 bg-white">
          <h3 class="text-lg font-medium text-gray-900">申诉详情</h3>
          <button @click="showDetailModal = false" class="text-gray-400 hover:text-gray-600">✕</button>
        </div>
        <div class="px-6 py-4 space-y-4">
          <div class="grid grid-cols-2 gap-4 text-sm">
            <div>
              <span class="text-gray-500">申诉编号：</span>
              <span class="font-medium">{{ currentAppeal.appeal_no }}</span>
            </div>
            <div>
              <span class="text-gray-500">状态：</span>
              <span :class="['status-tag', appealStatusClass(currentAppeal.status)]">
                {{ currentAppeal.status_label }}
              </span>
            </div>
            <div>
              <span class="text-gray-500">关联计划单：</span>
              <NuxtLink :to="`/care-plans/${currentAppeal.care_plan_id}`" class="text-blue-600 hover:underline">
                {{ currentAppeal.plan_no }}
              </NuxtLink>
            </div>
            <div>
              <span class="text-gray-500">提交人：</span>
              <span>{{ currentAppeal.submitter_name }}</span>
            </div>
          </div>
          <div>
            <span class="text-sm text-gray-500">申诉原因：</span>
            <p class="text-sm text-gray-700 mt-1 p-3 bg-gray-50 rounded">
              {{ currentAppeal.appeal_reason }}
            </p>
          </div>
          <div v-if="currentAppeal.handle_remark">
            <span class="text-sm text-gray-500">处理意见：</span>
            <p class="text-sm text-gray-700 mt-1 p-3 bg-blue-50 rounded">
              {{ currentAppeal.handle_remark }}
            </p>
          </div>
          <div v-if="currentAppeal.correction_content">
            <span class="text-sm text-gray-500">补正内容：</span>
            <p class="text-sm text-gray-700 mt-1 p-3 bg-green-50 rounded">
              {{ currentAppeal.correction_content }}
            </p>
          </div>
          <div class="text-xs text-gray-400 pt-2 border-t">
            <div>提交时间：{{ formatDate(currentAppeal.submitted_at) }}</div>
            <div v-if="currentAppeal.handled_at">处理时间：{{ formatDate(currentAppeal.handled_at) }}</div>
            <div v-if="currentAppeal.resubmitted_at">再次提交时间：{{ formatDate(currentAppeal.resubmitted_at) }}</div>
          </div>
        </div>
      </div>
    </div>

    <div v-if="showRejectModal && currentAppeal" class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div class="bg-white rounded-lg shadow-xl max-w-md w-full mx-4">
        <div class="px-6 py-4 border-b border-gray-200 flex justify-between items-center">
          <h3 class="text-lg font-medium text-gray-900">驳回补正</h3>
          <button @click="showRejectModal = false" class="text-gray-400 hover:text-gray-600">✕</button>
        </div>
        <div class="px-6 py-4">
          <label class="form-label">补正要求</label>
          <textarea v-model="rejectForm.handle_remark" class="form-input" rows="4" placeholder="请说明需要补正的内容"></textarea>
        </div>
        <div class="px-6 py-4 border-t border-gray-200 flex justify-end space-x-3">
          <button @click="showRejectModal = false" class="btn btn-secondary">取消</button>
          <button @click="handleReject" class="btn btn-danger" :disabled="operating">
            {{ operating ? '处理中...' : '确认驳回' }}
          </button>
        </div>
      </div>
    </div>

    <div v-if="showResubmitModal && currentAppeal" class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div class="bg-white rounded-lg shadow-xl max-w-md w-full mx-4">
        <div class="px-6 py-4 border-b border-gray-200 flex justify-between items-center">
          <h3 class="text-lg font-medium text-gray-900">再次提交</h3>
          <button @click="showResubmitModal = false" class="text-gray-400 hover:text-gray-600">✕</button>
        </div>
        <div class="px-6 py-4 space-y-4">
          <div class="bg-orange-50 border border-orange-200 rounded p-3 text-sm text-orange-700">
            <div class="font-medium mb-1">补正要求：</div>
            <div>{{ currentAppeal.handle_remark }}</div>
          </div>
          <div>
            <label class="form-label">补正内容</label>
            <textarea v-model="resubmitForm.correction_content" class="form-input" rows="4" placeholder="请填写补正内容"></textarea>
          </div>
        </div>
        <div class="px-6 py-4 border-t border-gray-200 flex justify-end space-x-3">
          <button @click="showResubmitModal = false" class="btn btn-secondary">取消</button>
          <button @click="handleResubmit" class="btn btn-primary" :disabled="operating">
            {{ operating ? '提交中...' : '提交' }}
          </button>
        </div>
      </div>
    </div>

    <div v-if="showCompleteModal && currentAppeal" class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div class="bg-white rounded-lg shadow-xl max-w-md w-full mx-4">
        <div class="px-6 py-4 border-b border-gray-200 flex justify-between items-center">
          <h3 class="text-lg font-medium text-gray-900">处理完成</h3>
          <button @click="showCompleteModal = false" class="text-gray-400 hover:text-gray-600">✕</button>
        </div>
        <div class="px-6 py-4 space-y-4">
          <div>
            <label class="form-label">处理备注</label>
            <textarea v-model="completeForm.remark" class="form-input" rows="3" placeholder="请填写处理备注"></textarea>
          </div>
          <div class="flex items-center space-x-3">
            <input
              v-model="completeForm.update_plan"
              type="checkbox"
              id="update-plan"
              class="rounded border-gray-300"
            />
            <label for="update-plan" class="text-sm text-gray-700">
              同步更新护理计划单状态
            </label>
          </div>
          <div v-if="completeForm.update_plan" class="flex items-center space-x-6">
            <label class="flex items-center space-x-2">
              <input v-model="completeForm.pass" type="radio" :value="true" class="text-green-600" />
              <span class="text-sm">核验通过（核验中）</span>
            </label>
            <label class="flex items-center space-x-2">
              <input v-model="completeForm.pass" type="radio" :value="false" class="text-red-600" />
              <span class="text-sm">核验不通过</span>
            </label>
          </div>
        </div>
        <div class="px-6 py-4 border-t border-gray-200 flex justify-end space-x-3">
          <button @click="showCompleteModal = false" class="btn btn-secondary">取消</button>
          <button @click="handleComplete" class="btn btn-success" :disabled="operating">
            {{ operating ? '处理中...' : '完成' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
const { hasRole } = useAuth();

const list = ref<any[]>([]);
const total = ref(0);
const stats = ref<any>({});
const roleScope = ref<any>(null);

const filters = ref({
  status: '',
  keyword: '',
});

const APPEAL_STATUS_META: Record<string, { label: string; color: string }> = {
  all: { label: '全部', color: 'text-gray-700' },
  submitted: { label: '已提交', color: 'text-yellow-600' },
  accepted: { label: '已受理', color: 'text-blue-600' },
  pending_correction: { label: '待补正', color: 'text-orange-600' },
  resubmitted: { label: '已再次提交', color: 'text-purple-600' },
  completed: { label: '已完成', color: 'text-green-600' },
  rejected: { label: '已驳回', color: 'text-red-600' },
};

const statCards = computed(() => {
  const allowed = roleScope.value?.allowed_statuses || [];
  const cards = [{ key: 'all', ...APPEAL_STATUS_META.all }];
  allowed.forEach((s: string) => {
    if (APPEAL_STATUS_META[s]) {
      cards.push({ key: s, ...APPEAL_STATUS_META[s] });
    }
  });
  return cards;
});

const gridCols = computed(() => {
  const n = statCards.value.length;
  if (n <= 3) return 'grid-cols-2 md:grid-cols-3';
  if (n <= 4) return 'grid-cols-2 md:grid-cols-4';
  if (n <= 6) return 'grid-cols-2 md:grid-cols-3 lg:grid-cols-6';
  return 'grid-cols-2 md:grid-cols-4 lg:grid-cols-7';
});

const statusOptions = computed(() => {
  if (!roleScope.value?.allowed_statuses) return [];
  return roleScope.value.allowed_statuses.map((s: string) => ({
    value: s,
    label: APPEAL_STATUS_META[s]?.label || s,
  }));
});

const showDetailModal = ref(false);
const showRejectModal = ref(false);
const showResubmitModal = ref(false);
const showCompleteModal = ref(false);
const currentAppeal = ref<any>(null);
const operating = ref(false);

const rejectForm = ref({ handle_remark: '' });
const resubmitForm = ref({ correction_content: '' });
const completeForm = ref({
  remark: '',
  update_plan: false,
  pass: true,
});

const appealStatusClass = (status: string) => {
  const map: Record<string, string> = {
    submitted: 'bg-yellow-100 text-yellow-800',
    accepted: 'bg-blue-100 text-blue-800',
    pending_correction: 'bg-orange-100 text-orange-800',
    resubmitted: 'bg-purple-100 text-purple-800',
    completed: 'bg-green-100 text-green-800',
    rejected: 'bg-red-100 text-red-800',
  };
  return map[status] || 'bg-gray-100 text-gray-800';
};

const canAccept = (appeal: any) => {
  return hasRole('supervisor', 'reviewer', 'admin') && appeal.status === 'submitted';
};

const canReject = (appeal: any) => {
  return hasRole('supervisor', 'reviewer', 'admin') &&
    ['submitted', 'accepted', 'resubmitted'].includes(appeal.status);
};

const canResubmit = (appeal: any) => {
  return hasRole('registrar', 'admin') && appeal.status === 'pending_correction';
};

const canComplete = (appeal: any) => {
  return hasRole('supervisor', 'reviewer', 'admin') &&
    ['accepted', 'resubmitted'].includes(appeal.status);
};

const handleStatusCardClick = (key: string) => {
  filters.value.status = key === 'all' ? '' : key;
  fetchList();
};

const fetchList = async () => {
  try {
    const params = new URLSearchParams();
    if (filters.value.status) params.append('status', filters.value.status);
    if (filters.value.keyword) params.append('keyword', filters.value.keyword);

    const res: any = await useApi(`/appeals?${params.toString()}`);
    list.value = res.list;
    total.value = res.total;
    stats.value = { ...res.stats, all: res.total };
    roleScope.value = res.role_scope;
  } catch (err) {
    console.error('获取申诉列表失败', err);
  }
};

const resetFilters = () => {
  filters.value = { status: '', keyword: '' };
  fetchList();
};

const openDetail = (appeal: any) => {
  currentAppeal.value = appeal;
  showDetailModal.value = true;
};

const openRejectModal = (appeal: any) => {
  currentAppeal.value = appeal;
  rejectForm.value.handle_remark = '';
  showRejectModal.value = true;
};

const openResubmitModal = (appeal: any) => {
  currentAppeal.value = appeal;
  resubmitForm.value.correction_content = '';
  showResubmitModal.value = true;
};

const openCompleteModal = (appeal: any) => {
  currentAppeal.value = appeal;
  completeForm.value = { remark: '', update_plan: false, pass: true };
  showCompleteModal.value = true;
};

const handleAccept = async (appeal: any) => {
  if (!confirm('确定受理此申诉？')) return;
  operating.value = true;
  try {
    await useApi(`/appeals/${appeal.id}/accept`, { method: 'POST' });
    fetchList();
  } catch (err: any) {
    alert(err.data?.error || '操作失败');
  } finally {
    operating.value = false;
  }
};

const handleReject = async () => {
  if (!rejectForm.value.handle_remark) {
    alert('请填写补正要求');
    return;
  }
  operating.value = true;
  try {
    await useApi(`/appeals/${currentAppeal.value.id}/reject-correction`, {
      method: 'POST',
      body: rejectForm.value,
    });
    showRejectModal.value = false;
    fetchList();
  } catch (err: any) {
    alert(err.data?.error || '操作失败');
  } finally {
    operating.value = false;
  }
};

const handleResubmit = async () => {
  if (!resubmitForm.value.correction_content) {
    alert('请填写补正内容');
    return;
  }
  operating.value = true;
  try {
    await useApi(`/appeals/${currentAppeal.value.id}/resubmit`, {
      method: 'POST',
      body: resubmitForm.value,
    });
    showResubmitModal.value = false;
    fetchList();
  } catch (err: any) {
    alert(err.data?.error || '操作失败');
  } finally {
    operating.value = false;
  }
};

const handleComplete = async () => {
  operating.value = true;
  try {
    await useApi(`/appeals/${currentAppeal.value.id}/complete`, {
      method: 'POST',
      body: completeForm.value,
    });
    showCompleteModal.value = false;
    fetchList();
  } catch (err: any) {
    alert(err.data?.error || '操作失败');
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
  fetchList();
});
</script>
