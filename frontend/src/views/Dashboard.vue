<template>
  <div class="dashboard">
    <div class="page-header">
      <div class="flex-between">
        <div>
          <h3 class="page-title">售后处理单队列概览</h3>
          <p class="text-muted">当前处理角色：{{ userStore.roleText }} | 今日：{{ todayStr }}</p>
        </div>
        <div>
          <el-tag type="danger" effect="dark" v-if="stats.overdueCount > 0" style="margin-right: 8px;">
            ⚠ {{ stats.overdueCount }} 单已逾期
          </el-tag>
          <el-tag type="warning" effect="light" v-if="stats.missingMaterialsCount > 0">
            📄 {{ stats.missingMaterialsCount }} 单缺材料
          </el-tag>
        </div>
      </div>
    </div>

    <el-row :gutter="20" class="mb-20">
      <el-col :span="6">
        <div class="stat-card pending" @click="filterToList('pending_receipt')">
          <div class="stat-icon"><el-icon><Clock /></el-icon></div>
          <div class="stat-info">
            <p class="stat-label">待签收</p>
            <p class="stat-value">{{ stats.pendingCount }}</p>
            <p class="stat-desc text-muted">点击查看列表</p>
          </div>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="stat-card processing" @click="filterToList('processing')">
          <div class="stat-icon"><el-icon><Loading /></el-icon></div>
          <div class="stat-info">
            <p class="stat-label">处理中</p>
            <p class="stat-value">{{ stats.processingCount }}</p>
            <p class="stat-desc text-muted">进行中 + 待复核</p>
          </div>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="stat-card exception" @click="filterToList('exception_return')">
          <div class="stat-icon"><el-icon><Warning /></el-icon></div>
          <div class="stat-info">
            <p class="stat-label">异常回传</p>
            <p class="stat-value">{{ stats.exceptionCount }}</p>
            <p class="stat-desc text-muted">等待补正处理</p>
          </div>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="stat-card overdue" @click="filterToWarning('overdue')">
          <div class="stat-icon"><el-icon><AlarmClock /></el-icon></div>
          <div class="stat-info">
            <p class="stat-label">已逾期</p>
            <p class="stat-value red">{{ stats.overdueCount }}</p>
            <p class="stat-desc text-muted">超过截止时间</p>
          </div>
        </div>
      </el-col>
    </el-row>

    <el-row :gutter="20">
      <el-col :span="16">
        <div class="card-wrapper">
          <div class="flex-between mb-20">
            <h4 style="font-size: 16px;">我的待办队列</h4>
            <div>
              <el-button type="primary" size="small" @click="$router.push('/month-end')">
                进入月底集中处理
              </el-button>
              <el-button size="small" @click="$router.push('/orders')">查看全部</el-button>
            </div>
          </div>
          <el-table :data="orderList" style="width: 100%" @row-click="goToDetail" stripe>
            <el-table-column label="预警" width="80">
              <template #default="{ row }">
                <span :class="['status-tag', `warning-${row.warning_level}`]">
                  {{ warningText(row.warning_level) }}
                </span>
              </template>
            </el-table-column>
            <el-table-column prop="order_no" label="处理单号" width="140" />
            <el-table-column prop="product_name" label="商品名称" show-overflow-tooltip />
            <el-table-column prop="customer_name" label="客户" width="100" />
            <el-table-column label="金额" width="100" align="right">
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
            <el-table-column label="当前环节" width="150">
              <template #default="{ row }">
                {{ row.current_handler_name }}
              </template>
            </el-table-column>
            <el-table-column prop="responsible_person" label="责任人" width="90" />
          </el-table>
        </div>

        <div class="card-wrapper mt-20">
          <h4 style="font-size: 16px; margin-bottom: 16px;">异常样例说明</h4>
          <el-row :gutter="20">
            <el-col :span="6">
              <div class="example-card missing" @click="filterMissingMaterials">
                <h5>缺材料</h5>
                <p class="text-muted">缺少客服回访证据、仓库核实照片等必要材料，需退回补正</p>
                <p class="example-detail text-muted">当前 {{ missingMaterialsDemoCount }} 单存在此问题</p>
              </div>
            </el-col>
            <el-col :span="6">
              <div class="example-card overdue" @click="filterToWarning('overdue')">
                <h5>逾期</h5>
                <p class="text-muted">超过截止时间未处理，标记为逾期，需优先处理</p>
                <p class="example-detail text-muted">当前 {{ stats.overdueCount }} 单已逾期</p>
              </div>
            </el-col>
            <el-col :span="6">
              <div class="example-card returned" @click="filterToList('exception_return')">
                <h5>退回</h5>
                <p class="text-muted">审核不通过，异常回传至前一环节补充材料</p>
                <p class="example-detail text-muted">当前 {{ stats.exceptionCount }} 单已退回</p>
              </div>
            </el-col>
            <el-col :span="6">
              <div class="example-card conflict">
                <h5>并发冲突</h5>
                <p class="text-muted">多人同时操作同一单据，版本号冲突，需刷新重试</p>
                <p class="example-detail text-muted">示例：ORDER-20241215-007（version: 3）</p>
              </div>
            </el-col>
          </el-row>
        </div>
      </el-col>

      <el-col :span="8">
        <div class="card-wrapper mb-20">
          <div class="flex-between" style="margin-bottom: 16px;">
            <h4 style="font-size: 16px;">证据摘要</h4>
            <el-button type="primary" link size="small" @click="$router.push('/month-end')">
              详情 →
            </el-button>
          </div>
          <div class="evidence-summary">
            <div class="evidence-item" @click="goToEvidenceDetail('refund')">
              <div class="evidence-header">
                <div class="evidence-icon refund"><el-icon><Money /></el-icon></div>
                <span>售后退款凭证</span>
                <el-icon class="arrow"><ArrowRight /></el-icon>
              </div>
              <div class="evidence-progress">
                <div class="progress-bar">
                  <div
                    class="progress-inner refund-bar"
                    :style="{ width: refundPercent + '%' }"
                  ></div>
                </div>
                <span class="progress-text">
                  {{ stats.refundEvidence?.provided || 0 }} / {{ stats.refundEvidence?.total || 0 }}
                </span>
              </div>
              <p class="text-muted evidence-desc">
                {{ stats.refundEvidence?.provided || 0 }} 笔已提供退款截图，
                {{ (stats.refundEvidence?.total || 0) - (stats.refundEvidence?.provided || 0) }} 笔待补充
              </p>
            </div>

            <div class="evidence-item" @click="goToEvidenceDetail('warehouse')">
              <div class="evidence-header">
                <div class="evidence-icon warehouse"><el-icon><House /></el-icon></div>
                <span>仓库核实照片</span>
                <el-icon class="arrow"><ArrowRight /></el-icon>
              </div>
              <div class="evidence-progress">
                <div class="progress-bar">
                  <div
                    class="progress-inner warehouse-bar"
                    :style="{ width: warehousePercent + '%' }"
                  ></div>
                </div>
                <span class="progress-text">
                  {{ stats.warehouseEvidence?.provided || 0 }} / {{ stats.warehouseEvidence?.total || 0 }}
                </span>
              </div>
              <p class="text-muted evidence-desc">
                {{ stats.warehouseEvidence?.provided || 0 }} 笔已完成仓库核实，
                {{ (stats.warehouseEvidence?.total || 0) - (stats.warehouseEvidence?.provided || 0) }} 笔待核实
              </p>
            </div>

            <div class="evidence-item" @click="goToEvidenceDetail('customer')">
              <div class="evidence-header">
                <div class="evidence-icon customer"><el-icon><Service /></el-icon></div>
                <span>客服回访记录</span>
                <el-icon class="arrow"><ArrowRight /></el-icon>
              </div>
              <div class="evidence-progress">
                <div class="progress-bar">
                  <div
                    class="progress-inner customer-bar"
                    :style="{ width: customerPercent + '%' }"
                  ></div>
                </div>
                <span class="progress-text">
                  {{ stats.customerEvidence?.provided || 0 }} / {{ stats.customerEvidence?.total || 0 }}
                </span>
              </div>
              <p class="text-muted evidence-desc">
                {{ stats.customerEvidence?.provided || 0 }} 笔已完成回访，
                {{ (stats.customerEvidence?.total || 0) - (stats.customerEvidence?.provided || 0) }} 笔待回访
              </p>
            </div>
          </div>
        </div>

        <div class="card-wrapper">
          <div class="flex-between" style="margin-bottom: 16px;">
            <h4 style="font-size: 16px;">快捷操作</h4>
          </div>
          <div class="quick-actions">
            <el-button type="primary" style="width: 100%; margin-bottom: 10px;" @click="$router.push('/month-end')">
              进入月底集中处理
            </el-button>
            <el-button type="warning" plain style="width: 100%; margin-bottom: 10px;" @click="filterToList('exception_return')">
              查看异常回传单
            </el-button>
            <el-button type="danger" plain style="width: 100%; margin-bottom: 10px;" @click="filterToWarning('overdue')">
              查看逾期单据
            </el-button>
            <el-button type="success" plain style="width: 100%;" @click="filterMissingMaterials">
              查看缺材料单据
            </el-button>
          </div>
        </div>
      </el-col>
    </el-row>
  </div>
