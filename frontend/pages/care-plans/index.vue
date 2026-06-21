<template>
  <div class="space-y-6">
    <div class="flex justify-between items-center">
      <div>
        <h1 class="text-2xl font-bold text-gray-900">护理计划单管理</h1>
        <p class="text-sm text-gray-500 mt-1">
        <span v-if="hasRole('registrar')">入口登记发起与补正</span>
        <span v-else-if="hasRole('supervisor')">办理核验</span>
        <span v-else-if="hasRole('reviewer')">复核归档</span>
        <span v-else>全量视图</span>
        </p>
      </div>
      <button
        v-if="hasRole('registrar')"
        @click="showCreateModal = true"
        class="btn btn-primary"
      >
        + 新增护理计划单
      </button>
    </div>

    <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
      <div class="card p-4">
        <div class="text-sm text-gray-500">待核验</div>
        <div class="text-2xl font-bold text-yellow-600 mt-1">{{ stats.pending_verification || 0 }}</div>
      </div>
      <div class="card p-4">
        <div class="text-sm text-gray-500">核验中</div>
        <div class="text-2xl font-bold text-blue-600 mt-1">{{ stats.verifying || 0 }}</div>
      </div>
      <div class="card p-4">
        <div class="text-sm text-gray-500">核验失败</div>
        <div class="text-2xl font-bold text-red-600 mt-1">{{ stats.verification_failed || 0 }}</div>
      </div>
      <div class="card p-4">
        <div class="text-sm text-gray-500">核验完成</div>
        <div class="text-2xl font-bold text-green-600 mt-1">{{ stats.verification_completed || 0 }}</div>
      </div>
    </div>

    <div class="card p-4">
      <div class="flex flex-wrap gap-4 items-end">
        <div class="flex-1 min-w-48">
          <label class="form-label">搜索</label>
          <input
            v-model="filters.keyword"
            type="text"
            class="form-input"
            placeholder="老人姓名 / 计划单号 / 房间号"
            @keyup.enter="fetchList"
          />
        </div>
        <div class="w-40">
          <label class="form-label">状态</label>
          <select v-model="filters.status" class="form-input" @change="fetchList">
            <option value="">全部状态</option>
            <option value="pending_verification">待核验</option>
            <option value="verifying">核验中</option>
            <option value="verification_failed">核验失败</option>
            <option value="verification_completed">核验完成</option>
          </select>
        </div>
        <div class="w-40">
          <label class="form-label">护理级别</label>
          <select v-model="filters.nursing_level" class="form-input" @change="fetchList">
            <option value="">全部级别</option>
            <option value="特护">特护</option>
            <option value="一级护理">一级护理</option>
            <option value="二级护理">二级护理</option>
            <option value="三级护理">三级护理</option>
          </select>
        </div>
        <button @click="fetchList" class="btn btn-primary btn-sm">查询</button>
        <button @click="resetFilters" class="btn btn-secondary btn-sm">重置</button>
      </div>
    </div>

    <div v-if="hasRole('supervisor') && selectedIds.length > 0" class="card p-4 bg-blue-50 border-blue-200">
      <div class="flex items-center justify-between">
        <span class="text-sm text-blue-700">
          已选择 <strong>{{ selectedIds.length }}</strong> 条记录
        </span>
        <div class="space-x-2">
          <button @click="batchVerify(true)" class="btn btn-success btn-sm">批量通过</button>
          <button @click="showBatchFailModal = true" class="btn btn-danger btn-sm">批量驳回</button>
          <button @click="clearSelection" class="btn btn-secondary btn-sm">取消选择</button>
        </div>
      </div>
    </div>

    <div class="card overflow-hidden">
      <div class="overflow-x-auto">
        <table class="min-w-full divide-y divide-gray-200">
          <thead class="bg-gray-50">
          <tr>
            <th v-if="hasRole('supervisor')" class="px-4 py-3 text-left">
              <input
                type="checkbox"
                :checked="isAllSelected"
                @change="toggleSelectAll"
                class="rounded border-gray-300"
              />
            </th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">计划单号</th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">老人姓名</th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">房间</th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">护理级别</th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">状态</th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">创建人</th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">创建时间</th>
            <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">操作</th>
          </tr>
          </thead>
          <tbody class="bg-white divide-y divide-gray-200">
          <tr v-for="plan in list" :key="plan.id" class="hover:bg-gray-50">
            <td v-if="hasRole('supervisor')" class="px-4 py-3">
              <input
                type="checkbox"
                :checked="selectedIds.includes(plan.id)"
                @change="toggleSelect(plan.id)"
                :disabled="plan.status !== 'pending_verification' && plan.status !== 'verification_failed'"
                class="rounded border-gray-300"
              />
            </td>
            <td class="px-4 py-3 text-sm font-medium text-blue-600">
              <NuxtLink :to="`/care-plans/${plan.id}`">{{ plan.plan_no }}</NuxtLink>
            </td>
            <td class="px-4 py-3 text-sm text-gray-900">
              {{ plan.resident_name }}
              <span class="text-gray-400 text-xs ml-1">{{ plan.resident_gender }} / {{ plan.resident_age }}岁</span>
            </td>
            <td class="px-4 py-3 text-sm text-gray-500">{{ plan.room_no }}-{{ plan.bed_no }}</td>
            <td class="px-4 py-3 text-sm text-gray-500">{{ plan.nursing_level }}</td>
            <td class="px-4 py-3">
              <span :class="['status-tag', 'status-' + plan.status]">
                {{ plan.status_label }}
              </span>
            </td>
            <td class="px-4 py-3 text-sm text-gray-500">{{ plan.creator_name }}</td>
            <td class="px-4 py-3 text-sm text-gray-500">{{ formatDate(plan.created_at) }}</td>
            <td class="px-4 py-3 text-sm">
              <NuxtLink :to="`/care-plans/${plan.id}`" class="text-blue-600 hover:text-blue-800 mr-3">详情</NuxtLink>
              <button
                v-if="hasRole('registrar') && plan.status === 'verification_failed'"
                @click="openCorrectModal(plan)"
                class="text-orange-600 hover:text-orange-800"
              >
                补正
              </button>
            </td>
          </tr>
          <tr v-if="list.length === 0">
            <td :colspan="hasRole('supervisor') ? 9 : 8" class="px-4 py-12 text-center text-gray-400">
              暂无数据
            </td>
          </tr>
          </tbody>
        </table>
      </div>

      <div class="px-4 py-3 bg-gray-50 border-t border-gray-200 flex items-center justify-between">
        <div class="text-sm text-gray-500">
          共 {{ total }} 条，第 {{ page }} / {{ totalPages }} 页
        </div>
        <div class="space-x-2">
          <button
            @click="changePage(page - 1)"
            :disabled="page <= 1"
            class="btn btn-secondary btn-sm"
          >
            上一页
          </button>
          <button
            @click="changePage(page + 1)"
            :disabled="page >= totalPages"
            class="btn btn-secondary btn-sm"
          >
            下一页
          </button>
        </div>
      </div>
    </div>

    <div v-if="showCreateModal" class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div class="bg-white rounded-lg shadow-xl max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto">
        <div class="px-6 py-4 border-b border-gray-200 flex justify-between items-center">
          <h3 class="text-lg font-medium text-gray-900">新增护理计划单</h3>
          <button @click="showCreateModal = false" class="text-gray-400 hover:text-gray-600">✕</button>
        </div>
        <div class="px-6 py-4 space-y-4">
          <div class="grid grid-cols-2 gap-4">
            <div>
              <label class="form-label">老人姓名 <span class="text-red-500">*</span></label>
              <input v-model="createForm.resident_name" class="form-input" placeholder="请输入" />
            </div>
            <div>
              <label class="form-label">性别</label>
              <select v-model="createForm.resident_gender" class="form-input">
                <option value="">请选择</option>
                <option value="男">男</option>
                <option value="女">女</option>
              </select>
            </div>
            <div>
              <label class="form-label">年龄</label>
              <input v-model.number="createForm.resident_age" type="number" class="form-input" placeholder="请输入" />
            </div>
            <div>
              <label class="form-label">房间号</label>
              <input v-model="createForm.room_no" class="form-input" placeholder="如：301" />
            </div>
            <div>
              <label class="form-label">床位号</label>
              <input v-model="createForm.bed_no" class="form-input" placeholder="如：A" />
            </div>
            <div>
              <label class="form-label">入住日期</label>
              <input v-model="createForm.admission_date" type="date" class="form-input" />
            </div>
            <div>
              <label class="form-label">入住评估编号</label>
              <input v-model="createForm.admission_assessment_id" class="form-input" placeholder="如：AA-2024-0001" />
            </div>
            <div>
              <label class="form-label">护理级别</label>
              <select v-model="createForm.nursing_level" class="form-input">
                <option value="">请选择</option>
                <option value="特护">特护</option>
                <option value="一级护理">一级护理</option>
                <option value="二级护理">二级护理</option>
                <option value="三级护理">三级护理</option>
              </select>
            </div>
          </div>
          <div>
            <label class="form-label">主要诊断</label>
            <textarea v-model="createForm.primary_diagnosis" class="form-input" rows="2" placeholder="如：高血压、糖尿病"></textarea>
          </div>
          <div>
            <label class="form-label">过敏史</label>
            <input v-model="createForm.allergies" class="form-input" placeholder="如：青霉素过敏" />
          </div>
          <div>
            <div class="flex justify-between items-center mb-2">
              <label class="form-label mb-0">护理项目</label>
              <button @click="addCareItem" class="text-sm text-blue-600 hover:text-blue-800">+ 添加项目</button>
            </div>
            <div class="space-y-2">
              <div v-for="(item, idx) in createForm.items" :key="idx" class="flex gap-2 items-center">
                <input v-model="item.item_name" class="form-input flex-1" placeholder="项目名称" />
                <select v-model="item.item_type" class="form-input w-24">
                  <option value="护理">护理</option>
                  <option value="用药">用药</option>
                  <option value="监测">监测</option>
                  <option value="康复">康复</option>
                </select>
                <input v-model="item.frequency" class="form-input w-32" placeholder="频次" />
                <input v-model="item.dosage" class="form-input w-28" placeholder="剂量" />
                <button @click="removeCareItem(idx)" class="text-red-500 hover:text-red-700 px-2">✕</button>
              </div>
            </div>
          </div>
        </div>
        <div class="px-6 py-4 border-t border-gray-200 flex justify-end space-x-3">
          <button @click="showCreateModal = false" class="btn btn-secondary">取消</button>
          <button @click="handleCreate" class="btn btn-primary" :disabled="creating">
            {{ creating ? '提交中...' : '提交' }}
          </button>
        </div>
      </div>
    </div>

    <div v-if="showCorrectModal && currentPlan" class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div class="bg-white rounded-lg shadow-xl max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto">
        <div class="px-6 py-4 border-b border-gray-200 flex justify-between items-center">
          <h3 class="text-lg font-medium text-gray-900">补正护理计划单 - {{ currentPlan.plan_no }}</h3>
          <button @click="showCorrectModal = false" class="text-gray-400 hover:text-gray-600">✕</button>
        </div>
        <div class="px-6 py-4 space-y-4">
          <div class="bg-red-50 border border-red-200 rounded p-3 text-sm text-red-700">
            <div class="font-medium mb-1">失败原因：</div>
            <div>{{ currentPlan.fail_reason }}</div>
          </div>
          <div>
            <label class="form-label">补正说明</label>
            <textarea v-model="correctForm.remark" class="form-input" rows="2" placeholder="请填写补正说明"></textarea>
          </div>
        </div>
        <div class="px-6 py-4 border-t border-gray-200 flex justify-end space-x-3">
          <button @click="showCorrectModal = false" class="btn btn-secondary">取消</button>
          <button @click="handleCorrect" class="btn btn-primary" :disabled="correcting">
            {{ correcting ? '提交中...' : '提交补正' }}
          </button>
        </div>
      </div>
    </div>

    <div v-if="showBatchFailModal" class="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div class="bg-white rounded-lg shadow-xl max-w-md w-full mx-4">
        <div class="px-6 py-4 border-b border-gray-200 flex justify-between items-center">
          <h3 class="text-lg font-medium text-gray-900">批量驳回</h3>
          <button @click="showBatchFailModal = false" class="text-gray-400 hover:text-gray-600">✕</button>
        </div>
        <div class="px-6 py-4">
          <label class="form-label">驳回原因</label>
          <textarea v-model="batchFailReason" class="form-input" rows="3" placeholder="请输入驳回原因"></textarea>
        </div>
        <div class="px-6 py-4 border-t border-gray-200 flex justify-end space-x-3">
          <button @click="showBatchFailModal = false" class="btn btn-secondary">取消</button>
          <button @click="confirmBatchFail" class="btn btn-danger" :disabled="batchOperating">
            {{ batchOperating ? '处理中...' : '确认驳回' }}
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
const page = ref(1);
const pageSize = ref(10);
const stats = ref<any>({});

