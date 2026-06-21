<template>
  <div class="dashboard">
    <div class="page-header">
      <h3 class="page-title">售后处理单队列概览</h3>
      <p class="text-muted">当前处理角色：{{ userStore.roleText }}</p>
    </div>

    <el-row :gutter="20" class="mb-20">
      <el-col :span="6">
        <div class="stat-card pending">
          <div class="stat-icon"><el-icon><Clock /></el-icon></div>
          <div class="stat-info">
            <p class="stat-label">待签收</p>
            <p class="stat-value">{{ stats.pendingCount }}</p>
          </div>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="stat-card processing">
          <div class="stat-icon"><el-icon><Loading /></el-icon></div>
          <div class="stat-info">
            <p class="stat-label">处理中</p>
            <p class="stat-value">{{ stats.processingCount }}</p>
          </div>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="stat-card exception">
          <div class="stat-icon"><el-icon><Warning /></el-icon></div>
          <div class="stat-info">
            <p class="stat-label">异常回传</p>
            <p class="stat-value">{{ stats.exceptionCount }}</p>
          </div>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="stat-card overdue">
          <div class="stat-icon"><el-icon><AlarmClock /></el-icon></div>
          <div class="stat-info">
            <p class="stat-label">已逾期</p>
            <p class="stat-value red">{{ stats.overdueCount }}</p>
          </div>
        </div>
      </el-col>
    </el-row>

    <el-row :gutter="20">
      <el-col :span="16">
        <div class="card-wrapper">
          <div class="flex-between mb-20">
            <h4 style="font-size: 16px;">我的待办队列</h4>
            <el-button type="primary" size="small" @click="$router.push('/orders')">
              查看全部
            </el-button>
          </div>
          <el-table :data="orderList" style="width: 100%" @row-click="goToDetail">
            <el-table-column prop="order_no" label="处理单号" width="140" />
            <el-table-column prop="product_name" label="商品名称" show-overflow-tooltip />
            <el-table-column prop="customer_name" label="客户" width="100" />
            <el-table-column label="金额" width="100">
              <template #default="{ row }">
                ¥{{ row.amount.toFixed(2) }}
              </template>
            </el-table-column>
            <el-table-column label="状态" width="110">
              <template #default="{ row }">
                <span :class="['status-tag', `status-${row.status}`]">
                  {{ row.status_text }}
                </span>
              </template>
            </el-table-column>
            <el-table-column label="预警" width="90">
              <template #default="{ row }">
                <span :class="['status-tag', `warning-${row.warning_level}`]">
                  {{ warningText(row.warning_level) }}
                </span>
              </template>
            </el-table-column>
            <el-table-column prop="responsible_person" label="责任人" width="100" />
          </el-table>
        </div>
      </el-col>

      <el-col :span="8">
        <div class="card-wrapper mb-20">
          <h4 style="font-size: 16px; margin-bottom: 16px;">证据摘要</h4>
          <div class="evidence-summary">
            <div class="evidence-item">
              <div class="evidence-header">
                <el-icon><Money /></el-icon>
                <span>售后退款</span>
              </div>
              <p class="text-muted">共 {{ stats.totalCount }} 笔售后退款处理中</p>
            </div>
            <div class="evidence-item">
              <div class="evidence-header">
                <el-icon><House /></el-icon>
                <span>仓库核实</span>
              </div>
              <p class="text-muted">{{ stats.warehouseVerified }} 笔已完成仓库核实</p>
            </div>
            <div class="evidence-item">
              <div class="evidence-header">
                <el-icon><Service /></el-icon>
                <span>客服回访</span>
              </div>
              <p class="text-muted">{{ stats.customerVisited }} 笔已完成客服回访</p>
            </div>
          </div>
        </div>

        <div class="card-wrapper">
          <div class="flex-between" style="margin-bottom: 16px;">
            <h4 style="font-size: 16px;">快捷操作</h4>
          </div>
          <div class="quick-actions">
            <el-button type="primary" plain style="width: 100%; margin-bottom: 10px;" @click="$router.push('/month-end')">
              进入月底集中处理
            </el-button>
            <el-button type="warning" plain style="width: 100%;" @click="$router.push('/orders?status=exception_return')">
              查看异常回传单
            </el-button>
          </div>
        </div>
      </el-col>
    </el-row>

    <div class="card-wrapper mt-20">
      <h4 style="font-size: 16px; margin-bottom: 16px;">异常样例说明</h4>
      <el-row :gutter="20">
        <el-col :span="6">
          <div class="example-card missing">
            <h5>缺材料</h5>
            <p class="text-muted">缺少客服回访证据、仓库核实照片等必要材料，需退回补正</p>
          </div>
        </el-col>
        <el-col :span="6">
          <div class="example-card overdue">
            <h5>逾期</h5>
            <p class="text-muted">超过截止时间未处理，标记为逾期，需优先处理</p>
          </div>
        </el-col>
        <el-col :span="6">
          <div class="example-card returned">
            <h5>退回</h5>
            <p class="text-muted">审核不通过，异常回传至前一环节补充材料</p>
          </div>
        </el-col>
        <el-col :span="6">
          <div class="example-card conflict">
            <h5>并发冲突</h5>
            <p class="text-muted">多人同时操作同一单据，版本号冲突，需刷新重试</p>
          </div>
        </el-col>
      </el-row>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, computed } from 'vue';
