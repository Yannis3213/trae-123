<template>
  <div class="order-detail">
    <div class="page-header">
      <div class="flex-between">
        <div>
          <h3 class="page-title">售后处理单详情</h3>
          <p class="text-muted" style="margin-top: 4px;">
            单号：{{ order.order_no }}
            <span :class="['status-tag', `status-${order.status}`]" style="margin-left: 12px;">
              {{ order.status_text }}
            </span>
          </p>
        </div>
        <div>
          <el-button @click="$router.back()">返回</el-button>
          <el-button v-if="canReceipt" type="primary" @click="handleReceipt">
            签收完成
          </el-button>
          <el-button v-if="canReturn" type="warning" @click="handleReturn">
            异常回传
          </el-button>
          <el-button v-if="canComplete" type="success" @click="handleComplete">
            归档完成
          </el-button>
        </div>
      </div>
    </div>

    <el-row :gutter="20">
      <el-col :span="16">
        <div class="card-wrapper mb-20">
          <h4 class="section-title">基本信息</h4>
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="处理单号">{{ order.order_no }}</el-descriptions-item>
            <el-descriptions-item label="售后类型">{{ typeText(order.after_sales_type) }}</el-descriptions-item>
            <el-descriptions-item label="直播间">{{ order.live_room_name }}</el-descriptions-item>
            <el-descriptions-item label="商品名称">{{ order.product_name }}</el-descriptions-item>
            <el-descriptions-item label="规格型号">{{ order.sku_info }}</el-descriptions-item>
            <el-descriptions-item label="申请金额">¥{{ order.amount?.toFixed(2) }}</el-descriptions-item>
            <el-descriptions-item label="客户姓名">{{ order.customer_name }}</el-descriptions-item>
            <el-descriptions-item label="联系电话">{{ order.customer_phone }}</el-descriptions-item>
            <el-descriptions-item label="申请原因" :span="2">{{ order.apply_reason }}</el-descriptions-item>
            <el-descriptions-item label="提交时间">{{ formatDate(order.submit_time) }}</el-descriptions-item>
            <el-descriptions-item label="截止时间">
              <span :class="{ 'text-danger': isOverdue }">{{ formatDate(order.deadline) }}</span>
              <span v-if="isOverdue" class="status-tag warning-overdue" style="margin-left: 8px;">已逾期</span>
            </el-descriptions-item>
            <el-descriptions-item label="责任人">{{ order.responsible_person }}</el-descriptions-item>
            <el-descriptions-item label="预警等级">
              <span :class="['status-tag', `warning-${order.warning_level}`]">
                {{ warningText(order.warning_level) }}
              </span>
            </el-descriptions-item>
          </el-descriptions>
        </div>

        <div class="card-wrapper mb-20">
          <div class="flex-between mb-20">
            <h4 class="section-title">证据摘要</h4>
          </div>
          <el-row :gutter="12">
            <el-col :span="8">
              <div class="evidence-card" :class="{ 'missing': !hasRefundEvidence }">
                <div class="evidence-card-header">
                  <el-icon><Money /></el-icon>
                  <span>售后退款证据</span>
                </div>
                <p class="evidence-content">
                  {{ refundEvidence?.evidence_content || '暂无退款证据' }}
                </p>
                <div class="evidence-footer">
                  <span class="text-muted">{{ refundEvidence?.uploader || '-' }}</span>
                  <el-button type="primary" link size="small" @click="showEvidenceDialog('refund_evidence')">
                    查看/补充
                  </el-button>
                </div>
              </div>
            </el-col>
            <el-col :span="8">
              <div class="evidence-card" :class="{ 'missing': !hasWarehouseEvidence }">
                <div class="evidence-card-header">
                  <el-icon><House /></el-icon>
                  <span>仓库核实证据</span>
                </div>
                <p class="evidence-content">
                  {{ warehouseEvidence?.evidence_content || '暂无仓库核实' }}
                </p>
                <div class="evidence-footer">
                  <span class="text-muted">{{ warehouseEvidence?.uploader || '-' }}</span>
                  <el-button type="primary" link size="small" @click="showEvidenceDialog('warehouse_verify')">
                    查看/补充
                  </el-button>
                </div>
              </div>
            </el-col>
            <el-col :span="8">
              <div class="evidence-card" :class="{ 'missing': !hasCustomerVisitEvidence }">
                <div class="evidence-card-header">
                  <el-icon><Service /></el-icon>
                  <span>客服回访证据</span>
                  <el-tooltip v-if="!hasCustomerVisitEvidence" content="缺少客服回访证据，无法完成审核" placement="top">
                    <el-icon class="warning-icon"><WarningFilled /></el-icon>
                  </el-tooltip>
                </div>
                <p class="evidence-content">
                  {{ customerVisitEvidence?.evidence_content || '暂无回访记录' }}
                </p>
                <div class="evidence-footer">
                  <span class="text-muted">{{ customerVisitEvidence?.uploader || '-' }}</span>
                  <el-button type="primary" link size="small" @click="showEvidenceDialog('customer_visit')">
                    查看/补充
                  </el-button>
                </div>
                <div v-if="!hasCustomerVisitEvidence && hasMissingReason" class="missing-reason">
                  <el-icon><InfoFilled /></el-icon>
                  缺材料原因：{{ customerVisitMissingReason }}
                </div>
              </div>
            </el-col>
          </el-row>
        </div>

        <div class="card-wrapper mb-20">
          <h4 class="section-title">材料清单</h4>
          <el-table :data="materials" size="small">
            <el-table-column prop="material_name" label="材料名称" />
            <el-table-column label="类型" width="80">
              <template #default="{ row }">
                <el-tag :type="row.material_type === 'required' ? 'danger' : 'info'" size="small">
                  {{ row.material_type === 'required' ? '必填' : '选填' }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="状态" width="100">
              <template #default="{ row }">
                <el-tag :type="row.is_provided ? 'success' : 'warning'" size="small">
                  {{ row.is_provided ? '已提供' : '缺失' }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="missing_reason" label="缺失原因" show-overflow-tooltip />
          </el-table>
          <div v-if="hasMissingMaterials" class="material-warning">
            <el-alert
              title="存在缺失的必填材料，签收/审核前请确认材料是否齐全"
              type="warning"
              :closable="false"
              show-icon
            />
          </div>
        </div>

        <div class="card-wrapper">
          <h4 class="section-title">审计日志</h4>
          <el-timeline>
            <el-timeline-item
              v-for="(log, index) in auditLogs"
              :key="log.id"
              :timestamp="formatDate(log.created_at)"
              placement="top"
              :type="getLogType(log.action)"
            >
              <div class="log-item">
                <p class="log-action">{{ log.action }}</p>
                <p class="log-info text-muted">
                  操作人：{{ log.operator }}（{{ roleText(log.operator_role) }}）
                </p>
                <p v-if="log.remark" class="log-remark">备注：{{ log.remark }}</p>
                <p v-if="log.old_status && log.new_status" class="log-status">
                  {{ statusText(log.old_status) }} → {{ statusText(log.new_status) }}
                </p>
              </div>
            </el-timeline-item>
          </el-timeline>
        </div>
      </el-col>

      <el-col :span="8">
        <div class="card-wrapper mb-20">
          <h4 class="section-title">处理进度</h4>
          <el-steps :active="currentStep" finish-status="success" direction="vertical">
            <el-step title="直播运营提交" description="直播运营初始队列" />
            <el-step title="售后登记员补正" description="补正材料，待签收" />
            <el-step title="审核主管办理" description="选品负责人处理中段" />
            <el-step title="总监复核归档" description="直播总监最终意见" />
          </el-steps>
        </div>

        <div class="card-wrapper mb-20">
          <h4 class="section-title">当前处理人</h4>
          <div class="handler-info">
            <el-avatar :size="48">{{ order.responsible_person?.charAt(0) || '?' }}</el-avatar>
            <div style="margin-left: 12px;">
              <p style="font-weight: 500;">{{ order.responsible_person || '待分配' }}</p>
              <p class="text-muted">{{ roleText(order.current_handler) }}</p>
            </div>
          </div>
        </div>

        <div class="card-wrapper">
          <h4 class="section-title">版本信息</h4>
          <p class="text-muted">当前版本：v{{ order.version }}</p>
          <p class="text-muted" style="margin-top: 8px;">更新时间：{{ formatDate(order.updated_at) }}</p>
          <el-alert
            v-if="order.audit_remark"
            :title="order.audit_remark"
            type="info"
            :closable="false"
            style="margin-top: 12px;"
            show-icon
          />
        </div>
      </el-col>
    </el-row>

    <el-dialog v-model="evidenceDialogVisible" :title="evidenceDialogTitle" width="500px">
      <el-form :model="evidenceForm" label-width="100px">
        <el-form-item label="证据内容">
          <el-input
            v-model="evidenceForm.evidence_content"
            type="textarea"
            :rows="5"
            placeholder="请输入证据内容描述..."
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="evidenceDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="saveEvidence">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="returnDialogVisible" title="异常回传" width="500px">
      <el-form :model="returnForm" label-width="100px">
        <el-form-item label="退回原因" required>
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
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import {
  Money, House, Service, WarningFilled, InfoFilled
} from '@element-plus/icons-vue';
import request from '../utils/request';
import { useUserStore } from '../stores/user';

const route = useRoute();
const router = useRouter();
const userStore = useUserStore();

const order = ref({});
const materials = ref([]);
const auditLogs = ref([]);
const evidenceDialogVisible = ref(false);
const returnDialogVisible = ref(false);
const currentEvidenceType = ref('');

const evidenceForm = reactive({
  evidence_content: ''
});

const returnForm = reactive({
  returnReason: '',
  remark: ''
});

const hasMissingMaterials = computed(() => {
  return materials.value.some(m => m.material_type === 'required' && m.is_provided === 0);
});

const refundEvidence = computed(() => {
  return order.value.evidences?.find(e => e.evidence_type === 'refund_evidence');
});

const warehouseEvidence = computed(() => {
  return order.value.evidences?.find(e => e.evidence_type === 'warehouse_verify');
});

const customerVisitEvidence = computed(() => {
  return order.value.evidences?.find(e => e.evidence_type === 'customer_visit');
});

const hasRefundEvidence = computed(() => refundEvidence.value?.evidence_content);
const hasWarehouseEvidence = computed(() => warehouseEvidence.value?.evidence_content);
const hasCustomerVisitEvidence = computed(() => customerVisitEvidence.value?.evidence_content);

const customerVisitMissingReason = computed(() => {
  const material = materials.value.find(m => m.material_name.includes('客服回访'));
  return material?.missing_reason || '';
});

const hasMissingReason = computed(() => !!customerVisitMissingReason.value);

const isOverdue = computed(() => {
  if (!order.value.deadline || order.value.status === 'completed' || order.value.status === 'archived') return false;
  return new Date(order.value.deadline) < new Date();
});

const evidenceDialogTitle = computed(() => {
  const map = {
    'refund_evidence': '售后退款证据',
    'warehouse_verify': '仓库核实证据',
    'customer_visit': '客服回访证据'
  };
  return map[currentEvidenceType.value] || '证据';
});

const currentStep = computed(() => {
  const status = order.value.status;
  if (status === 'completed' || status === 'archived') return 4;
  if (status === 'pending_review') return 3;
  if (status === 'processing') return 2;
  return 1;
});

const canReceipt = computed(() => {
  const user = userStore.user;
  if (!user || order.value.status !== 'pending_receipt') return false;
  
  const handlerMap = {
    registrar: 'registrar',
    live_ops: 'registrar',
    supervisor: 'supervisor',
    selector: 'supervisor',
    reviewer: 'reviewer',
    director: 'reviewer'
  };
  
  return handlerMap[user.role] === order.value.current_handler;
});

const canReturn = computed(() => {
  const user = userStore.user;
  if (!user) return false;
  if (order.value.status === 'pending_receipt' || order.value.status === 'completed' || order.value.status === 'archived') return false;
  
  const handlerMap = {
    supervisor: 'supervisor',
    selector: 'supervisor',
    reviewer: 'reviewer',
    director: 'reviewer'
  };
  
  return handlerMap[user.role] === order.value.current_handler || 
         (user.role === 'supervisor' && order.value.current_handler === 'registrar') ||
         (user.role === 'reviewer' && order.value.current_handler === 'supervisor');
});

const canComplete = computed(() => {
  const user = userStore.user;
  if (!user) return false;
  return (user.role === 'reviewer' || user.role === 'director') && 
         order.value.status === 'pending_review';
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

const statusText = (status) => {
  const map = {
    pending_receipt: '待签收',
    processing: '处理中',
    pending_review: '待复核',
    completed: '已完成',
    exception_return: '异常回传',
    archived: '已归档'
  };
  return map[status] || status;
};

const roleText = (role) => {
  const map = {
    registrar: '售后登记员',
    supervisor: '审核主管',
    reviewer: '复核负责人',
    live_ops: '直播运营',
    selector: '选品负责人',
    director: '直播总监',
    archived: '已归档'
  };
  return map[role] || role;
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

const getLogType = (action) => {
  if (action.includes('签收') || action.includes('完成') || action.includes('归档')) return 'success';
  if (action.includes('退回') || action.includes('异常')) return 'danger';
  if (action.includes('补充') || action.includes('提交')) return 'warning';
  return 'primary';
};

const loadOrderDetail = async () => {
  try {
    const res = await request.get(`/orders/${route.params.id}`);
    order.value = res;
    materials.value = res.materials || [];
    auditLogs.value = res.audit_logs || [];
  } catch (error) {
    console.error('加载详情失败', error);
  }
};

const showEvidenceDialog = (type) => {
  currentEvidenceType.value = type;
  const evidence = order.value.evidences?.find(e => e.evidence_type === type);
  evidenceForm.evidence_content = evidence?.evidence_content || '';
  evidenceDialogVisible.value = true;
};

const saveEvidence = async () => {
  try {
    const res = await request.post(`/orders/${order.value.id}/evidence`, {
      evidenceType: currentEvidenceType.value,
      evidenceContent: evidenceForm.evidence_content
    });
    order.value = res.order;
    materials.value = res.order.materials || [];
    evidenceDialogVisible.value = false;
    ElMessage.success('证据补充成功');
  } catch (error) {
    console.error('保存证据失败', error);
  }
};

const handleReceipt = async () => {
  try {
    if (hasMissingMaterials.value) {
      await ElMessageBox.confirm(
        '当前存在缺失的必填材料，确认要签收吗？签收后将流转至下一环节。',
        '材料不全提醒',
        { type: 'warning', confirmButtonText: '仍要签收', cancelButtonText: '取消' }
      );
    } else {
      await ElMessageBox.confirm('确认签收此售后处理单？', '确认签收', { type: 'warning' });
    }
    
    const res = await request.post(`/orders/${order.value.id}/receipt`, {
      version: order.value.version,
      remark: '详情页签收'
    });
    
    order.value = res.order;
    materials.value = res.order.materials || [];
    auditLogs.value = res.order.audit_logs || [];
    
    if (res.warning) {
      ElMessage.warning(res.warning);
    } else {
      ElMessage.success('签收成功');
    }
  } catch (error) {
    if (error.response?.data?.type === 'version_conflict') {
      ElMessage.error('版本冲突，请刷新页面后重试');
      loadOrderDetail();
    }
  }
};

const handleReturn = () => {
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
    const res = await request.post(`/orders/${order.value.id}/return`, {
      version: order.value.version,
      returnReason: returnForm.returnReason,
      remark: returnForm.remark
    });
    
    order.value = res.order;
    auditLogs.value = res.order.audit_logs || [];
    returnDialogVisible.value = false;
    ElMessage.success('退回成功');
  } catch (error) {
    if (error.response?.data?.type === 'version_conflict') {
      ElMessage.error('版本冲突，请刷新页面后重试');
      loadOrderDetail();
    }
  }
};

const handleComplete = async () => {
  try {
    if (hasMissingMaterials.value) {
      await ElMessageBox.confirm(
        '存在缺失材料，确认要归档完成吗？',
        '材料不全提醒',
        { type: 'warning', confirmButtonText: '仍要归档', cancelButtonText: '取消' }
      );
    } else {
      await ElMessageBox.confirm('确认归档完成此售后处理单？', '确认归档', { type: 'warning' });
    }
    
    const res = await request.post(`/orders/${order.value.id}/complete`, {
      version: order.value.version,
      remark: '详情页归档'
    });
    
    order.value = res.order;
    auditLogs.value = res.order.audit_logs || [];
    ElMessage.success('归档完成');
  } catch (error) {
    if (error.response?.data?.type === 'version_conflict') {
      ElMessage.error('版本冲突，请刷新页面后重试');
      loadOrderDetail();
    }
  }
};

onMounted(() => {
  loadOrderDetail();
});
</script>

<style scoped>
.order-detail {
  padding: 0;
}

.section-title {
  font-size: 16px;
  font-weight: 600;
  color: #303133;
  margin-bottom: 16px;
}

.evidence-card {
  background: #f5f7fa;
  border-radius: 8px;
  padding: 16px;
  border: 1px solid #e4e7ed;
}

.evidence-card.missing {
  border-color: #f56c6c;
  background: #fef0f0;
}

.evidence-card-header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
  color: #606266;
  font-weight: 500;
}

.evidence-card.missing .evidence-card-header {
  color: #f56c6c;
}

.evidence-content {
  color: #606266;
  font-size: 13px;
  min-height: 40px;
  margin-bottom: 10px;
}

.evidence-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 12px;
}

.warning-icon {
  color: #f56c6c;
  margin-left: auto;
}

.missing-reason {
  margin-top: 8px;
  padding: 8px;
  background: #fff;
  border-radius: 4px;
  font-size: 12px;
  color: #e6a23c;
  display: flex;
  align-items: center;
  gap: 4px;
}

.material-warning {
  margin-top: 16px;
}

.log-item {
  padding: 4px 0;
}

.log-action {
  font-weight: 500;
  color: #303133;
}

.log-info {
  font-size: 12px;
  margin-top: 4px;
}

.log-remark {
  font-size: 13px;
  color: #606266;
  margin-top: 4px;
}

.log-status {
  font-size: 12px;
  color: #409eff;
  margin-top: 4px;
}

.handler-info {
  display: flex;
  align-items: center;
}

.text-danger {
  color: #f56c6c;
}
</style>
