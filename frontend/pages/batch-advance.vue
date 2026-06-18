<template>
  <div class="batch-advance-page">
    <el-card shadow="never" class="filter-card">
      <el-form :model="filterForm" inline label-width="80px" class="filter-form">
        <el-form-item label="关键词">
          <el-input
            v-model="filterForm.keyword"
            placeholder="申请单号/场名模糊搜"
            clearable
            style="width: 220px"
          />
        </el-form-item>
        <el-form-item label="状态">
          <el-select
            v-model="filterForm.statuses"
            multiple
            collapse-tags
            collapse-tags-tooltip
            placeholder="选择可推进的状态"
            style="width: 360px"
          >
            <el-option
              v-for="(label, key) in availableStatusOptions"
              :key="key"
              :label="label"
              :value="key"
            />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :icon="Search" @click="handleSearch">搜索</el-button>
          <el-button :icon="RefreshLeft" @click="handleReset">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card shadow="never" class="table-card">
      <div class="toolbar">
        <div class="toolbar-left">
          <el-tag
            v-if="selectedRows.length > 0"
            type="primary"
            effect="dark"
            class="selected-tag"
          >
            已选 <b>{{ selectedRows.length }}</b> 项
          </el-tag>
          <el-tag v-else type="info" effect="light" class="selected-tag">
            请先勾选需要批量推进的申请单
          </el-tag>
          <span class="hint-text muted small">
            （当前角色：<b>{{ auth.user?.roleName }}</b>，仅显示可被当前角色推进的申请单）
          </span>
        </div>
        <div class="toolbar-right">
          <el-select
            v-model="selectedAction"
            placeholder="请选择推进动作"
            style="width: 200px"
            :disabled="selectedRows.length === 0"
            clearable
          >
            <el-option
              v-for="opt in availableActions"
              :key="opt.value"
              :label="opt.label"
              :value="opt.value"
            >
              <span style="display: flex; align-items: center; gap: 6px">
                <el-icon v-if="opt.type === 'success'" color="#67c23a"><CircleCheck /></el-icon>
                <el-icon v-else-if="opt.type === 'primary'" color="#409eff"><Pointer /></el-icon>
                <span>{{ opt.label }}</span>
                <span class="muted small">（{{ opt.statusText }}）</span>
              </span>
            </el-option>
          </el-select>
          <el-button
            type="primary"
            :icon="Promotion"
            :disabled="selectedRows.length === 0 || !selectedAction"
            :loading="advancing"
            @click="handleBatchAdvance"
          >
            执行批量推进
          </el-button>
        </div>
      </div>

      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="scene-tip"
        title="样例场景提示"
      >
        <p><b>并发冲突导致部分失败的场景说明：</b></p>
        <ul class="tip-list">
          <li>批量推进时若多条申请单被其他用户同时操作，可能出现「部分成功、部分失败」的情况。</li>
          <li>例如：批量提交 10 条申请单，其中 3 条已被他人提前推进或退回，版本号不匹配导致并发冲突。</li>
          <li>成功的 7 条会正常流转到下一状态，失败的 3 条可在下方结果区查看具体原因（如「版本冲突，请刷新后重试」）。</li>
          <li>失败记录请点击申请单号刷新状态后，根据最新状态重新发起操作即可。</li>
        </ul>
      </el-alert>

      <el-table
        v-loading="listLoading"
        :data="list"
        stripe
        border
        class="data-table"
        :header-cell-style="{ background: '#fafafa', color: '#303133', fontWeight: 600 }"
        @selection-change="handleSelectionChange"
        ref="tableRef"
      >
        <el-table-column type="selection" width="50" fixed />
        <el-table-column prop="applicationNo" label="申请单号" width="170" fixed>
          <template #default="{ row }">
            <el-button type="primary" link @click="viewDetail(row)">
              {{ row.applicationNo }}
            </el-button>
          </template>
        </el-table-column>
        <el-table-column prop="farmName" label="养殖场" width="130" />
        <el-table-column prop="livestockType" label="类型" width="90" />
        <el-table-column prop="quantity" label="数量" width="90" align="right" />
        <el-table-column label="栏舍/批次" width="160">
          <template #default="{ row }">
            <div class="barn-batch">
              <div v-if="row.barnNo" class="barn">
                <el-tag size="small" type="info">{{ row.barnNo }}</el-tag>
              </div>
              <div v-if="row.batchNo" class="batch" :title="row.batchNo">
                <el-tag size="small">{{ row.batchNo }}</el-tag>
              </div>
            </div>
          </template>
        </el-table-column>
        <el-table-column prop="plannedDate" label="计划日期" width="120" />
        <el-table-column label="状态" width="140">
          <template #default="{ row }">
            <el-tag :type="statusTagType(row.status)" effect="light">
              {{ StatusDisplayMap[row.status] || row.status }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="异常提示" width="160">
          <template #default="{ row }">
            <div class="exception-wrap">
              <el-alert
                v-if="row.hasException"
                type="error"
                :closable="false"
                show-icon
                size="small"
                :title="row.exceptionReason || '存在异常'"
                style="margin-bottom: 4px"
              />
              <el-alert
                v-if="row.isOverdue"
                type="error"
                :closable="false"
                show-icon
                size="small"
                title="已逾期"
              />
              <span v-if="!row.hasException && !row.isOverdue" class="no-exception">正常</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column prop="currentHandler" label="当前办理人" width="110" />
        <el-table-column prop="deadline" label="deadline" width="120" />
        <el-table-column label="版本" width="70" align="center">
          <template #default="{ row }">
            <el-tag size="small" effect="plain" type="info">v{{ row.version }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="120" fixed="right" align="center">
          <template #default="{ row }">
            <el-button size="small" link type="primary" @click="viewDetail(row)">
              查看详情
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="pagination-wrap">
        <el-pagination
          v-model:current-page="pagination.page"
          v-model:page-size="pagination.pageSize"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next, jumper"
          :total="pagination.total"
          background
          @size-change="handlePageChange"
          @current-change="handlePageChange"
        />
      </div>
    </el-card>

    <transition name="fade">
      <el-card v-if="advanceResult" shadow="never" class="result-card">
        <div class="result-header">
          <div class="result-title">
            <el-icon :size="22" :color="advanceResult.totalFailed > 0 ? '#e6a23c' : '#67c23a'">
              <DataAnalysis v-if="advanceResult.totalFailed > 0" />
              <CircleCheckFilled v-else />
            </el-icon>
            <span>批量推进执行结果</span>
          </div>
          <div class="result-summary">
            <el-tag type="primary" effect="light" size="large">
              动作：{{ actionLabelMap[selectedAction] || selectedAction }}
            </el-tag>
          </div>
        </div>

        <el-row :gutter="16" class="result-stats">
          <el-col :span="8">
            <div class="stat-box stat-success-box">
              <div class="stat-label">成功</div>
              <div class="stat-value big success">{{ advanceResult.totalSuccess }}</div>
            </div>
          </el-col>
          <el-col :span="8">
            <div class="stat-box stat-failed-box">
              <div class="stat-label">失败</div>
              <div class="stat-value big danger">{{ advanceResult.totalFailed }}</div>
            </div>
          </el-col>
          <el-col :span="8">
            <div class="stat-box stat-total-box">
              <div class="stat-label">总计</div>
              <div class="stat-value big">{{ advanceResult.totalSuccess + advanceResult.totalFailed }}</div>
            </div>
          </el-col>
        </el-row>

        <div v-if="advanceResult.totalFailed > 0" class="failed-section">
          <div class="section-title">
            <el-icon color="#f56c6c"><Warning /></el-icon>
            <span>失败明细（共 {{ advanceResult.failedIds.length }} 条）</span>
          </div>
          <el-table :data="failedDetails" stripe border size="default" class="failed-table">
            <el-table-column prop="index" label="序号" width="70" align="center" />
            <el-table-column prop="id" label="申请单ID" width="220">
              <template #default="{ row }">
                <span class="mono muted small">{{ row.id }}</span>
              </template>
            </el-table-column>
            <el-table-column label="申请单号" width="180">
              <template #default="{ row }">
                <el-button
                  v-if="row.applicationNo"
                  type="danger"
                  link
                  @click="viewDetailById(row.id)"
                >
                  {{ row.applicationNo }}
                </el-button>
                <span v-else class="muted">-</span>
              </template>
            </el-table-column>
            <el-table-column label="失败原因" min-width="300">
              <template #default="{ row }">
                <el-tag type="danger" effect="light" class="error-tag">
                  {{ row.reason || '未知错误' }}
                </el-tag>
              </template>
            </el-table-column>
          </el-table>
        </div>

        <div class="result-actions">
          <el-button :icon="Refresh" type="primary" @click="handleClearAndRefresh">
            清空结果并刷新列表
          </el-button>
        </div>
      </el-card>
    </transition>
  </div>
</template>

<script setup lang="ts">
import { ElMessage, ElMessageBox } from 'element-plus';
import {
  Search,
  RefreshLeft,
  Promotion,
  CircleCheckFilled,
  Warning,
  DataAnalysis,
  Refresh,
  Pointer,
  CircleCheck,
} from '@element-plus/icons-vue';
import {
  ApplicationStatus,
  StatusDisplayMap,
  StatusTagTypeMap,
  UserRole,
  type SlaughterApplicationItem,
  type PageResult,
  type BatchAdvanceResult,
} from '../types';

const api = useApi();
const auth = useAuthStore();
const router = useRouter();
const tableRef = ref<any>(null);

const roleActionConfig: Record<UserRole, Array<{
  value: string;
  label: string;
  type: 'success' | 'primary';
  statuses: ApplicationStatus[];
  statusText: string;
}>> = {
  [UserRole.FEEDER]: [
    {
      value: 'FEEDER_SUBMIT',
      label: '批量提交',
      type: 'primary',
      statuses: [
        ApplicationStatus.IMPORTED,
        ApplicationStatus.PENDING_CORRECTION,
        ApplicationStatus.VET_RETURNED,
        ApplicationStatus.MANAGER_RETURNED,
      ],
      statusText: '已导入/待补正/兽医退回/场长退回',
    },
  ],
  [UserRole.VET_SUPERVISOR]: [
    {
      value: 'VET_PICKUP',
      label: '批量领取',
      type: 'primary',
      statuses: [ApplicationStatus.FEEDER_SUBMITTED],
      statusText: '饲养员已提交',
    },
    {
      value: 'VET_QUARANTINE_PASS',
      label: '批量检疫通过',
      type: 'success',
      statuses: [ApplicationStatus.VET_REVIEWING],
      statusText: '兽医复核中',
    },
  ],
  [UserRole.FARM_MANAGER]: [
    {
      value: 'MANAGER_PICKUP',
      label: '批量领取',
      type: 'primary',
      statuses: [ApplicationStatus.VET_QUARANTINE_PASS],
      statusText: '检疫通过',
    },
    {
      value: 'MANAGER_SALES_CONFIRM',
      label: '批量销售确认',
      type: 'success',
      statuses: [ApplicationStatus.MANAGER_REVIEWING],
      statusText: '场长复核中',
    },
    {
      value: 'MANAGER_COMPLETE',
      label: '批量办结',
      type: 'success',
      statuses: [ApplicationStatus.MANAGER_SALES_CONFIRMED],
      statusText: '销售确认',
    },
  ],
};

const availableActions = computed(() => {
  const role = auth.userRole as UserRole | undefined;
  if (!role) return [];
  return roleActionConfig[role] || [];
});

const availableStatusOptions = computed(() => {
  const map: Record<string, string> = {};
  availableActions.value.forEach((a) => {
    a.statuses.forEach((s) => {
      map[s] = StatusDisplayMap[s] || s;
    });
  });
  return map;
});

const filterableStatuses = computed(() => {
  const set = new Set<ApplicationStatus>();
  availableActions.value.forEach((a) => {
    a.statuses.forEach((s) => set.add(s));
  });
  return Array.from(set);
});

const actionLabelMap: Record<string, string> = {
  FEEDER_SUBMIT: '批量提交',
  VET_PICKUP: '批量领取',
  VET_QUARANTINE_PASS: '批量检疫通过',
  MANAGER_PICKUP: '批量领取',
  MANAGER_SALES_CONFIRM: '批量销售确认',
  MANAGER_COMPLETE: '批量办结',
};

const filterForm = reactive({
  keyword: '',
  statuses: [] as ApplicationStatus[],
});

const pagination = reactive({
  page: 1,
  pageSize: 10,
  total: 0,
});

const list = ref<SlaughterApplicationItem[]>([]);
const listLoading = ref(false);
const selectedRows = ref<SlaughterApplicationItem[]>([]);
const selectedAction = ref<string>('');
const advancing = ref(false);
const advanceResult = ref<BatchAdvanceResult | null>(null);
const remark = ref('');

const failedDetails = computed(() => {
  if (!advanceResult.value) return [];
  return advanceResult.value.failedIds.map((f, idx) => {
    const matched = list.value.find((r) => r.id === f.id);
    return {
      index: idx + 1,
      id: f.id,
      reason: f.reason,
      applicationNo: matched?.applicationNo || '',
    };
  });
});

const statusTagType = (status: ApplicationStatus) => {
  return StatusTagTypeMap[status] || 'info';
};

const loadList = async () => {
  listLoading.value = true;
  try {
    const params: Record<string, any> = {
      page: pagination.page,
      pageSize: pagination.pageSize,
    };
    if (filterForm.keyword) params.keyword = filterForm.keyword;

    const statusFilter =
      filterForm.statuses.length > 0 ? filterForm.statuses : filterableStatuses.value;
    if (statusFilter.length > 0) {
      params.statuses = statusFilter.join(',');
    }

    const res = await api.get<PageResult<SlaughterApplicationItem>>('/applications', params);
    list.value = res.list || [];
    pagination.total = res.total || 0;
  } catch (e) {
    console.error('load list error:', e);
  } finally {
    listLoading.value = false;
  }
};

const handleSearch = () => {
  pagination.page = 1;
  loadList();
};

const handleReset = () => {
  filterForm.keyword = '';
  filterForm.statuses = [];
  pagination.page = 1;
  loadList();
};

const handlePageChange = () => {
  loadList();
};

const handleSelectionChange = (rows: SlaughterApplicationItem[]) => {
  selectedRows.value = rows;
};

const viewDetail = (row: SlaughterApplicationItem) => {
  router.push(`/detail/${row.id}`);
};

const viewDetailById = (id: string) => {
  router.push(`/detail/${id}`);
};

const handleBatchAdvance = async () => {
  if (selectedRows.value.length === 0) {
    ElMessage.warning('请先勾选需要推进的申请单');
    return;
  }
  if (!selectedAction.value) {
    ElMessage.warning('请选择推进动作');
    return;
  }

  const action = availableActions.value.find((a) => a.value === selectedAction.value);
  if (!action) return;

  const ids = selectedRows.value.map((r) => r.id);
  const actionLabel = actionLabelMap[selectedAction.value] || selectedAction.value;

  let needRemark = false;
  let remarkPlaceholder = '';

  if (
    selectedAction.value === 'VET_QUARANTINE_PASS' ||
    selectedAction.value === 'MANAGER_SALES_CONFIRM'
  ) {
    needRemark = true;
    remarkPlaceholder =
      selectedAction.value === 'VET_QUARANTINE_PASS' ? '选填：检疫合格说明' : '选填：销售合同说明';
  }

  try {
    let remarkInput = '';
    if (needRemark) {
      const { value } = await ElMessageBox.prompt(
        `请输入${actionLabel}备注（可选）`,
        actionLabel,
        {
          inputPlaceholder: remarkPlaceholder,
          type: action.type === 'success' ? 'success' : 'primary',
        },
      );
      remarkInput = value || '';
    } else {
      await ElMessageBox.confirm(
        `确定对已选的 ${ids.length} 条申请单执行「${actionLabel}」吗？`,
        '批量推进确认',
        {
          type: 'warning',
          confirmButtonText: `确认${actionLabel}`,
          cancelButtonText: '取消',
        },
      );
    }

    advancing.value = true;

    const body: any = {
      ids,
      action: selectedAction.value,
    };
    if (remarkInput) body.remark = remarkInput;

    const res = await api.post<BatchAdvanceResult>('/applications/batch-advance', body);
    advanceResult.value = res;

    advancing.value = false;

    if (res.totalFailed === 0) {
      ElMessage.success(`批量推进成功！共 ${res.totalSuccess} 条`);
    } else if (res.totalSuccess === 0) {
      ElMessage.error(`批量推进全部失败！${res.totalFailed} 条，详情请见下方结果区`);
    } else {
      ElMessage.warning(
        `部分成功：成功 ${res.totalSuccess} 条，失败 ${res.totalFailed} 条，详情请见下方`,
      );
    }

    if (tableRef.value) {
      tableRef.value.clearSelection();
    }
    selectedAction.value = '';

    loadList();
  } catch (err: any) {
    advancing.value = false;
    if (err !== 'cancel' && err !== undefined) {
      const msg = err?.data?.message || err?.message || '批量推进失败，请重试';
      ElMessage.error(msg);
    }
  }
};

const handleClearAndRefresh = () => {
  advanceResult.value = null;
  selectedAction.value = '';
  if (tableRef.value) {
    tableRef.value.clearSelection();
  }
  loadList();
};

onMounted(() => {
  loadList();
});
</script>

<style scoped>
.batch-advance-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.filter-card,
.table-card,
.result-card {
  border-radius: 10px;
}

.filter-form {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
}

.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 2px 14px;
  border-bottom: 1px solid #ebeef5;
  margin-bottom: 12px;
  flex-wrap: wrap;
  gap: 12px;
}

.toolbar-left {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.selected-tag {
  font-size: 14px;
}

.selected-tag :deep(b) {
  font-size: 15px;
  padding: 0 2px;
}

.toolbar-right {
  display: flex;
  align-items: center;
  gap: 10px;
}

.hint-text {
  font-size: 12px;
}

.scene-tip {
  margin-bottom: 14px;
}

.tip-list {
  margin: 6px 0 0 18px;
  padding: 0;
  line-height: 1.9;
  font-size: 13px;
  color: #606266;
}

.data-table {
  width: 100%;
}

.barn-batch {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.exception-wrap {
  min-height: 40px;
}

.no-exception {
  color: #909399;
  font-size: 13px;
}

.mono {
  font-family: monospace;
}

.pagination-wrap {
  margin-top: 20px;
  display: flex;
  justify-content: flex-end;
}

.result-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
  flex-wrap: wrap;
  gap: 10px;
}

.result-title {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 16px;
  font-weight: 700;
  color: #1f2d3d;
}

.result-stats {
  margin-bottom: 16px;
}

.stat-box {
  background: #fafbfc;
  border-radius: 10px;
  padding: 18px 16px;
  text-align: center;
  border: 1px solid #ebeef5;
}

.stat-label {
  color: #909399;
  font-size: 13px;
  margin-bottom: 8px;
  font-weight: 500;
}

.stat-value.big {
  font-size: 30px;
  font-weight: 700;
  color: #303133;
}

.stat-value.success {
  color: #67c23a;
}
.stat-value.danger {
  color: #f56c6c;
}

.stat-success-box {
  background: linear-gradient(135deg, #f0f9eb, #e1f3d8);
}

.stat-failed-box {
  background: linear-gradient(135deg, #fef0f0, #fde2e2);
}

.stat-total-box {
  background: linear-gradient(135deg, #f4f4f5, #e9e9eb);
}

.failed-section {
  margin-top: 10px;
}

.section-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 600;
  color: #303133;
  margin-bottom: 12px;
}

.failed-table {
  margin-bottom: 8px;
}

.error-tag {
  word-break: break-all;
}

.result-actions {
  margin-top: 22px;
  display: flex;
  gap: 12px;
  justify-content: center;
}

.small {
  font-size: 12px;
}

.muted {
  color: #909399;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.3s ease, transform 0.3s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}
</style>
