<template>
  <div class="index-page">
    <el-row :gutter="16" class="stats-row">
      <el-col :span="6">
        <el-card
          shadow="hover"
          class="stat-card stat-total"
          :class="{ active: activeGroup === null }"
          @click="handleStatClick(null)"
        >
          <div class="stat-inner">
            <div class="stat-icon-wrap">
              <el-icon :size="32"><DocumentCopy /></el-icon>
            </div>
            <div class="stat-info">
              <div class="stat-value">{{ stats.total }}</div>
              <div class="stat-label">总数</div>
            </div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card
          shadow="hover"
          class="stat-card stat-pending"
          :class="{ active: activeGroup === ListGroup.PENDING_CORRECTION }"
          @click="handleStatClick(ListGroup.PENDING_CORRECTION)"
        >
          <div class="stat-inner">
            <div class="stat-icon-wrap">
              <el-icon :size="32"><EditPen /></el-icon>
            </div>
            <div class="stat-info">
              <div class="stat-value">{{ stats.pendingCorrection }}</div>
              <div class="stat-label">待补正</div>
            </div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card
          shadow="hover"
          class="stat-card stat-reviewing"
          :class="{ active: activeGroup === ListGroup.REVIEWING }"
          @click="handleStatClick(ListGroup.REVIEWING)"
        >
          <div class="stat-inner">
            <div class="stat-icon-wrap">
              <el-icon :size="32"><Clock /></el-icon>
            </div>
            <div class="stat-info">
              <div class="stat-value">{{ stats.reviewing }}</div>
              <div class="stat-label">复核中</div>
            </div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card
          shadow="hover"
          class="stat-card stat-completed"
          :class="{ active: activeGroup === ListGroup.COMPLETED }"
          @click="handleStatClick(ListGroup.COMPLETED)"
        >
          <div class="stat-inner">
            <div class="stat-icon-wrap">
              <el-icon :size="32"><CircleCheckFilled /></el-icon>
            </div>
            <div class="stat-info">
              <div class="stat-value">{{ stats.completed }}</div>
              <div class="stat-label">办结</div>
            </div>
          </div>
        </el-card>
      </el-col>
    </el-row>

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
        <el-form-item label="类型">
          <el-select v-model="filterForm.livestockType" placeholder="畜禽类型" clearable style="width: 140px">
            <el-option label="生猪" value="生猪" />
            <el-option label="肉牛" value="肉牛" />
            <el-option label="肉羊" value="肉羊" />
          </el-select>
        </el-form-item>
        <el-form-item label="养殖场">
          <el-select v-model="filterForm.farmName" placeholder="养殖场" clearable style="width: 160px">
            <el-option label="第一养殖场" value="第一养殖场" />
            <el-option label="第二养殖场" value="第二养殖场" />
            <el-option label="第三养殖场" value="第三养殖场" />
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="filterForm.statuses" placeholder="可推进状态" clearable style="width: 160px">
            <el-option
              v-for="s in advanceableStatuses"
              :key="s"
              :label="StatusDisplayMap[s] || s"
              :value="s"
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
      <el-tabs v-model="activeTab" @tab-change="handleTabChange" class="group-tabs">
        <el-tab-pane :name="ListGroup.PENDING_CORRECTION">
          <template #label>
            <span class="tab-label">
              待补正
              <el-badge
                v-if="stats.pendingCorrection > 0"
                :value="stats.pendingCorrection"
                type="warning"
                class="tab-badge"
              />
            </span>
          </template>
        </el-tab-pane>
        <el-tab-pane :name="ListGroup.REVIEWING">
          <template #label>
            <span class="tab-label">
              复核中
              <el-badge
                v-if="stats.reviewing > 0"
                :value="stats.reviewing"
                type="primary"
                class="tab-badge"
              />
            </span>
          </template>
        </el-tab-pane>
        <el-tab-pane :name="ListGroup.COMPLETED">
          <template #label>
            <span class="tab-label">
              办结
              <el-badge
                v-if="stats.completed > 0"
                :value="stats.completed"
                type="success"
                class="tab-badge"
              />
            </span>
          </template>
        </el-tab-pane>
      </el-tabs>

      <el-table
        v-loading="listLoading"
        :data="list"
        stripe
        border
        class="data-table"
        :header-cell-style="{ background: '#fafafa', color: '#303133', fontWeight: 600 }"
      >
        <el-table-column prop="applicationNo" label="申请单号" width="170" fixed />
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
        <el-table-column label="状态" width="120">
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
        <el-table-column label="补正次数" width="90" align="center">
          <template #default="{ row }">
            <el-tag
              v-if="row.correctionCount > 0"
              :type="row.correctionCount >= 3 ? 'danger' : 'warning'"
              size="small"
              effect="dark"
            >
              {{ row.correctionCount }}
            </el-tag>
            <span v-else style="color: #909399">0</span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="340" fixed="right">
          <template #default="{ row }">
            <div class="action-buttons">
              <template v-if="auth.isFeeder">
                <el-button
                  v-if="showFeederCorrect(row.status)"
                  type="primary"
                  size="small"
                  @click="feederCorrect(row)"
                >
                  补正并提交
                </el-button>
              </template>

              <template v-if="auth.isVet">
                <el-button
                  v-if="row.status === ApplicationStatus.FEEDER_SUBMITTED"
                  type="primary"
                  size="small"
                  @click="vetPickup(row)"
                >
                  领取
                </el-button>
                <template v-if="row.status === ApplicationStatus.VET_REVIEWING">
                  <el-button type="success" size="small" @click="vetPass(row)">检疫通过</el-button>
                  <el-button type="danger" size="small" @click="vetReturn(row)">退回</el-button>
                </template>
              </template>

              <template v-if="auth.isManager">
                <el-button
                  v-if="row.status === ApplicationStatus.VET_QUARANTINE_PASS"
                  type="primary"
                  size="small"
                  @click="managerPickup(row)"
                >
                  领取
                </el-button>
                <el-button
                  v-if="row.status === ApplicationStatus.MANAGER_REVIEWING"
                  type="success"
                  size="small"
                  @click="managerSalesConfirm(row)"
                >
                  销售确认
                </el-button>
                <el-button
                  v-if="row.status === ApplicationStatus.MANAGER_SALES_CONFIRMED"
                  type="success"
                  size="small"
                  @click="managerComplete(row)"
                >
                  办结
                </el-button>
                <el-button
                  v-if="showManagerReturn(row.status)"
                  type="danger"
                  size="small"
                  @click="managerReturn(row)"
                >
                  退回
                </el-button>
              </template>

              <el-button size="small" @click="viewDetail(row)">查看详情</el-button>
            </div>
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
  </div>