const filters = ref({
  status: '',
  keyword: '',
  nursing_level: '',
});

const selectedIds = ref<number[]>([]);
const showCreateModal = ref(false);
const showCorrectModal = ref(false);
const showBatchFailModal = ref(false);
const currentPlan = ref<any>(null);
const creating = ref(false);
const correcting = ref(false);
const batchOperating = ref(false);
const batchFailReason = ref('');

const createForm = ref({
  resident_name: '',
  resident_gender: '',
  resident_age: null,
  room_no: '',
  bed_no: '',
  admission_date: '',
  admission_assessment_id: '',
  nursing_level: '',
  primary_diagnosis: '',
  allergies: '',
  items: [
    { item_name: '', item_type: '护理', frequency: '', dosage: '' },
  ],
});

const correctForm = ref({
  remark: '',
});

const totalPages = computed(() => Math.ceil(total.value / pageSize.value) || 1);

const isAllSelected = computed(() => {
  const selectable = list.value.filter(
    (p: any) => p.status === 'pending_verification' || p.status === 'verification_failed'
  );
  return selectable.length > 0 && selectable.every((p: any) => selectedIds.value.includes(p.id));
});

const fetchList = async () => {
  try {
    const params = new URLSearchParams({
      page: String(page.value),
      pageSize: String(pageSize.value),
    });
    if (filters.value.status) params.append('status', filters.value.status);
    if (filters.value.keyword) params.append('keyword', filters.value.keyword);
    if (filters.value.nursing_level) params.append('nursing_level', filters.value.nursing_level);

    const res: any = await useApi(`/care-plans?${params.toString()}`);
    list.value = res.list;
    total.value = res.total;
    stats.value = res.stats;
  } catch (err: any) {
      console.error('获取列表失败', err);
    }
};

