<template>
  <div class="month-end">
    <div class="page-header">
      <div class="flex-between">
        <div>
          <h3 class="page-title">月底集中处理队列</h3>
          <p class="text-muted">
            当前身份：<strong>{{ userStore.roleText }}</strong>
            <span class="divider">|</span>
            负责环节：<strong>{{ userHandlerName }}</strong>
          </p>
        </div>
        <div>
          <el-tag type="warning" effect="light" style="margin-right: 8px;" v-if="canReceipt">
            可签收推进：{{ canReceiptCount }} 单
          </el-tag>
          <el-tag type="danger" effect="light" v-if="canReturn">
            可异常回传：{{ canReturnCount }} 单
          </el-tag>
        </div>
      </div>
    </div>

    <el-row :gutter="20" class="mb-20">
      <el-col :span="6">
        <div class="stat-card total" @click="goToList">
          <div class="stat-icon"><el-icon><List /></el-icon></div>
          <div class="stat-info">
            <p class="stat-label">待处理总数</p>
            <p class="stat-value">{{ total }}</p>
          </div>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="stat-card urgent" @click="filterByWarning('overdue')">
          <div class="stat-icon"><el-icon><Warning /></el-icon></div>
          <div class="stat-info">
            <p class="stat-label">逾期/紧急</p>
            <p class="stat-value">{{ urgentCount }}</p>
          </div>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="stat-card exception" @click="filterByStatus('exception_return')">
          <div class="stat-icon"><el-icon><RefreshRight /></el-icon></div>
          <div class="stat-info">
            <p class="stat-label">异常回传</p>
            <p class="stat-value">{{ exceptionCount }}</p>
          </div>
        </div>
      </el-col>
      <el-col :span="6">
        <div class="stat-card materials" @click="filterMissingMaterials">
          <div class="stat-icon"><el-icon><Document /></el-icon></div>
          <div class="stat-info">
            <p class="stat-label">缺材料</p>
            <p class="stat-value">{{ missingMaterialsCountAll }}</p>
          </div>
        </div>
      </el-col>
    </el-row>

    <div class="card-wrapper mb-20">
      <div class="flex-between" style="margin-bottom: 16px;">
        <h4 style="font-size: 16px;">状态分布</h4>
        <div style="display: flex; gap: 8px; align-items: center;">
          <el-tag
            v-if="evidenceTypeFilter"
            type="warning"
            closable
            @close="evidenceTypeFilter = ''"
          >
            证据缺口筛选：{{ evidenceTypeName }}
          </el-tag>
          <el-button type="primary" link size="small" @click="resetFilter">清除筛选</el-button>
        </div>
      </div>
      <el-row :gutter="12">
        <el-col :span="4">
          <div
            class="status-dist pending"
            :class="{ active: searchForm.status === 'pending_receipt' }"
            @click="filterByStatus('pending_receipt')"
          >
            <p class="dist-label">待签收</p>
            <p class="dist-value">{{ getStatusCount('pending_receipt') }}</p>
          </div>
        </el-col>
        <el-col :span="4">
          <div
            class="status-dist processing"
            :class="{ active: searchForm.status === 'processing' }"
            @click="filterByStatus('processing')"
          >
            <p class="dist-label">处理中</p>
            <p class="dist-value">{{ getStatusCount('processing') }}</p>
          </div>
        </el-col>
        <el-col :span="4">
          <div
            class="status-dist review"
            :class="{ active: searchForm.status === 'pending_review' }"
            @click="filterByStatus('pending_review')"
          >
            <p class="dist-label">待复核</p>
            <p class="dist-value">{{ getStatusCount('pending_review') }}</p>
          </div>
        </el-col>
        <el-col :span="4">
          <div
            class="status-dist exception"
            :class="{ active: searchForm.status === 'exception_return' }"
            @click="filterByStatus('exception_return')"
          >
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

      <el-divider style="margin: 16px 0 8px 0;" />

      <el-form :inline="true" :model="searchForm" size="small">
        <el-form-item label="预警等级">
          <el-select v-model="searchForm.warningLevel" placeholder="全部" clearable style="width: 120px;">
            <el-option label="逾期" value="overdue" />
            <el-option label="紧急" value="urgent" />
            <el-option label="正常" value="normal" />
          </el-select>
        </el-form-item>
        <el-form-item label="关键词">
          <el-input v-model="searchForm.keyword" placeholder="单号/客户/商品" clearable style="width: 220px;" />
        </el-form-item>
        <el-form-item>
          <el-checkbox v-model="onlyMissingMaterials">只看缺材料</el-checkbox>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="loadData">筛选</el-button>
          <el-button @click="resetFilter">重置</el-button>
        </el-form-item>
      </el-form>
    </div>

    <div class="card-wrapper">
      <div class="flex-between mb-20">
        <div>
          <h4 style="font-size: 16px; display: inline-block;">集中处理队列</h4>
          <el-tag v-if="selectedIds.length > 0" type="info" style="margin-left: 12px;">
            已选择 {{ selectedIds.length }} 项
          </el-tag>
        </div>
        <div>
          <el-button size="small" @click="loadData">
            <el-icon><Refresh /></el-icon>
            刷新
          </el-button>
          <el-button
            type="primary"
            size="small"
            @click="handleBatchReceipt"
            :disabled="batchReceiptIds.length === 0"
          >
            批量推进 ({{ batchReceiptIds.length }})
          </el-button>
          <el-button
            type="warning"
            size="small"
            @click="handleBatchReturn"
            :disabled="batchReturnIds.length === 0"
          >
            批量异常回传 ({{ batchReturnIds.length }})
          </el-button>
          <el-button
            v-if="canComplete"
            type="success"
            size="small"
            @click="handleBatchComplete"
            :disabled="batchCompleteIds.length === 0"
          >
            批量归档 ({{ batchCompleteIds.length }})
          </el-button>
        </div>
      </div>

      <el-table
        :data="displayList"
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
        <el-table-column prop="live_room_name" label="直播间" width="140" show-overflow-tooltip />
        <el-table-column prop="product_name" label="商品" show-overflow-tooltip min-width="150" />
        <el-table-column label="金额" width="100" align="right">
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
        <el-table-column label="当前环节" width="150">
          <template #default="{ row }">
            {{ row.current_handler_name }}
          </template>
        </el-table-column>
        <el-table-column prop="responsible_person" label="责任人" width="90" />
        <el-table-column label="截止时间" width="170">
          <template #default="{ row }">
            <span :class="{ 'text-red': isOverdue(row) }">
              {{ formatDate(row.deadline) }}
            </span>
            <span v-if="isOverdue(row)" class="overdue-tag">
              逾期{{ getOverdueDays(row) }}天
            </span>
          </template>
        </el-table-column>
        <el-table-column label="材料" width="110">
          <template #default="{ row }">
            <el-tooltip
              v-if="row.has_missing_materials"
              :content="row.missing_materials.map(m => m.material_name + (m.missing_reason ? '（' + m.missing_reason + '）' : '')).join('；')"
              placement="top"
            >
              <el-tag type="danger" size="small">缺{{ row.missing_materials.length }}项</el-tag>
            </el-tooltip>
            <el-tag v-else type="success" size="small">齐全</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="220" fixed="right">
          <template #default="{ row }">
            <el-button type="primary" link size="small" @click="goToDetail(row)">
              详情办理
            </el-button>
            <el-button
              v-if="row.status === 'pending_receipt' || row.status === 'exception_return'"
              type="success"
              link
              size="small"
              @click.stop="handleSingleReceipt(row)"
            >
              推进
            </el-button>
            <el-button
              v-if="row.status !== 'pending_receipt' && row.status !== 'completed' && row.status !== 'archived' && canReturnRole"
              type="warning"
              link
              size="small"
              @click.stop="handleSingleReturn(row)"
            >
              退回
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

    <el-dialog v-model="returnDialogVisible" title="异常回传原因" width="550px">
      <el-form :model="returnForm" label-width="100px">
        <el-form-item label="退回原因" required>
          <el-input
            v-model="returnForm.returnReason"
            type="textarea"
            :rows="4"
            placeholder="请详细说明退回原因，如：缺少客服回访证据、仓库核实照片等"
          />
        </el-form-item>
        <el-form-item label="涉及数量">
          <el-tag type="info">{{ returnForm.targetCount }} 条单据</el-tag>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="returnDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="confirmReturn">确认异常回传</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, watch } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import {
  List, Warning, RefreshRight, Document, Refresh
} from '@element-plus/icons-vue';
import request from '../utils/request';
import { useUserStore } from '../stores/user';

