<template>
  <div class="month-end">
    <div class="page-header">
      <h3 class="page-title">月底集中处理队列</h3>
      <p class="text-muted">直播电商团队月底集中处理售后处理单</p>
    </div>

    <el-row :gutter="20" class="mb-20">
      <el-col :span="6">
        <div class="stat-card total">
          <div class="stat-icon"><el-icon><List /></el-icon></div>
          <div class="stat-info">
            <p class="stat-label">待处理总数</p>
            <p class="stat-value">{{ total }}</p>
          </div>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="stat-card urgent">
        <div class="stat-icon"><el-icon><Warning /></el-icon></div>
        <div class="stat-info">
          <p class="stat-label">逾期/紧急</p>
          <p class="stat-value">{{ urgentCount }}</p>
        </div>
      </div>
      </el-col>
      <el-col :span="6">
        <div class="stat-card exception">
          <div class="stat-icon"><el-icon><RefreshRight /></el-icon></div>
          <div class="stat-info">
            <p class="stat-label">异常回传</p>
            <p class="stat-value">{{ exceptionCount }}</p>
          </div>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="stat-card materials">
          <div class="stat-icon"><el-icon><Document /></el-icon></div>
          <div class="stat-info">
            <p class="stat-label">缺材料</p>
            <p class="stat-value">{{ missingMaterialsCount }}</p>
          </div>
        </div>
      </el-col>
    </el-row>

    <div class="card-wrapper mb-20">
      <div class="flex-between" style="margin-bottom: 16px;">
        <h4 style="font-size: 16px;">状态分布</h4>
      </div>
      <el-row :gutter="12">
        <el-col :span="4">
          <div class="status-dist pending">
            <p class="dist-label">待签收</p>
            <p class="dist-value">{{ getStatusCount('pending_receipt') }}</p>
          </div>
        </el-col>
        <el-col :span="4">
          <div class="status-dist processing">
            <p class="dist-label">处理中</p>
            <p class="dist-value">{{ getStatusCount('processing') }}</p>
          </div>
        </el-col>
        <el-col :span="4">
          <div class="status-dist review">
            <p class="dist-label">待复核</p>
            <p class="dist-value">{{ getStatusCount('pending_review') }}</p>
          </div>
        </el-col>
        <el-col :span="4">
          <div class="status-dist exception">
            <p class="dist-label">异常回传</p>
            <p class="dist-value">{{ getStatusCount('exception_return') }}</p>
          </div>
        </el-col>
        <el-col :span="4">
          <div class="status-dist completed">
            <p class="dist-label">已完成</p>
            <p class="dist-value">{{ getStatusCount('completed') }}</p>
          </div>
        </el-col>
        <el-col :span="4">
          <div class="status-dist archived">
            <p class="dist-label">已归档</p>
            <p class="dist-value">{{ getStatusCount('archived') }}</p>
          </div>
        </el-col>
      </el-row>
    </div>

    <div class="card-wrapper">
      <div class="flex-between mb-20">
        <h4 style="font-size: 16px;">集中处理队列</h4>
        <div>
          <el-button type="primary" size="small" @click="loadData">
            <el-icon><Refresh /></el-icon>
            刷新
          </el-button>
          <el-button type="success" size="small" @click="handleBatchReceipt" :disabled="selectedIds.length === 0">
            批量推进
          </el-button>
        </div>
      </div>

      <el-table
        :data="orderList"
        style="width: 100%"
        @selection-change="handleSelectionChange"
        v-loading="loading"
        :row-class-name="tableRowClassName"
      >
        <el-table-column type="selection" width="55" />
        <el-table-column label="预警" width="80" fixed>
          <template #default="{ row }">
            <span :class="['status-tag', `warning-${row.warning_level}`]">
              {{ warningText(row.warning_level) }}
            </span>
          </template>
        </el-table-column>
        <el-table-column prop="order_no" label="处理单号" width="140" />
        <el-table-column prop="product_name" label="商品" show-overflow-tooltip min-width="150" />
        <el-table-column label="金额" width="100">
          <template #default="{ row }">
            ¥{{ row.amount.toFixed(2) }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <span :class="['status-tag', `status-${row.status}`]">
              {{ row.status_text }}
            </span>
          </template>
        </el-table-column>
        <el-table-column prop="responsible_person" label="责任人" width="100" />
        <el-table-column label="截止时间" width="160">
          <template #default="{ row }">
            <span :class="{ 'text-red': isOverdue(row) }">
              {{ formatDate(row.deadline) }}
            </span>
            <span v-if="isOverdue(row)" style="margin-left: 4px; color: #f56c6c; font-size: 12px;">
              (逾期{{ getOverdueDays(row) }}天)
            </span>
          </template>
        </el-table-column>
        <el-table-column label="材料情况" width="120">
          <template #default="{ row }">
            <el-tag :type="row.has_missing_materials ? 'danger' : 'success'" size="small">
              {{ row.has_missing_materials ? '材料不全' : '材料齐全' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="150" fixed="right">
          <template #default="{ row }">
            <el-button type="primary" link size="small" @click="goToDetail(row)">
              详情办理
            </el-button>
            <el-button v-if="row.status === 'pending_receipt'" type="success" link size="small" @click.stop="handleReceipt(row)">
              推进
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="pagination">
        <el-pagination
          v-model:current-page="pagination.page"
          v-model:page-size="pagination.pageSize"
          :total="pagination.total"
          :page-sizes="[10, 20, 50]"
          layout="total, sizes, prev, pager, next, jumper"
          @size-change="handleSizeChange"
          @current-change="handleCurrentChange"
        />
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import {
  List, Warning, RefreshRight, Document, Refresh
} from '@element-plus/icons-vue';
import request from '../utils/request';

const router = useRouter();

const loading = ref(false);
const orderList = ref([]);
const selectedIds = ref([]);
const statusStats = ref([]);
const warningStats = ref([]);

const pagination = reactive({
  page: 1,
  pageSize: 10,
  total: 0
});

const total = computed(() => pagination.total);

const urgentCount = computed(() => {
  const overdue = warningStats.value.find(w => w.warning_level === 'overdue');
  const urgent = warningStats.value.find(w => w.warning_level === 'urgent');
  return (overdue?.count || 0) + (urgent?.count || 0);
});

const exceptionCount = computed(() => {
  return getStatusCount('exception_return');
});

const missingMaterialsCount = computed(() => {
  return orderList.value.filter(o => o.has_missing_materials).length;
});

const getStatusCount = (status) => {
  const item = statusStats.value.find(s => s.status === status);
  return item?.count || 0;
};

const warningText = (level) => {
  const map = {
    overdue: '逾期',
    urgent: '紧急',
    normal: '正常'
  };
  return map[level] || level;
};

const formatDate = (dateStr) => {
  if (!dateStr) return '-';
  const date = new Date(dateStr);
  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
};

const isOverdue = (row) => {
  if (!row.deadline || row.status === 'completed' || row.status === 'archived') return false;
  return new Date(row.deadline) < new Date();
};

const getOverdueDays = (row) => {
  if (!row.deadline) return 0;
  const now = new Date();
  const deadline = new Date(row.deadline);
  const diff = now - deadline;
  return Math.floor(diff / (1000 * 60 * 60 * 24));
};

const tableRowClassName = ({ row }) => {
  if (row.warning_level === 'overdue') return 'row-overdue';
  if (row.warning_level === 'urgent') return 'row-urgent';
  return '';
};

const loadData = async () => {
  loading.value = true;
  try {
    const res = await request.get('/orders/month-end-queue', {
      params: {
        page: pagination.page,
        pageSize: pagination.pageSize
      }
    });
    orderList.value = res.list;
    statusStats.value = res.stats || [];
    warningStats.value = res.warningStats || [];
    pagination.total = res.total;
  } catch (error) {
    console.error('加载月底队列失败', error);
  } finally {
    loading.value = false;
  }
};

const handleSelectionChange = (selection) => {
  selectedIds.value = selection.map(item => item.id);
};

const handleSizeChange = (size) => {
  pagination.pageSize = size;
  pagination.page = 1;
  loadData();
};

const handleCurrentChange = (page) => {
  pagination.page = page;
  loadData();
};

const goToDetail = (row) => {
  router.push(`/orders/${row.id}`);
};

const handleReceipt = async (row) => {
  try {
    if (row.has_missing_materials) {
      await ElMessageBox.confirm(
        `单据 ${row.order_no} 存在缺失材料，确认要推进吗？`,
        '材料不全提醒',
        { type: 'warning', confirmButtonText: '仍要推进', cancelButtonText: '取消' }
      );
    } else {
      await ElMessageBox.confirm(`确认推进单据 ${row.order_no}？`, '确认推进', {
        type: 'warning'
      });
    }
    
    const res = await request.post(`/orders/${row.id}/receipt`, {
      version: row.version,
      remark: '月底集中处理批量推进'
    });
    
    if (res.warning) {
      ElMessage.warning(res.warning);
    } else {
      ElMessage.success('推进成功');
    }
    loadData();
  } catch (error) {
    if (error.response?.data?.type === 'version_conflict') {
      ElMessage.error('并发冲突：该单据已被他人修改，请刷新后重试');
      loadData();
    }
  }
};

const handleBatchReceipt = async () => {
  const pendingOrders = orderList.value.filter(
    o => selectedIds.value.includes(o.id) && o.status === 'pending_receipt'
  );
  
  if (pendingOrders.length === 0) {
    ElMessage.warning('请选择待签收状态的单据进行批量推进');
    return;
  }

  const hasMissing = pendingOrders.some(o => o.has_missing_materials);
  
  try {
    if (hasMissing) {
      await ElMessageBox.confirm(
        `选中的 ${pendingOrders.length} 条单据中存在缺失材料的情况，确认要批量推进吗？`,
        '批量推进确认',
        { type: 'warning', confirmButtonText: '仍要推进', cancelButtonText: '取消' }
      );
    } else {
      await ElMessageBox.confirm(
        `确认批量推进 ${pendingOrders.length} 条单据？`,
        '批量推进',
        { type: 'warning' }
      );
    }
    
    const res = await request.post('/orders/batch-action', {
      ids: pendingOrders.map(o => o.id),
      action: 'receipt',
      remark: '月底集中处理批量推进'
    });
    
    ElMessage.success(`成功推进 ${res.successCount} 条，失败 ${res.failedCount} 条`);
    loadData();
  } catch (error) {
    console.error('批量推进失败', error);
  }
};

onMounted(() => {
  loadData();
});
</script>

<style scoped>
.month-end {
  padding: 0;
}

.stat-card {
  background: #fff;
  border-radius: 8px;
  padding: 20px;
  display: flex;
  align-items: center;
  gap: 16px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
}

.stat-icon {
  width: 50px;
  height: 50px;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 24px;
  color: #fff;
}

.stat-card.total .stat-icon {
  background: #409eff;
}

.stat-card.urgent .stat-icon {
  background: #f56c6c;
}

.stat-card.exception .stat-icon {
  background: #e6a23c;
}

.stat-card.materials .stat-icon {
  background: #67c23a;
}

.stat-label {
  color: #909399;
  font-size: 14px;
  margin-bottom: 4px;
}

.stat-value {
  font-size: 28px;
  font-weight: 600;
  color: #303133;
}

.status-dist {
  text-align: center;
  padding: 16px;
  border-radius: 6px;
}

.status-dist.pending {
  background: #ecf5ff;
}

.status-dist.processing {
  background: #fdf6ec;
}

.status-dist.review {
  background: #f0f9eb;
}

.status-dist.exception {
  background: #fef0f0;
}

.status-dist.completed {
  background: #f0f9eb;
}

.status-dist.archived {
  background: #f4f4f5;
}

.dist-label {
  color: #606266;
  font-size: 13px;
  margin-bottom: 8px;
}

.dist-value {
  font-size: 24px;
  font-weight: 600;
  color: #303133;
}

.pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 20px;
}

.text-red {
  color: #f56c6c;
}

:deep(.el-table .row-overdue {
  background-color: #fef0f0 !important;
}

:deep(.el-table .row-urgent {
  background-color: #fdf6ec !important;
}

:deep(.el-table__row:hover > td {
  background-color: inherit !important;
}
</style>