</template>

<script setup lang="ts">
import { ElMessage, ElMessageBox } from 'element-plus';
import {
  DocumentCopy,
  EditPen,
  Clock,
  CircleCheckFilled,
  Search,
  RefreshLeft,
} from '@element-plus/icons-vue';
import {
  ApplicationStatus,
  StatusDisplayMap,
  StatusTagTypeMap,
  ListGroup,
  ActionType,
  type SlaughterApplicationItem,
  type StatsResult,
  type PageResult,
  type ActionMapItem,
} from '../types';

const api = useApi();
const auth = useAuthStore();
const router = useRouter();

const stats = reactive<StatsResult>({
  pendingCorrection: 0,
  reviewing: 0,
  completed: 0,
  total: 0,
  advanceableStatuses: [],
  actionMap: [],
});

const advanceableStatuses = ref<ApplicationStatus[]>([]);
const actionMapItems = ref<ActionMapItem[]>([]);

const activeTab = ref<ListGroup>(ListGroup.PENDING_CORRECTION);
const activeGroup = ref<ListGroup | null>(null);

const filterForm = reactive({
  keyword: '',
  livestockType: '',
  farmName: '',
  statuses: '' as ApplicationStatus | '',
});

const pagination = reactive({
  page: 1,
  pageSize: 10,
  total: 0,
});

const list = ref<SlaughterApplicationItem[]>([]);
const listLoading = ref(false);
const statsLoading = ref(false);

const statusTagType = (status: ApplicationStatus) => {
  return StatusTagTypeMap[status] || 'info';
};