const router = useRouter();
const route = useRoute();
const userStore = useUserStore();

const loading = ref(false);
const orderList = ref([]);
const selectedIds = ref([]);
const statusStats = ref([]);
const warningStats = ref([]);
const handlerStats = ref([]);
const userHandler = ref('');
const userHandlerName = ref('');
const missingMaterialsCountAll = ref(0);

const onlyMissingMaterials = ref(false);
const evidenceTypeFilter = ref('');
const returnDialogVisible = ref(false);
const returnForm = reactive({
  returnReason: '',
  targetIds: [],
  targetCount: 0
});

const searchForm = reactive({
  status: '',
  warningLevel: '',
  keyword: ''
});

const pagination = reactive({
  page: 1,
  pageSize: 10,
  total: 0
});

const initFromRoute = () => {
  const q = route.query;
  if (q.status) searchForm.status = String(q.status);
  if (q.warningLevel) searchForm.warningLevel = String(q.warningLevel);
  if (q.keyword) searchForm.keyword = String(q.keyword);
  if (q.missing === '1' || q.missing === true) onlyMissingMaterials.value = true;
  if (q.evidenceType) evidenceTypeFilter.value = String(q.evidenceType);
};

const buildVersionMap = (ids) => {
  const map = {};
  ids.forEach(id => {
    const row = orderList.value.find(o => o.id === id);
    if (row) map[id] = row.version;
  });
  return map;
};