const resetFilters = () => {
  filters.value = { status: '', keyword: '', nursing_level: '' };
  page.value = 1;
  fetchList();
};

const changePage = (newPage: number) => {
  if (newPage < 1 || newPage > totalPages.value) return;
  page.value = newPage;
  fetchList();
};

const toggleSelect = (id: number) => {
  const idx = selectedIds.value.indexOf(id);
  if (idx > -1) {
    selectedIds.value.splice(idx, 1);
  } else {
    selectedIds.value.push(id);
  }
};

const toggleSelectAll = () => {
  const selectable = list.value.filter(
    (p: any) => p.status === 'pending_verification' || p.status === 'verification_failed'
  );
  if (isAllSelected.value) {
    selectedIds.value = [];
  } else {
    selectedIds.value = selectable.map((p: any) => p.id);
  }
};

const clearSelection = () => {
  selectedIds.value = [];
};

const addCareItem = () => {
  createForm.value.items.push({ item_name: '', item_type: '护理', frequency: '', dosage: '' });
};

const removeCareItem = (idx: number) => {
  createForm.value.items.splice(idx, 1);
};

const handleCreate = async () => {
  if (!createForm.value.resident_name) {
    alert('请输入老人姓名');
    return;
  }
  creating.value = true;
  try {
    await useApi('/care-plans', {
      method: 'POST',
      body: createForm.value,
    });
    showCreateModal.value = false;
    resetCreateForm();
    fetchList();
  } catch (err: any) {
    alert(err.data?.error || '创建失败');
  } finally {
    creating.value = false;
  }
};