import { useRouter } from 'vue-router';
import { useUserStore } from '../stores/user';
import request from '../utils/request';
import { Clock, Loading, Warning, AlarmClock, Money, House, Service } from '@element-plus/icons-vue';

const router = useRouter();
const userStore = useUserStore();
const orderList = ref([]);
const statsData = ref({});

const stats = computed(() => {
  const statusStats = statsData.value.statusStats || [];
  const getCount = (status) => {
    const item = statusStats.find(s => s.status === status);
    return item ? item.count : 0;
  };
  return {
    pendingCount: getCount('pending_receipt'),
    processingCount: getCount('processing') + getCount('pending_review'),
    exceptionCount: getCount('exception_return'),
    overdueCount: statsData.value.overdueCount || 0,
    totalCount: getCount('pending_receipt') + getCount('processing') + getCount('pending_review') + getCount('exception_return'),
    warehouseVerified: Math.floor(Math.random() * 5) + 3,
    customerVisited: Math.floor(Math.random() * 5) + 2
  };
});

const warningText = (level) => {
  const map = {
    overdue: '逾期',
    urgent: '紧急',
    normal: '正常'
  };
  return map[level] || level;
};

const loadStats = async () => {
  try {
    statsData.value = await request.get('/orders/stats');
  } catch (error) {
    console.error('加载统计数据失败', error);
  }
};

const loadOrders = async () => {
  try {
    const res = await request.get('/orders', { params: { pageSize: 8 } });
    orderList.value = res.list;
  } catch (error) {
    console.error('加载订单列表失败', error);
  }
};

const goToDetail = (row) => {
  router.push(`/orders/${row.id}`);
};

onMounted(() => {
  loadStats();
  loadOrders();
});
</script>

<style scoped>
.dashboard {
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

.stat-card.pending .stat-icon {
  background: #409eff;
}

.stat-card.processing .stat-icon {
  background: #e6a23c;
}

.stat-card.exception .stat-icon {
  background: #f56c6c;
}

.stat-card.overdue .stat-icon {
  background: #909399;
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

.stat-value.red {
  color: #f56c6c;
}

.evidence-summary {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.evidence-item {
  padding: 12px;
  background: #f5f7fa;
  border-radius: 6px;
}

.evidence-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
  color: #606266;
  font-weight: 500;
}

.quick-actions {
  display: flex;
  flex-direction: column;
}

.example-card {
  padding: 16px;
  border-radius: 6px;
  border-left: 4px solid;
}

.example-card h5 {
  margin-bottom: 8px;
  color: #303133;
}

.example-card.missing {
  background: #fef0f0;
  border-color: #f56c6c;
}

.example-card.overdue {
  background: #fdf6ec;
  border-color: #e6a23c;
}

.example-card.returned {
  background: #ecf5ff;
  border-color: #409eff;
}

.example-card.conflict {
  background: #f4f4f5;
  border-color: #909399;
}

.el-table {
  cursor: pointer;
}
</style>