const canReceipt = computed(() => {
  return userHandler.value === 'registrar' || userHandler.value === 'supervisor';
});

const canReturnRole = computed(() => {
  return userHandler.value === 'supervisor' || userHandler.value === 'reviewer';
});

const canComplete = computed(() => {
  return userHandler.value === 'reviewer';
});

const total = computed(() => pagination.total);

const urgentCount = computed(() => {
  const overdue = warningStats.value.find(w => w.warning_level === 'overdue');
  const urgent = warningStats.value.find(w => w.warning_level === 'urgent');
  return (overdue?.count || 0) + (urgent?.count || 0);
});

const exceptionCount = computed(() => getStatusCount('exception_return'));

const canReceiptCount = computed(() => {
  return orderList.value.filter(o =>
    (o.status === 'pending_receipt' || o.status === 'exception_return') &&
    o.current_handler === userHandler.value
  ).length;
});

const canReturnCount = computed(() => {
  if (!canReturnRole.value) return 0;
  return orderList.value.filter(o =>
    o.status !== 'pending_receipt' &&
    o.status !== 'completed' &&
    o.status !== 'archived' &&
    (userHandler.value === 'reviewer'
      ? (o.current_handler === 'reviewer' || o.current_handler === 'supervisor')
      : (o.current_handler === 'supervisor' || o.current_handler === 'registrar'))
  ).length;
});

