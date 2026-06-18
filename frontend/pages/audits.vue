<template>
  <div>
    <el-alert
      type="warning"
      :closable="false"
      class="top-alert"
      show-icon
      title="批量审计查询入口 - 完整追踪所有导入、状态变更、批量推进的操作记录，异常原因不落前端，统一从后端数据库读取"
    />

    <el-card shadow="never" class="filter-card">
      <el-form :inline="true" :model="form" @submit.prevent>
        <el-form-item label="审计类型">
          <el-select v-model="form.auditType" clearable placeholder="全部类型" style="width: 220px">
            <el-option
              v-for="opt in auditTypeOptions"
              :key="opt.value"
              :label="opt.label"
              :value="opt.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="操作人">
          <el-input v-model="form.operatorId" placeholder="操作人ID/姓名" clearable style="width: 180px" />
        </el-form-item>
        <el-form-item label="时间范围">
          <el-date-picker
            v-model="form.dateRange"
            type="datetimerange"
            start-placeholder="开始时间"
            end-placeholder="结束时间"
            value-format="YYYY-MM-DD"
            range-separator="至"
            style="width: 340px"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :icon="Search" @click="handleSearch">搜索</el-button>
          <el-button :icon="Refresh" @click="handleReset">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-row :gutter="16" class="stat-row">
      <el-col :span="6">
        <div class="stat-card stat-total">
          <div class="label">全部审计记录</div>
          <div class="value">{{ pagination.total || 0 }}</div>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="stat-card stat-import">
          <div class="label">{{ AuditTypeDisplayMap.IMPORT }}</div>
          <div class="value">{{ auditCounts.IMPORT }}</div>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="stat-card stat-change">
          <div class="label">{{ AuditTypeDisplayMap.STATUS_CHANGE }}</div>
          <div class="value">{{ auditCounts.STATUS_CHANGE }}</div>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="stat-card stat-batch">
          <div class="label">{{ AuditTypeDisplayMap.BATCH_ADVANCE }} / {{ AuditTypeDisplayMap.EXCEPTION }}</div>
          <div class="value" style="font-size: 22px">
            {{ auditCounts.BATCH_ADVANCE }} / {{ auditCounts.EXCEPTION }}
          </div>
        </div>
      </el-col>
    </el-row>

    <el-card shadow="never" class="table-card">
      <el-table
        v-loading="loading"
        :data="list"
        stripe
        border
        style="width: 100%"
      >
        <el-table-column label="序号" type="index" width="60" align="center" />
        <el-table-column label="审计类型" width="160" align="center">
          <template #default="{ row }">
            <el-tag :type="auditTagType(row.auditType)" effect="light">
              {{ auditTypeLabel(row.auditType) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="关联ID" width="190" align="center">
          <template #default="{ row }">
            <div v-if="row.relatedId" class="mono-text" style="color: #409eff">
              <el-icon><Link /></el-icon>
              {{ row.relatedId?.slice(0, 8) }}...
            </div>
            <el-tag v-else type="info" size="small">—</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="关联批次ID" width="190" align="center">
          <template #default="{ row }">
            <div v-if="row.relatedBatchId" class="mono-text" style="color: #67c23a">
              <el-icon><Tickets /></el-icon>
              {{ row.relatedBatchId?.slice(0, 8) }}...
            </div>
            <el-tag v-else type="info" size="small">—</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作详情" min-width="320">
          <template #default="{ row }">
            <div class="action-detail">
              <el-icon><Notebook /></el-icon>
              {{ row.actionDetail || '—' }}
            </div>
          </template>
        </el-table-column>
        <el-table-column label="变更数据" width="220" align="center">
          <template #default="{ row }">
            <el-popover
              v-if="row.changedData && Object.keys(row.changedData).length"
              placement="left"
              :width="380"
              trigger="hover"
            >
              <template #reference>
                <el-button type="primary" link size="small">
                  <el-icon><View /></el-icon>查看
                </el-button>
              </template>
              <pre class="json-pre">{{ JSON.stringify(row.changedData, null, 2) }}</pre>
            </el-popover>
            <el-tag v-else type="info" size="small">无</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作人" width="150" align="center">
          <template #default="{ row }">
            <div v-if="row.operatorName">
              <el-tag size="small" :type="roleTagType(row.operatorRole)">{{ row.operatorRoleName || roleLabel(row.operatorRole) }}</el-tag>
              <div style="margin-top:4px;font-size:12px;color:#606266">{{ row.operatorName }}</div>
            </div>
            <el-tag v-else type="info" size="small">系统</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="IP地址" width="140" align="center">
          <template #default="{ row }">
            <span class="mono-text">{{ row.ipAddress || '—' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="操作时间" width="180" align="center">
          <template #default="{ row }">
            <el-tag type="info" effect="plain" size="small">
              {{ formatDate(row.createdAt) }}
            </el-tag>
          </template>
        </el-table-column>
      </el-table>

      <div class="pagination-wrap">
        <el-pagination
          v-model:current-page="pagination.page"
          v-model:page-size="pagination.pageSize"
          :total="pagination.total"
          :page-sizes="[10, 20, 50, 100]"
          layout="total, sizes, prev, pager, next, jumper"
          background
          @size-change="loadList"
          @current-change="loadList"
        />
      </div>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { Search, Refresh, Link, Tickets, Notebook, View } from '@element-plus/icons-vue';
import type { AuditLogItem, AuditType } from '../types';
import { RoleDisplayMap, UserRole, AuditTypeDisplayMap, AuditTypeTagMap, AuditTypes } from '../types';

definePageMeta({ layout: 'default' });

const api = useApi();
const loading = ref(false);
const list = ref<AuditLogItem[]>([]);

const form = reactive({
  auditType: '' as AuditType | '',
  operatorId: '',
  dateRange: [] as string[],
});

const pagination = reactive({
  page: 1,
  pageSize: 20,
  total: 0,
});

const auditCounts = reactive<Record<AuditType, number>>({
  [AuditTypes.IMPORT]: 0,
  [AuditTypes.STATUS_CHANGE]: 0,
  [AuditTypes.BATCH_ADVANCE]: 0,
  [AuditTypes.EXCEPTION]: 0,
});

const auditTypeOptions: { label: string; value: AuditType }[] = [
  { label: `${AuditTypeDisplayMap[AuditTypes.IMPORT]} (${AuditTypes.IMPORT})`, value: AuditTypes.IMPORT },
  { label: `${AuditTypeDisplayMap[AuditTypes.STATUS_CHANGE]} (${AuditTypes.STATUS_CHANGE})`, value: AuditTypes.STATUS_CHANGE },
  { label: `${AuditTypeDisplayMap[AuditTypes.BATCH_ADVANCE]} (${AuditTypes.BATCH_ADVANCE})`, value: AuditTypes.BATCH_ADVANCE },
  { label: `${AuditTypeDisplayMap[AuditTypes.EXCEPTION]} (${AuditTypes.EXCEPTION})`, value: AuditTypes.EXCEPTION },
];

const auditTypeLabel = (t?: string) => {
  if (!t) return '—';
  return (AuditTypeDisplayMap as Record<string, string>)[t] || t;
};

const auditTagType = (t?: string) => {
  if (!t) return 'info';
  return (AuditTypeTagMap as Record<string, string>)[t] || 'info';
};

const roleLabel = (r?: string) => RoleDisplayMap[r as UserRole] || r || '—';
const roleTagType = (r?: string) => {
  if (r === UserRole.FEEDER) return 'warning';
  if (r === UserRole.VET_SUPERVISOR) return 'primary';
  if (r === UserRole.FARM_MANAGER) return 'success';
  return 'info';
};

const formatDate = (d?: string) => {
  if (!d) return '—';
  return d.replace('T', ' ').slice(0, 19);
};

const loadList = async () => {
  loading.value = true;
  try {
    const params: Record<string, any> = {
      page: pagination.page,
      pageSize: pagination.pageSize,
    };
    if (form.auditType) params.auditType = form.auditType;
    if (form.operatorId) params.operatorId = form.operatorId;
    if (form.dateRange?.length === 2) {
      params.startDate = form.dateRange[0];
      params.endDate = form.dateRange[1];
    }
    const res: any = await api.get('/imports/audits', params);
    list.value = res?.list || res?.data?.list || res || [];
    pagination.total = res?.total || res?.data?.total || list.value.length || 0;

    auditCounts[AuditTypes.IMPORT] = list.value.filter(l => l.auditType === AuditTypes.IMPORT).length;
    auditCounts[AuditTypes.STATUS_CHANGE] = list.value.filter(l => l.auditType === AuditTypes.STATUS_CHANGE).length;
    auditCounts[AuditTypes.BATCH_ADVANCE] = list.value.filter(l => l.auditType === AuditTypes.BATCH_ADVANCE).length;
    auditCounts[AuditTypes.EXCEPTION] = list.value.filter(l => l.auditType === AuditTypes.EXCEPTION).length;
  } finally {
    loading.value = false;
  }
};

const handleSearch = () => {
  pagination.page = 1;
  loadList();
};

const handleReset = () => {
  form.auditType = '';
  form.operatorId = '';
  form.dateRange = [];
  pagination.page = 1;
  loadList();
};

onMounted(() => {
  loadList();
});
</script>

<style scoped>
.top-alert { margin-bottom: 16px; }
.filter-card { margin-bottom: 16px; }

.stat-row { margin-bottom: 16px; }
.stat-card {
  border-radius: 10px;
  padding: 20px;
  color: #fff;
  box-shadow: 0 2px 12px rgba(0,0,0,.08);
}
.stat-card .label { font-size: 14px; opacity: .9; }
.stat-card .value { font-size: 30px; font-weight: 700; margin-top: 8px; }
.stat-total { background: linear-gradient(135deg, #409eff, #66b1ff); }
.stat-import { background: linear-gradient(135deg, #67c23a, #85ce61); }
.stat-change { background: linear-gradient(135deg, #5c6bc0, #7986cb); }
.stat-batch { background: linear-gradient(135deg, #e6a23c, #f0c78a); }

.table-card { border-radius: 10px; }
.action-detail { display: flex; align-items: center; gap: 6px; color: #303133; }
.mono-text { font-family: 'SFMono-Regular', Consolas, monospace; font-size: 12px; }
.json-pre {
  background: #1a1a2e; color: #e0e0e0;
  padding: 12px; border-radius: 6px;
  font-size: 12px; font-family: Consolas, monospace;
  max-height: 320px; overflow: auto; margin: 0;
}
.pagination-wrap { display: flex; justify-content: flex-end; margin-top: 16px; }
</style>