</template>

<script setup>
import { ref, onMounted, computed } from 'vue';
import { useRouter } from 'vue-router';
import { useUserStore } from '../stores/user';
import request from '../utils/request';
import { EVIDENCE_TYPES, EVIDENCE_TYPE_META } from '../constants';
import {
  Clock, Loading, Warning, AlarmClock, Money, House, Service, ArrowRight
} from '@element-plus/icons-vue';

const router = useRouter();
const userStore = useUserStore();
const orderList = ref([]);
const statsData = ref({});

const todayStr = computed(() => {
  const now = new Date();
  return `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日`;
});

const stats = computed(() => {
  const statusStats = statsData.value.statusStats || [];
  const warningStats = statsData.value.warningStats || [];
  const getCount = (status) => {
    const item = statusStats.find(s => s.status === status);
    return item ? item.count : 0;
  };
  const getWarningCount = (level) => {
    const item = warningStats.find(w => w.warning_level === level);
    return item ? item.count : 0;
  };
  return {
    pendingCount: getCount('pending_receipt'),
    processingCount: getCount('processing') + getCount('pending_review'),
    exceptionCount: getCount('exception_return'),
    overdueCount: getWarningCount('overdue'),
    missingMaterialsCount: statsData.value.missingMaterialsCount || 0,
    refundEvidence: statsData.value.refundEvidence || { provided: 0, total: 0 },
    warehouseEvidence: statsData.value.warehouseEvidence || { provided: 0, total: 0 },
    customerEvidence: statsData.value.customerEvidence || { provided: 0, total: 0 }
  };
});