const displayList = computed(() => {
  let list = orderList.value;
  if (onlyMissingMaterials.value) {
    list = list.filter(o => o.has_missing_materials);
  }
  if (evidenceTypeFilter.value) {
    list = list.filter(o => {
      const ev = o.evidences?.find(e => e.evidence_type === evidenceTypeFilter.value);
      return !ev || !ev.evidence_content;
    });
  }
  return list;
});

const batchReceiptIds = computed(() => {
  return selectedIds.value.filter(id => {
    const row = orderList.value.find(o => o.id === id);
    return row &&
      (row.status === 'pending_receipt' || row.status === 'exception_return') &&
      row.current_handler === userHandler.value;
  });
});

const batchReturnIds = computed(() => {
  if (!canReturnRole.value) return [];
  return selectedIds.value.filter(id => {
    const row = orderList.value.find(o => o.id === id);
    return row &&
      row.status !== 'pending_receipt' &&
      row.status !== 'completed' &&
      row.status !== 'archived' &&
      (userHandler.value === 'reviewer'
        ? (row.current_handler === 'reviewer' || row.current_handler === 'supervisor')
        : (row.current_handler === 'supervisor' || row.current_handler === 'registrar'));
  });
});

const batchCompleteIds = computed(() => {
  if (!canComplete.value) return [];
  return selectedIds.value.filter(id => {
    const row = orderList.value.find(o => o.id === id);
    return row && row.status === 'pending_review' && row.current_handler === userHandler.value;
  });
});

const evidenceTypeName = computed(() => {
  const map = {
    refund_screenshot: '退款凭证缺口',
    refund_evidence: '退款凭证缺口',
    warehouse_photo: '仓库核实缺口',
    warehouse_verify: '仓库核实缺口',
    customer_visit: '客服回访缺口'
  };
  return map[evidenceTypeFilter.value] || evidenceTypeFilter.value;
});

const getStatusCount = (status) => {
  const item = statusStats.value.find(s => s.status === status);
  return item?.count || 0;
};

const warningText = (level) => {
  const map = { overdue: '逾期', urgent: '紧急', normal: '正常' };
  return map[level] || level;
};

const formatDate = (dateStr) => {
  if (!dateStr) return '-';
  const date = new Date(dateStr);
  return date.toLocaleString('zh-CN', {
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit'
  });
};

const isOverdue = (row) => {
  if (!row.deadline || row.status === 'completed' || row.status === 'archived') return false;
  return new Date(row.deadline) < new Date();
};

const getOverdueDays = (row) => {
  if (!row.deadline) return 0;
  const diff = new Date() - new Date(row.deadline);
  return Math.max(0, Math.floor(diff / (1000 * 60 * 60 * 24)));
};

const tableRowClassName = ({ row }) => {
  if (row.warning_level === 'overdue') return 'row-overdue';
  if (row.warning_level === 'urgent') return 'row-urgent';
  return '';
};

const loadData = async () => {
  loading.value = true;
  try {
    const params = {
      page: pagination.page,
      pageSize: pagination.pageSize,
      ...searchForm
    };
    Object.keys(params).forEach(key => {
      if (!params[key]) delete params[key];
    });

    const res = await request.get('/orders/month-end-queue', { params });
    orderList.value = res.list;
    statusStats.value = res.statusStats || [];
    warningStats.value = res.warningStats || [];
    handlerStats.value = res.handlerStats || [];
    pagination.total = res.total;
    userHandler.value = res.userHandler;
    userHandlerName.value = res.userHandlerName;
    missingMaterialsCountAll.value = res.missingMaterialsCount || 0;
  } catch (error) {
    console.error('加载月底队列失败', error);
  } finally {
    loading.value = false;
  }
};

const filterByStatus = (status) => {
  searchForm.status = searchForm.status === status ? '' : status;
  pagination.page = 1;
  loadData();
};

const filterByWarning = (level) => {
  searchForm.warningLevel = level;
  pagination.page = 1;
  loadData();
};