const showFeederCorrect = (status: ApplicationStatus) => {
  return [
    ApplicationStatus.IMPORTED,
    ApplicationStatus.PENDING_CORRECTION,
    ApplicationStatus.VET_RETURNED,
    ApplicationStatus.MANAGER_RETURNED,
  ].includes(status);
};

const showManagerReturn = (status: ApplicationStatus) => {
  return [
    ApplicationStatus.MANAGER_REVIEWING,
    ApplicationStatus.MANAGER_SALES_CONFIRMED,
  ].includes(status);
};

const loadStats = async () => {
  statsLoading.value = true;
  try {
    const res = await api.get<StatsResult>('/applications/stats');
    Object.assign(stats, res);
    advanceableStatuses.value = res.advanceableStatuses || [];
    actionMapItems.value = res.actionMap || [];
  } catch (e) {
    console.error('load stats error:', e);
  } finally {
    statsLoading.value = false;
  }
};

const loadList = async () => {
  listLoading.value = true;
  try {
    const params: Record<string, any> = {
      group: activeGroup.value ?? activeTab.value,
      page: pagination.page,
      pageSize: pagination.pageSize,
    };
    if (filterForm.keyword) params.keyword = filterForm.keyword;
    if (filterForm.livestockType) params.livestockType = filterForm.livestockType;
    if (filterForm.farmName) params.farmName = filterForm.farmName;
    if (filterForm.statuses) params.statuses = filterForm.statuses;

    const res = await api.get<PageResult<SlaughterApplicationItem>>('/applications', params);
    list.value = res.list || [];
    pagination.total = res.total || 0;
  } catch (e) {
    console.error('load list error:', e);
  } finally {
    listLoading.value = false;
  }
};

const handleStatClick = (group: ListGroup | null) => {
  activeGroup.value = group;
  if (group === ListGroup.PENDING_CORRECTION) activeTab.value = ListGroup.PENDING_CORRECTION;
  else if (group === ListGroup.REVIEWING) activeTab.value = ListGroup.REVIEWING;
  else if (group === ListGroup.COMPLETED) activeTab.value = ListGroup.COMPLETED;
  pagination.page = 1;
  loadList();
};

const handleTabChange = () => {
  if (activeGroup.value) activeGroup.value = null;
  pagination.page = 1;
  loadList();
};

const handleSearch = () => {
  pagination.page = 1;
  loadList();
};

const handleReset = () => {
  filterForm.keyword = '';
  filterForm.livestockType = '';
  filterForm.farmName = '';
  filterForm.statuses = '';
  pagination.page = 1;
  loadList();
};

const handlePageChange = () => {
  loadList();
};

const feederCorrect = (row: SlaughterApplicationItem) => {
  router.push(`/detail/${row.id}`);
};

const vetPickup = async (row: SlaughterApplicationItem) => {
  try {
    await ElMessageBox.confirm(`确定领取申请单「${row.applicationNo}」吗？`, '领取确认', {
      type: 'primary',
    });
    await api.post(`/applications/${row.id}/vet-pickup`);
    ElMessage.success('领取成功');
    refreshAll();
  } catch {
    // cancel
  }
};

const vetPass = async (row: SlaughterApplicationItem) => {
  try {
    const { value } = await ElMessageBox.prompt('请输入检疫通过备注（可选）', '检疫通过', {
      inputPlaceholder: '选填：检疫合格说明',
      type: 'success',
    });
    await api.post(`/applications/${row.id}/vet-quarantine-pass`, { remark: value });
    ElMessage.success('检疫通过');
    refreshAll();
  } catch {
    // cancel
  }
};

const vetReturn = async (row: SlaughterApplicationItem) => {
  try {
    const { value } = await ElMessageBox.prompt('请输入退回原因', '退回申请单', {
      inputPlaceholder: '请说明退回原因',
      inputValidator: (v: string) => !!v?.trim() || '退回原因不能为空',
      type: 'error',
    });
    await api.post(`/applications/${row.id}/vet-return`, { reason: value });
    ElMessage.success('退回成功');
    refreshAll();
  } catch {
    // cancel
  }
};

