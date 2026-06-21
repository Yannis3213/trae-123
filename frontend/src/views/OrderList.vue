<template>
  <div class="order-list">
    <div class="page-header flex-between">
      <h3 class="page-title">售后处理单列表</h3>
      <div class="batch-actions" v-if="selectedIds.length > 0">
        <span style="margin-right: 12px; color: #606266;">
          已选 {{ selectedIds.length }} 项
        </span>
        <el-button type="primary" size="small" @click="handleBatchReceipt" :disabled="!canBatchReceipt">
          批量签收
        </el-button>
        <el-button type="danger" size="small" @click="handleBatchReturn" :disabled="!canBatchReturn">
          批量退回
        </el-button>
      </div>
    </div>

    <div class="card-wrapper mb-20">
      <el-form :inline="true" :model="searchForm" @submit.prevent="loadOrders">
        <el-form-item label="状态">
          <el-select v-model="searchForm.status" placeholder="全部状态" clearable style="width: 150px;">
            <el-option label="待签收" value="pending_receipt" />
            <el-option label="处理中" value="processing" />
            <el-option label="待复核" value="pending_review" />
            <el-option label="异常回传" value="exception_return" />
            <el-option label="已完成" value="completed" />
          </el-select>
        </el-form-item>
        <el-form-item label="预警">
          <el-select v-model="searchForm.warningLevel" placeholder="全部预警" clearable style="width: 130px;">
            <el-option label="逾期" value="overdue" />
            <el-option label="紧急" value="urgent" />
            <el-option label="正常" value="normal" />
          </el-select>
        </el-form-item>
        <el-form-item label="关键词">
          <el-input v-model="searchForm.keyword" placeholder="单号/客户/商品" clearable style="width: 220px;" />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="loadOrders">查询</el-button>
          <el-button @click="resetSearch">重置</el-button>
        </el-form-item>
      </el-form>
    </div>

    <div class="card-wrapper">
      <el-table
        :data="orderList"
        style="width: 100%"
        @selection-change="handleSelectionChange"
        v-loading="loading"
      >
        <el-table-column type="selection" width="55" />
        <el-table-column prop="order_no" label="处理单号" width="150" fixed />
        <el-table-column prop="live_room_name" label="直播间" width="140" />
        <el-table-column prop="product_name" label="商品名称" show-overflow-tooltip min-width="150" />
        <el-table-column prop="customer_name" label="客户" width="80" />
        <el-table-column prop="customer_phone" label="电话" width="120" />
        <el-table-column label="类型" width="80">
          <template #default="{ row }">
            {{ typeText(row.after_sales_type) }}
          </template>
        </el-table-column>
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
        <el-table-column label="预警" width="80">
          <template #default="{ row }">
            <span :class="['status-tag', `warning-${row.warning_level}`]">
              {{ warningText(row.warning_level) }}
            </span>
          </template>
        </el-table-column>
        <el-table-column prop="responsible_person" label="责任人" width="90" />
        <el-table-column label="截止时间" width="160">
          <template #default="{ row }">
            {{ formatDate(row.deadline) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="180" fixed="right">
          <template #default="{ row }">
            <el-button type="primary" link size="small" @click="goToDetail(row)">
              详情办理
            </el-button>
            <el-button v-if="row.status === 'pending_receipt'" type="success" link size="small" @click.stop="handleReceipt(row)">
              签收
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

    <el-dialog v-model="returnDialogVisible" title="退回原因" width="500px">
      <el-form :model="returnForm" label-width="100px">
        <el-form-item label="退回原因">
          <el-input v-model="returnForm.returnReason" type="textarea" :rows="4" placeholder="请输入退回原因..." />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="returnForm.remark" type="textarea" :rows="2" placeholder="请输入备注（可选）" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="returnDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="confirmReturn">确认退回</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import request from '../utils/request';
import { useUserStore } from '../stores/user';

const router = useRouter();
const route = useRoute();
const userStore = useUserStore();

const loading = ref(false);
const orderList = ref([]);
const selectedIds = ref([]);
const returnDialogVisible = ref(false);
const currentReturnId = ref(null);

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

const returnForm = reactive({
  returnReason: '',
  remark: ''
});

const canBatchReceipt = computed(() => {
  return selectedIds.value.length > 0 && orderList.value
    .filter(o => selectedIds.value.includes(o.id))
    .every(o => o.status === 'pending_receipt');
});

const canBatchReturn = computed(() => {
  return selectedIds.value.length > 0 && orderList.value
    .filter(o => selectedIds.value.includes(o.id))
    .every(o => o.status !== 'pending_receipt' && o.status !== 'completed' && o.status !== 'archived');
});

const typeText = (type) => {
  const map = {
    refund: '退款',
    exchange: '换货',
    return: '退货',
    repair: '维修'
  };
  return map[type] || type;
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

const loadOrders = async () => {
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
    
    const res = await request.get('/orders', { params });
    orderList.value = res.list;
    pagination.total = res.total;
  } catch (error) {
    console.error('加载列表失败', error);
  } finally {
    loading.value = false;
  }
};

const resetSearch = () => {
  searchForm.status = '';
  searchForm.warningLevel = '';
  searchForm.keyword = '';
  pagination.page = 1;
  loadOrders();
};

const handleSelectionChange = (selection) => {
  selectedIds.value = selection.map(item => item.id);
};

const handleSizeChange = (size) => {
  pagination.pageSize = size;
  pagination.page = 1;
  loadOrders();
};

const handleCurrentChange = (page) => {
  pagination.page = page;
  loadOrders();
};

const goToDetail = (row) => {
  router.push(`/orders/${row.id}`);
};

const handleReceipt = async (row) => {
  try {
    await ElMessageBox.confirm(`确认签收单据 ${row.order_no}？`, '确认签收', {
      type: 'warning'
    });
    
    const res = await request.post(`/orders/${row.id}/receipt`, {
      version: row.version,
      remark: '列表页批量签收'
    });
    
    if (res.warning) {
      ElMessage.warning(res.warning);
    } else {
      ElMessage.success('签收成功');
    }
    loadOrders();
  } catch (error) {
    if (error.response?.data?.type === 'version_conflict') {
      ElMessage.error('版本冲突，请刷新页面后重试');
      loadOrders();
    }
  }
};

const handleBatchReceipt = async () => {
  try {
    await ElMessageBox.confirm(`确认批量签收 ${selectedIds.value.length} 条单据？`, '批量签收', {
      type: 'warning'
    });
    
    const res = await request.post('/orders/batch-action', {
      ids: selectedIds.value,
      action: 'receipt'
    });
    
    ElMessage.success(`成功签收 ${res.successCount} 条，失败 ${res.failedCount} 条`);
    loadOrders();
  } catch (error) {
    console.error('批量签收失败', error);
  }
};

const handleBatchReturn = async () => {
  currentReturnId.value = null;
  returnForm.returnReason = '';
  returnForm.remark = '';
  returnDialogVisible.value = true;
};

const handleReturn = (row) => {
  currentReturnId.value = row.id;
  returnForm.returnReason = '';
  returnForm.remark = '';
  returnDialogVisible.value = true;
};

const confirmReturn = async () => {
  if (!returnForm.returnReason) {
    ElMessage.warning('请输入退回原因');
    return;
  }
  
  try {
    if (currentReturnId.value) {
      const order = orderList.value.find(o => o.id === currentReturnId.value);
      await request.post(`/orders/${currentReturnId.value}/return`, {
        version: order.version,
        returnReason: returnForm.returnReason,
        remark: returnForm.remark
      });
      ElMessage.success('退回成功');
    } else {
      const res = await request.post('/orders/batch-action', {
        ids: selectedIds.value,
        action: 'return',
        remark: returnForm.returnReason
      });
      ElMessage.success(`成功退回 ${res.successCount} 条，失败 ${res.failedCount} 条`);
    }
    
    returnDialogVisible.value = false;
    loadOrders();
  } catch (error) {
    if (error.response?.data?.type === 'version_conflict') {
      ElMessage.error('版本冲突，请刷新页面后重试');
      loadOrders();
    }
  }
};

onMounted(() => {
  if (route.query.status) {
    searchForm.status = route.query.status;
  }
  loadOrders();
});
</script>

<style scoped>
.order-list {
  padding: 0;
}

.batch-actions {
  display: flex;
  align-items: center;
}

.pagination {
  display: flex;
  justify-content: flex-end;
  margin-top: 20px;
}
</style>