const resetCreateForm = () => {
  createForm.value = {
    resident_name: '',
    resident_gender: '',
    resident_age: null,
    room_no: '',
    bed_no: '',
    admission_date: '',
    admission_assessment_id: '',
    nursing_level: '',
    primary_diagnosis: '',
    allergies: '',
    items: [{ item_name: '', item_type: '护理', frequency: '', dosage: '' }],
  };
};

const openCorrectModal = (plan: any) => {
  currentPlan.value = plan;
  correctForm.value.remark = '';
  showCorrectModal.value = true;
};

const handleCorrect = async () => {
  if (!currentPlan.value) return;
  correcting.value = true;
  try {
    await useApi(`/care-plans/${currentPlan.value.id}/correct`, {
      method: 'POST',
      body: { remark: correctForm.value.remark },
    });
    showCorrectModal.value = false;
    fetchList();
  } catch (err: any) {
    alert(err.data?.error || '补正失败');
  } finally {
    correcting.value = false;
  }
};

const batchVerify = async (pass: boolean) => {
  if (selectedIds.value.length === 0) return;
  if (!pass) {
    showBatchFailModal.value = true;
    return;
  }
  batchOperating.value = true;
  try {
    const res: any = await useApi('/care-plans/batch-verify', {
      method: 'POST',
      body: { ids: selectedIds.value, pass: true },
    });
    alert(res.message || '操作成功');
    selectedIds.value = [];
    fetchList();
  } catch (err: any) {
    alert(err.data?.error || '操作失败');
  } finally {
    batchOperating.value = false;
  }
};

const confirmBatchFail = async () => {
  if (!batchFailReason.value) {
    alert('请输入驳回原因');
    return;
  }
  batchOperating.value = true;
  try {
    const res: any = await useApi('/care-plans/batch-verify', {
      method: 'POST',
      body: { ids: selectedIds.value, pass: false, fail_reason: batchFailReason.value },
    });
    alert(res.message || '操作成功');
    showBatchFailModal.value = false;
    batchFailReason.value = '';
    selectedIds.value = [];
    fetchList();
  } catch (err: any) {
    alert(err.data?.error || '操作失败');
  } finally {
    batchOperating.value = false;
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
