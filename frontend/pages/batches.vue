<template>
  <div class="batches-page">
    <el-card shadow="never" class="filter-card">
      <el-form :model="filterForm" inline label-width="80px" class="filter-form">
        <el-form-item label="关键词">
          <el-input
            v-model="filterForm.keyword"
            placeholder="批次号/文件名/导入人 模糊搜"
            clearable
            style="width: 260px"
            @keyup.enter="handleSearch"
          />
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="filterForm.status" placeholder="全部状态" clearable style="width: 160px">
            <el-option
              v-for="(label, key) in ImportStatusDisplayMap"
              :key="key"
              :label="label"
              :value="key"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="导入时间">
          <el-date-picker
            v-model="dateRange"
            type="daterange"
            range-separator="至"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            value-format="YYYY-MM-DD"
            style="width: 280px"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :icon="Search" @click="handleSearch">搜索</el-button>
          <el-button :icon="RefreshLeft" @click="handleReset">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-row :gutter="16" class="stats-row">
      <el-col :span="6">
        <el-card
          shadow="hover"
          class="stat-card stat-total"
          :class="{ active: activeFilter === null }"
          @click="filterByStatus(null)"
        >
          <div class="stat-inner">
            <div class="stat-icon-wrap">
              <el-icon :size="28"><Tickets /></el-icon>
            </div>
            <div class="stat-info">
              <div class="stat-value">{{ stats.total }}</div>
              <div class="stat-label">全部批次</div>
            </div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card
          shadow="hover"
          class="stat-card stat-success"
          :class="{ active: activeFilter === ImportRecordStatus.SUCCESS }"
          @click="filterByStatus(ImportRecordStatus.SUCCESS)"
        >
          <div class="stat-inner">
            <div class="stat-icon-wrap">
              <el-icon :size="28"><CircleCheckFilled /></el-icon>
            </div>
            <div class="stat-info">
              <div class="stat-value">{{ stats.success }}</div>
              <div class="stat-label">成功</div>
            </div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card
          shadow="hover"
          class="stat-card stat-failed"
          :class="{ active: activeFilter === ImportRecordStatus.FAILED }"
          @click="filterByStatus(ImportRecordStatus.FAILED)"
        >
          <div class="stat-inner">
            <div class="stat-icon-wrap">
              <el-icon :size="28"><CircleCloseFilled /></el-icon>
            </div>
            <div class="stat-info">
              <div class="stat-value">{{ stats.failed }}</div>
              <div class="stat-label">失败</div>
            </div>
          </div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card
          shadow="hover"
          class="stat-card stat-partial"
          :class="{ active: activeFilter === ImportRecordStatus.PARTIAL }"
          @click="filterByStatus(ImportRecordStatus.PARTIAL)"
        >
          <div class="stat-inner">
            <div class="stat-icon-wrap">
              <el-icon :size="28"><WarningFilled /></el-icon>
            </div>
            <div class="stat-info">
              <div class="stat-value">{{ stats.partial }}</div>
              <div class="stat-label">部分成功</div>
            </div>
          </div>
        </el-card>
      </el-col>
    </el-row>

    <el-card shadow="never" class="table-card">
      <el-table
        v-loading="listLoading"
        :data="list"
        stripe
        border
        class="data-table"
        :header-cell-style="{ background: '#fafafa', color: '#303133', fontWeight: 600 }"
      >
        <el-table-column label="批次号" width="200" fixed>
          <template #default="{ row }">
            <el-button type="primary" link @click="openDetail(row)">
              <el-icon><Document /></el-icon>
              <span class="batch-no-link">{{ row.batchNo }}</span>
            </el-button>
          </template>
        </el-table-column>
        <el-table-column prop="fileName" label="文件名" min-width="180" show-overflow-tooltip />
        <el-table-column label="数据概览" width="200" align="center">
          <template #default="{ row }">
            <div class="count-wrap">
              <span class="total-count">{{ row.totalCount }}</span>
              <span class="count-sep"> = </span>
              <span class="success-count">{{ row.successCount }}</span>
              <span class="count-plus"> + </span>
              <span class="failed-count">{{ row.failedCount }}</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="110" align="center">
          <template #default="{ row }">
            <el-tag :type="statusTagType(row.status)" effect="light">
              {{ row.statusName || ImportStatusDisplayMap[row.status] }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="importedByName" label="导入人" width="110" />
        <el-table-column label="导入时间" width="170">
          <template #default="{ row }">
            {{ formatDate(row.createdAt) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="220" fixed="right" align="center">
          <template #default="{ row }">
            <el-button type="primary" link size="small" @click="openDetail(row)">
              查看详情
            </el-button>
            <el-button
              v-if="row.failedCount > 0"
              type="danger"
              link
              size="small"
              @click="openDetail(row, 'failed')"
            >
              查看失败记录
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

    <el-drawer
      v-model="drawerVisible"
      :title="drawerTitle"
      direction="rtl"
      size="60%"
      destroy-on-close
      class="detail-drawer"
    >
      <div v-if="currentBatch" class="drawer-content">
        <el-alert
          v-if="currentBatch.status === ImportRecordStatus.PARTIAL"
          type="warning"
          :closable="false"
          show-icon
          class="batch-tip"
        >
          <template #title>
            批次状态：{{ ImportStatusDisplayMap[currentBatch.status] }}。
            成功的申请单可直接前往办理，失败的请修正后重新导入。
          </template>
        </el-alert>
        <el-alert
          v-else-if="currentBatch.status === ImportRecordStatus.FAILED"
          type="error"
          :closable="false"
          show-icon
          class="batch-tip"
        >
          <template #title>
            本批次全部导入失败，请参照失败记录修正数据后重新上传。
          </template>
        </el-alert>
        <el-alert
          v-else
          type="success"
          :closable="false"
          show-icon
          class="batch-tip"
        >
          <template #title>
            本批次全部导入成功，所有申请单已创建，可前往列表办理。
          </template>
        </el-alert>

        <el-descriptions :column="2" border class="batch-desc">
          <el-descriptions-item label="批次号">
            <span class="mono">{{ currentBatch.batchNo }}</span>
          </el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="statusTagType(currentBatch.status)" effect="light">
              {{ currentBatch.statusName || ImportStatusDisplayMap[currentBatch.status] }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="文件名">
            <span :title="currentBatch.fileName || ''">{{ currentBatch.fileName || '-' }}</span>
          </el-descriptions-item>
          <el-descriptions-item label="导入人 / 时间">
            {{ currentBatch.importedByName || '-' }} / {{ formatDate(currentBatch.createdAt) }}
          </el-descriptions-item>
          <el-descriptions-item label="总数">{{ currentBatch.totalCount }}</el-descriptions-item>
          <el-descriptions-item label="成功 / 失败">
            <span class="success">{{ currentBatch.successCount }}</span>
            <span class="sep"> / </span>
            <span class="danger">{{ currentBatch.failedCount }}</span>
          </el-descriptions-item>
        </el-descriptions>

        <div class="tab-section">
          <el-tabs v-model="activeTab" @tab-change="handleTabChange">
            <el-tab-pane label="成功记录" name="success">
              <el-table
                v-loading="successLoading"
                :data="successList"
                stripe
                border
                size="small"
                class="record-table"
              >
                <el-table-column prop="rowIndex" label="行号" width="80" align="center" />
                <el-table-column prop="applicationNo" label="申请单号" width="170">
                  <template #default="{ row }">
                    <el-button
                      v-if="row.generatedApplicationId"
                      type="primary"
                      link
                      size="small"
                      @click="goToDetail(row.generatedApplicationId)"
                    >
                      {{ row.applicationNo }}
                    </el-button>
                    <span v-else>{{ row.applicationNo || '-' }}</span>
                  </template>
                </el-table-column>
                <el-table-column label="行数据预览">
                  <template #default="{ row }">
                    <div class="row-preview">
                      <template v-if="row.rowData">
                        <span v-if="row.rowData.农场名 || row.rowData.farmName">
                          {{ row.rowData.农场名 || row.rowData.farmName }} /
                        </span>
                        <span v-if="row.rowData.畜禽类型 || row.rowData.livestockType">
                          {{ row.rowData.畜禽类型 || row.rowData.livestockType }} /
                        </span>
                        <span class="muted">
                          {{ row.rowData.数量 || row.rowData.quantity || 0 }} 头
                        </span>
                      </template>
                      <span v-else class="muted">-</span>
                    </div>
                  </template>
                </el-table-column>
                <el-table-column label="操作" width="120" align="center">
                  <template #default="{ row }">
                    <el-button
                      v-if="row.generatedApplicationId"
                      type="primary"
                      link
                      size="small"
                      @click="goToDetail(row.generatedApplicationId)"
                    >
                      办理申请单
                    </el-button>
                  </template>
                </el-table-column>
              </el-table>

              <div class="inner-pagination">
                <el-pagination
                  v-model:current-page="successPagination.page"
                  v-model:page-size="successPagination.pageSize"
                  :page-sizes="[10, 20, 50]"
                  layout="total, prev, pager, next"
                  :total="successPagination.total"
                  background
                  small
                  @size-change="loadSuccessRecords"
                  @current-change="loadSuccessRecords"
                />
              </div>
            </el-tab-pane>

            <el-tab-pane label="失败记录" name="failed">
              <el-table
                v-loading="failedLoading"
                :data="failedList"
                stripe
                border
                size="small"
                class="record-table"
              >
                <el-table-column prop="rowIndex" label="行号" width="70" align="center" />
                <el-table-column prop="applicationNo" label="申请单号" width="150" />
                <el-table-column label="错误原因" min-width="200">
                  <template #default="{ row }">
                    <el-tag type="danger" effect="light" class="error-tag">
                      {{ row.errorMessage || '未知错误' }}
                    </el-tag>
                  </template>
                </el-table-column>
                <el-table-column label="原始行数据" min-width="260">
                  <template #default="{ row }">
                    <el-tooltip
                      v-if="row.rowData"
                      effect="dark"
                      placement="top-start"
                      :show-after="300"
                    >
                      <template #content>
                        <pre class="json-prettify">{{ formatJson(row.rowData) }}</pre>
                      </template>
                      <div class="row-data-compact">
                        <el-icon color="#909399" :size="14"><Document /></el-icon>
                        <span class="muted small">
                          共 {{ Object.keys(row.rowData).length }} 个字段，悬停查看详情
                        </span>
                      </div>
                    </el-tooltip>
                    <span v-else class="muted">-</span>
                  </template>
                </el-table-column>
              </el-table>

              <div class="inner-pagination">
                <el-pagination
                  v-model:current-page="failedPagination.page"
                  v-model:page-size="failedPagination.pageSize"
                  :page-sizes="[10, 20, 50]"
                  layout="total, prev, pager, next"
                  :total="failedPagination.total"
                  background
                  small
                  @size-change="loadFailedRecords"
                  @current-change="loadFailedRecords"
                />
              </div>
            </el-tab-pane>
          </el-tabs>
        </div>

        <div class="drawer-footer">
          <el-button :icon="House" type="primary" @click="goToHome">
            前往申请单办理
          </el-button>
        </div>
      </div>
    </el-drawer>
  </div>
</template>

<script setup lang="ts">
import { ElMessage } from 'element-plus';
import {
  Search,
  RefreshLeft,
  Tickets,
  CircleCheckFilled,
  CircleCloseFilled,
  WarningFilled,
  Document,
  House,
} from '@element-plus/icons-vue';
import {
  ImportRecordStatus,
  ImportStatusDisplayMap,
  type ImportBatchItem,
  type ImportRecordItem,
  type PageResult,
} from '../types';

const api = useApi();
const router = useRouter();

const filterForm = reactive({
  keyword: '',
  status: '' as ImportRecordStatus | '',
});
const dateRange = ref<string[] | null>(null);
const activeFilter = ref<ImportRecordStatus | null>(null);

const pagination = reactive({
  page: 1,
  pageSize: 10,
  total: 0,
});

const list = ref<ImportBatchItem[]>([]);
const listLoading = ref(false);

const stats = reactive({
  total: 0,
  success: 0,
  failed: 0,
  partial: 0,
});

const statusTagType = (status: ImportRecordStatus) => {
  if (status === ImportRecordStatus.SUCCESS) return 'success';
  if (status === ImportRecordStatus.FAILED) return 'danger';
  return 'warning';
};

const formatDate = (val: string | null) => {
  if (!val) return '-';
  return val.replace('T', ' ').slice(0, 16);
};

const formatJson = (obj: Record<string, any>) => {
  try {
    return JSON.stringify(obj, null, 2);
  } catch {
    return String(obj);
  }
};

const loadList = async () => {
  listLoading.value = true;
  try {
    const params: Record<string, any> = {
      page: pagination.page,
      pageSize: pagination.pageSize,
    };
    if (filterForm.keyword) params.keyword = filterForm.keyword;
    if (filterForm.status) params.status = filterForm.status;
    if (activeFilter.value) params.status = activeFilter.value;
    if (dateRange.value && dateRange.value.length === 2) {
      params.startDate = dateRange.value[0];
      params.endDate = dateRange.value[1];
    }

    const res = await api.get<PageResult<ImportBatchItem>>('/imports/batches', params);
    list.value = res.list || [];
    pagination.total = res.total || 0;

    stats.total = pagination.total;
    stats.success = list.value.filter((b) => b.status === ImportRecordStatus.SUCCESS).length;
    stats.failed = list.value.filter((b) => b.status === ImportRecordStatus.FAILED).length;
    stats.partial = list.value.filter((b) => b.status === ImportRecordStatus.PARTIAL).length;
  } catch (e) {
    console.error('load batches error:', e);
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
  filterForm.status = '';
  dateRange.value = null;
  activeFilter.value = null;
  pagination.page = 1;
  loadList();
};

const filterByStatus = (status: ImportRecordStatus | null) => {
  activeFilter.value = status;
  filterForm.status = status || '';
  pagination.page = 1;
  loadList();
};

const handlePageChange = () => {
  loadList();
};

const drawerVisible = ref(false);
const currentBatch = ref<ImportBatchItem | null>(null);
const activeTab = ref<'success' | 'failed'>('success');

const successList = ref<ImportRecordItem[]>([]);
const failedList = ref<ImportRecordItem[]>([]);
const successLoading = ref(false);
const failedLoading = ref(false);

const successPagination = reactive({
  page: 1,
  pageSize: 10,
  total: 0,
});
const failedPagination = reactive({
  page: 1,
  pageSize: 10,
  total: 0,
});

const drawerTitle = computed(() => {
  if (!currentBatch.value) return '批次详情';
  return `批次详情 - ${currentBatch.value.batchNo}`;
});

const openDetail = async (row: ImportBatchItem, tab: 'success' | 'failed' = 'success') => {
  currentBatch.value = row;
  activeTab.value = tab;
  drawerVisible.value = true;

  try {
    const detailRes = await api.get<any>(`/imports/batches/${row.id}`);
    const batch = detailRes?.batch || detailRes?.data?.batch;
    if (batch) {
      Object.assign(currentBatch.value, batch);
    }
  } catch (e) {
    console.error('load batch detail error:', e);
  }

  successPagination.page = 1;
  failedPagination.page = 1;
  loadSuccessRecords();
  loadFailedRecords();
};

const handleTabChange = (tab: string) => {
  if (tab === 'success' && successList.value.length === 0) {
    loadSuccessRecords();
  } else if (tab === 'failed' && failedList.value.length === 0) {
    loadFailedRecords();
  }
};

const loadSuccessRecords = async () => {
  if (!currentBatch.value) return;
  successLoading.value = true;
  try {
    const res = await api.get<PageResult<ImportRecordItem>>(
      `/imports/batches/${currentBatch.value.id}/records`,
      {
        page: successPagination.page,
        pageSize: successPagination.pageSize,
        isSuccess: true,
      },
    );
    successList.value = res.list || [];
    successPagination.total = res.total || 0;
  } catch (e) {
    console.error('load success records error:', e);
  } finally {
    successLoading.value = false;
  }
};

const loadFailedRecords = async () => {
  if (!currentBatch.value) return;
  failedLoading.value = true;
  try {
    const res = await api.get<PageResult<ImportRecordItem>>(
      `/imports/batches/${currentBatch.value.id}/records`,
      {
        page: failedPagination.page,
        pageSize: failedPagination.pageSize,
        isSuccess: false,
      },
    );
    failedList.value = res.list || [];
    failedPagination.total = res.total || 0;
  } catch (e) {
    console.error('load failed records error:', e);
  } finally {
    failedLoading.value = false;
  }
};

const goToDetail = (id: string) => {
  router.push(`/detail/${id}`);
};

const goToHome = () => {
  router.push('/');
};

onMounted(() => {
  loadList();
});
</script>

<style scoped>
.batches-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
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
.stat-card.active.stat-success {
  border-color: #67c23a;
}
.stat-card.active.stat-failed {
  border-color: #f56c6c;
}
.stat-card.active.stat-partial {
  border-color: #e6a23c;
}

.stat-card :deep(.el-card__body) {
  padding: 16px;
}

.stat-inner {
  display: flex;
  align-items: center;
  gap: 14px;
}

.stat-icon-wrap {
  width: 48px;
  height: 48px;
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.stat-total .stat-icon-wrap {
  background: linear-gradient(135deg, #eceff1, #cfd8dc);
  color: #546e7a;
}
.stat-success .stat-icon-wrap {
  background: linear-gradient(135deg, #e8f5e9, #c8e6c9);
  color: #2e7d32;
}
.stat-failed .stat-icon-wrap {
  background: linear-gradient(135deg, #ffebee, #ffcdd2);
  color: #c62828;
}
.stat-partial .stat-icon-wrap {
  background: linear-gradient(135deg, #fff8e1, #ffecb3);
  color: #f57c00;
}

.stat-info {
  display: flex;
  flex-direction: column;
}

.stat-value {
  font-size: 24px;
  font-weight: 700;
  line-height: 1.2;
  color: #263238;
}

.stat-label {
  font-size: 12px;
  color: #78909c;
  margin-top: 2px;
  font-weight: 500;
}

.data-table {
  width: 100%;
}

.batch-no-link {
  font-family: monospace;
  font-weight: 500;
}

.count-wrap {
  font-family: monospace;
  font-size: 14px;
  font-weight: 600;
}
.total-count {
  color: #303133;
  font-size: 16px;
}
.count-sep {
  color: #909399;
  margin: 0 2px;
}
.count-plus {
  color: #909399;
  margin: 0 2px;
}
.success-count {
  color: #67c23a;
}
.failed-count {
  color: #f56c6c;
}

.pagination-wrap {
  margin-top: 20px;
  display: flex;
  justify-content: flex-end;
}

.detail-drawer :deep(.el-drawer__header) {
  margin-bottom: 12px;
  padding-bottom: 12px;
  border-bottom: 1px solid #ebeef5;
}

.drawer-content {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.batch-tip {
  margin: 0;
}

.batch-desc {
  margin: 0;
}

.batch-desc .mono {
  font-family: monospace;
  color: #409eff;
  font-weight: 500;
}

.batch-desc .success {
  color: #67c23a;
  font-weight: 600;
}
.batch-desc .danger {
  color: #f56c6c;
  font-weight: 600;
}
.batch-desc .sep {
  color: #c0c4cc;
  margin: 0 2px;
}

.tab-section {
  background: #fafafa;
  border: 1px solid #ebeef5;
  border-radius: 8px;
  padding: 12px 14px;
}

.record-table {
  width: 100%;
}

.row-preview {
  font-size: 13px;
  color: #606266;
}

.row-preview .muted {
  color: #909399;
}

.error-tag {
  word-break: break-all;
}

.row-data-compact {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.small {
  font-size: 12px;
}

.json-prettify {
  margin: 0;
  padding: 10px;
  background: #1e1e1e;
  color: #d4d4d4;
  border-radius: 6px;
  font-size: 12px;
  line-height: 1.6;
  max-width: 400px;
  max-height: 300px;
  overflow: auto;
}

.inner-pagination {
  margin-top: 12px;
  display: flex;
  justify-content: flex-end;
}

.drawer-footer {
  padding-top: 16px;
  border-top: 1px solid #ebeef5;
  display: flex;
  justify-content: flex-end;
}

.muted {
  color: #909399;
}
</style>