const missingMaterialsDemoCount = computed(() => stats.value.missingMaterialsCount);

const refundPercent = computed(() => {
  const { provided, total } = stats.value.refundEvidence;
  if (!total) return 0;
  return Math.round((provided / total) * 100);
});

const warehousePercent = computed(() => {
  const { provided, total } = stats.value.warehouseEvidence;
  if (!total) return 0;
  return Math.round((provided / total) * 100);
});

const customerPercent = computed(() => {
  const { provided, total } = stats.value.customerEvidence;
  if (!total) return 0;
  return Math.round((provided / total) * 100);
});

const warningText = (level) => {
  const map = { overdue: '逾期', urgent: '紧急', normal: '正常' };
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

const filterToList = (status) => {
  router.push({ path: '/orders', query: { status } });
};

const filterToWarning = (level) => {
  router.push({ path: '/month-end', query: { warningLevel: level } });
};

const filterMissingMaterials = () => {
  router.push({ path: '/month-end', query: { missing: 1 } });
};

const goToEvidenceDetail = (type) => {
  const evidenceTypeMap = {
    refund: 'refund_evidence',
    warehouse: 'warehouse_verify',
    customer: 'customer_visit'
  };
  router.push({
    path: '/month-end',
    query: { evidenceType: evidenceTypeMap[type] }
  });
};

onMounted(() => {
  loadStats();
  loadOrders();
});
</script>

<style scoped>
.dashboard { padding: 0; }

.stat-card {
  background: #fff;
  border-radius: 8px;
  padding: 20px;
  display: flex;
  align-items: center;
  gap: 16px;
  box-shadow: 0 2px 8px rgba(0,0,0,0.06);
  cursor: pointer;
  transition: transform 0.2s, box-shadow 0.2s;
}
.stat-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 16px rgba(0,0,0,0.1);
}