const filterMissingMaterials = () => {
  onlyMissingMaterials.value = !onlyMissingMaterials.value;
};

const resetFilter = () => {
  searchForm.status = '';
  searchForm.warningLevel = '';
  searchForm.keyword = '';
  onlyMissingMaterials.value = false;
  evidenceTypeFilter.value = '';
  pagination.page = 1;
  loadData();
};

const goToList = () => {
  router.push('/orders');
};

const goToDetail = (row) => {
  router.push(`/orders/${row.id}`);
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

const handleSingleReceipt = async (row) => {
  try {
    if (row.has_missing_materials) {
      const missingText = row.missing_materials
        .map(m => `· ${m.material_name}${m.missing_reason ? '（' + m.missing_reason + '）' : ''}`)
        .join('\n');
      await ElMessageBox.confirm(
        `单据 ${row.order_no} 存在以下缺失材料：\n\n${missingText}\n\n确认要推进吗？`,
        '材料不全提醒',
        { type: 'warning', confirmButtonText: '仍要推进', cancelButtonText: '取消', dangerouslyUseHTMLString: false }
      );
    } else {
      await ElMessageBox.confirm(`确认推进单据 ${row.order_no}？`, '确认推进', { type: 'warning' });
    }

    const res = await request.post(`/orders/${row.id}/receipt`, {
      version: row.version,
      remark: '月底队列推进'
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
    } else if (error.response?.data?.type === 'permission') {
      ElMessage.error(error.response.data.error);
    }
  }
};

const handleSingleReturn = (row) => {
  returnForm.returnReason = '';
  returnForm.targetIds = [row.id];
  returnForm.targetCount = 1;
  returnDialogVisible.value = true;
};

const handleBatchReceipt = async () => {
  const ids = batchReceiptIds.value;
  if (ids.length === 0) {
    ElMessage.warning('请选择可推进的单据（待签收/异常回传状态，且当前处理人为您）');
    return;
  }

  const selectedOrders = orderList.value.filter(o => ids.includes(o.id));
  const hasMissing = selectedOrders.some(o => o.has_missing_materials);
  const missingList = selectedOrders.filter(o => o.has_missing_materials);

  try {
    let msg = `确认批量推进 ${ids.length} 条单据？`;
    if (hasMissing) {
      const detail = missingList.map(o =>
        `· ${o.order_no}：缺${o.missing_materials.length}项（${o.missing_materials.map(m => m.material_name).join('、')}）`
      ).join('\n');
      msg = `选中 ${ids.length} 条单据中 ${missingList.length} 条存在缺失材料：\n\n${detail}\n\n确认要批量推进吗？`;
    }

    await ElMessageBox.confirm(msg, '批量推进确认', {
      type: hasMissing ? 'warning' : 'info',
      confirmButtonText: '仍要推进',
      cancelButtonText: '取消'
    });

    const res = await request.post('/orders/batch-action', {
      ids, action: 'receipt',
      versionMap: buildVersionMap(ids),
      remark: '月底集中处理批量推进'
    });

    let msgText = `成功推进 ${res.successCount} 条`;
    if (res.failedCount > 0) msgText += `，失败 ${res.failedCount} 条`;
    if (res.warningCount > 0) msgText += `，${res.warningCount} 条存在材料缺失提醒`;
    ElMessage.success(msgText);

    if (res.results?.failed?.length > 0) {
      console.warn('批量推进失败明细:', res.results.failed);
    }
    loadData();
  } catch (error) {
    console.error('批量推进失败', error);
  }
};

const handleBatchReturn = () => {
  const ids = batchReturnIds.value;
  if (ids.length === 0) {
    ElMessage.warning('请选择可退回的单据（非待签收/已完成状态）');
    return;
  }
  returnForm.returnReason = '';
  returnForm.targetIds = ids;
  returnForm.targetCount = ids.length;
  returnDialogVisible.value = true;
};

const handleBatchComplete = async () => {
  const ids = batchCompleteIds.value;
  if (ids.length === 0) {
    ElMessage.warning('请选择待复核状态的单据进行批量归档');
    return;
  }

  try {
    await ElMessageBox.confirm(`确认批量归档 ${ids.length} 条单据？`, '批量归档', {
      type: 'warning', confirmButtonText: '确认归档', cancelButtonText: '取消'
    });

    const res = await request.post('/orders/batch-action', {
      ids, action: 'complete',
      versionMap: buildVersionMap(ids),
      remark: '月底集中处理批量归档'
    });

    ElMessage.success(`成功归档 ${res.successCount} 条，失败 ${res.failedCount} 条`);
    loadData();
  } catch (error) {
    console.error('批量归档失败', error);
  }
};

const confirmReturn = async () => {
  if (!returnForm.returnReason.trim()) {
    ElMessage.warning('请填写退回原因');
    return;
  }

  try {
    if (returnForm.targetIds.length === 1) {
      const row = orderList.value.find(o => o.id === returnForm.targetIds[0]);
      await request.post(`/orders/${row.id}/return`, {
        version: row.version,
        returnReason: returnForm.returnReason
      });
      ElMessage.success('退回成功');
    } else {
      const res = await request.post('/orders/batch-action', {
        ids: returnForm.targetIds,
        action: 'return',
        versionMap: buildVersionMap(returnForm.targetIds),
        remark: returnForm.returnReason
      });
      ElMessage.success(`成功退回 ${res.successCount} 条，失败 ${res.failedCount} 条`);
    }

    returnDialogVisible.value = false;
    loadData();
  } catch (error) {
    if (error.response?.data?.type === 'version_conflict') {
      ElMessage.error('并发冲突，部分单据已被修改，请刷新后重试');
      loadData();
    }
  }
};

onMounted(() => {
  initFromRoute();
  loadData();
});

watch(() => route.query, () => {
  initFromRoute();
}, { deep: true });
</script>

<style scoped>
.month-end { padding: 0; }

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
.stat-card.total .stat-icon { background: #409eff; }
.stat-card.urgent .stat-icon { background: #f56c6c; }
.stat-card.exception .stat-icon { background: #e6a23c; }
.stat-card.materials .stat-icon { background: #67c23a; }

.stat-label { color: #909399; font-size: 14px; margin-bottom: 4px; }
.stat-value { font-size: 28px; font-weight: 600; color: #303133; }

.divider { color: #dcdfe6; margin: 0 10px; }

.status-dist {
  text-align: center; padding: 16px; border-radius: 6px;
  cursor: pointer; transition: all 0.2s;
  border: 2px solid transparent;
}
.status-dist:hover { filter: brightness(0.97); }
.status-dist.active { border-color: #409eff; box-shadow: 0 0 0 2px rgba(64,158,255,0.2); }

.status-dist.pending { background: #ecf5ff; }
.status-dist.processing { background: #fdf6ec; }
.status-dist.review { background: #f0f9eb; }
.status-dist.exception { background: #fef0f0; }
.status-dist.completed { background: #f0f9eb; }
.status-dist.archived { background: #f4f4f5; }

.dist-label { color: #606266; font-size: 13px; margin-bottom: 8px; }
.dist-value { font-size: 24px; font-weight: 600; color: #303133; }

.overdue-tag {
  margin-left: 4px; color: #f56c6c; font-size: 12px;
  background: #fef0f0; padding: 2px 6px; border-radius: 3px;
}

.text-red { color: #f56c6c; font-weight: 500; }

.pagination { display: flex; justify-content: flex-end; margin-top: 20px; }

:deep(.el-table .row-overdue) { background-color: #fef0f0 !important; }
:deep(.el-table .row-urgent) { background-color: #fdf6ec !important; }
:deep(.el-table__row:hover > td) { background-color: inherit !important; filter: brightness(0.98); }
</style>