const managerPickup = async (row: SlaughterApplicationItem) => {
  try {
    await ElMessageBox.confirm(`确定领取申请单「${row.applicationNo}」吗？`, '领取确认', {
      type: 'primary',
    });
    await api.post(`/applications/${row.id}/manager-pickup`);
    ElMessage.success('领取成功');
    refreshAll();
  } catch {
    // cancel
  }
};

const managerSalesConfirm = async (row: SlaughterApplicationItem) => {
  try {
    const { value } = await ElMessageBox.prompt('请输入销售确认备注（可选）', '销售确认', {
      inputPlaceholder: '选填：销售合同说明',
      type: 'success',
    });
    await api.post(`/applications/${row.id}/manager-sales-confirm`, { remark: value });
    ElMessage.success('销售确认成功');
    refreshAll();
  } catch {
    // cancel
  }
};

const managerComplete = async (row: SlaughterApplicationItem) => {
  try {
    await ElMessageBox.confirm(
      `确认办结申请单「${row.applicationNo}」吗？办结后不可撤销。`,
      '办结确认',
      { type: 'warning', confirmButtonText: '确认办结' },
    );
    await api.post(`/applications/${row.id}/manager-complete`);
    ElMessage.success('已办结');
    refreshAll();
  } catch {
    // cancel
  }
};

const managerReturn = async (row: SlaughterApplicationItem) => {
  try {
    const { value } = await ElMessageBox.prompt('请输入退回原因', '场长退回', {
      inputPlaceholder: '请说明退回原因',
      inputValidator: (v: string) => !!v?.trim() || '退回原因不能为空',
      type: 'error',
    });
    await api.post(`/applications/${row.id}/manager-return`, { reason: value });
    ElMessage.success('退回成功');
    refreshAll();
  } catch {
    // cancel
  }
};

const viewDetail = (row: SlaughterApplicationItem) => {
  router.push(`/detail/${row.id}`);
};

const refreshAll = async () => {
  await Promise.all([loadStats(), loadList()]);
};

onMounted(() => {
  refreshAll();
});
</script>

<style scoped>
.index-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.stats-row {
  margin-bottom: 4px;
}

.stat-card {
  cursor: pointer;
  border-radius: 12px;
  transition: all 0.25s ease;
  border: 2px solid transparent;
}

.stat-card.active {
  transform: translateY(-2px);
  box-shadow: 0 8px 24px rgba(64, 158, 255, 0.2);
}

.stat-card.active.stat-total {
  border-color: #909399;
}
.stat-card.active.stat-pending {
  border-color: #e6a23c;
}
.stat-card.active.stat-reviewing {
  border-color: #409eff;
}
.stat-card.active.stat-completed {
  border-color: #67c23a;
}

.stat-card :deep(.el-card__body) {
  padding: 20px;
}

.stat-inner {
  display: flex;
  align-items: center;
  gap: 16px;
}

.stat-icon-wrap {
  width: 56px;
  height: 56px;
  border-radius: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.stat-total .stat-icon-wrap {
  background: linear-gradient(135deg, #eceff1, #cfd8dc);
  color: #546e7a;
}
.stat-pending .stat-icon-wrap {
  background: linear-gradient(135deg, #fff3e0, #ffe0b2);
  color: #e65100;
}
.stat-reviewing .stat-icon-wrap {
  background: linear-gradient(135deg, #e3f2fd, #bbdefb);
  color: #1565c0;
}
.stat-completed .stat-icon-wrap {
  background: linear-gradient(135deg, #e8f5e9, #c8e6c9);
  color: #2e7d32;
}

.stat-info {
  display: flex;
  flex-direction: column;
}

.stat-value {
  font-size: 28px;
  font-weight: 700;
  line-height: 1.2;
  color: #263238;
}

.stat-label {
  font-size: 13px;
  color: #78909c;
  margin-top: 4px;
  font-weight: 500;
}

.filter-card,
.table-card {
  border-radius: 10px;
}

.filter-form {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
}

.group-tabs {
  margin-bottom: 16px;
}

.group-tabs :deep(.el-tabs__header) {
  margin: 0 0 16px;
}

.tab-label {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 15px;
  font-weight: 600;
}

.tab-badge {
  margin-left: 2px;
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

.action-buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.pagination-wrap {
  margin-top: 20px;
  display: flex;
  justify-content: flex-end;
}
</style>