.stat-icon {
  width: 50px; height: 50px; border-radius: 8px;
  display: flex; align-items: center; justify-content: center;
  font-size: 24px; color: #fff;
}
.stat-card.pending .stat-icon { background: #409eff; }
.stat-card.processing .stat-icon { background: #e6a23c; }
.stat-card.exception .stat-icon { background: #f56c6c; }
.stat-card.overdue .stat-icon { background: #909399; }

.stat-label { color: #909399; font-size: 14px; margin-bottom: 4px; }
.stat-value { font-size: 28px; font-weight: 600; color: #303133; }
.stat-value.red { color: #f56c6c; }
.stat-desc { font-size: 12px; margin-top: 4px; }

.evidence-summary {
  display: flex; flex-direction: column; gap: 14px;
}

.evidence-item {
  padding: 14px;
  background: #fafbfc;
  border-radius: 8px;
  cursor: pointer;
  transition: background 0.2s;
  border: 1px solid #ebeef5;
}
.evidence-item:hover {
  background: #f0f5ff;
  border-color: #409eff;
}

.evidence-header {
  display: flex; align-items: center; gap: 8px;
  margin-bottom: 10px;
}

.evidence-icon {
  width: 32px; height: 32px; border-radius: 6px;
  display: flex; align-items: center; justify-content: center;
  color: #fff; font-size: 16px;
}
.evidence-icon.refund { background: #67c23a; }
.evidence-icon.warehouse { background: #409eff; }
.evidence-icon.customer { background: #e6a23c; }

.evidence-header > span {
  font-weight: 500; color: #303133; flex: 1;
}

.evidence-header .arrow {
  color: #909399; font-size: 14px;
}

.evidence-progress {
  display: flex; align-items: center; gap: 10px; margin-bottom: 6px;
}

.progress-bar {
  flex: 1; height: 8px; background: #ebeef5; border-radius: 4px; overflow: hidden;
}

.progress-inner {
  height: 100%; border-radius: 4px; transition: width 0.3s;
}
.refund-bar { background: linear-gradient(90deg, #67c23a, #95d475); }
.warehouse-bar { background: linear-gradient(90deg, #409eff, #79bbff); }
.customer-bar { background: linear-gradient(90deg, #e6a23c, #ebb563); }

.progress-text {
  font-size: 13px; font-weight: 600; color: #606266; min-width: 50px; text-align: right;
}

.evidence-desc { font-size: 12px; margin: 0; }

.quick-actions {
  display: flex; flex-direction: column;
}

.example-card {
  padding: 16px;
  border-radius: 6px;
  border-left: 4px solid;
  cursor: pointer;
  transition: transform 0.2s;
}
.example-card:hover {
  transform: translateX(4px);
}

.example-card h5 {
  margin-bottom: 8px; color: #303133; font-size: 14px;
}

.example-card.missing { background: #fef0f0; border-color: #f56c6c; }
.example-card.overdue { background: #fdf6ec; border-color: #e6a23c; }
.example-card.returned { background: #ecf5ff; border-color: #409eff; }
.example-card.conflict { background: #f4f4f5; border-color: #909399; cursor: default; }

.example-detail {
  margin-top: 8px; font-size: 12px; font-weight: 500;
}

.el-table { cursor: pointer; }
</style>
