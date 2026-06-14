<template>
  <div class="process-panel">
    <el-steps :active="currentStep" finish-status="success" align-center class="process-steps">
      <el-step title="申请登记" description="教务老师录入">
        <template #icon>
          <div class="step-icon-wrap">
            <el-icon :size="20"><Edit /></el-icon>
          </div>
        </template>
      </el-step>
      <el-step title="过程核验" description="班主任核验">
        <template #icon>
          <div class="step-icon-wrap">
            <el-icon :size="20"><CircleCheck /></el-icon>
          </div>
        </template>
      </el-step>
      <el-step title="复核归档" description="校长复核">
        <template #icon>
          <div class="step-icon-wrap">
            <el-icon :size="20"><Collection /></el-icon>
          </div>
        </template>
      </el-step>
    </el-steps>

    <div class="panel-content">
      <el-tabs v-model="activeTab" type="border-card" class="process-tabs">
        <el-tab-pane name="register">
          <template #label>
            <el-icon><Edit /></el-icon>
            <span>补课申请登记</span>
          </template>
          <div class="tab-content">
            <div class="register-info">
              <h4 class="section-title">
                <el-icon><Document /></el-icon> 基本信息
              </h4>
              <el-descriptions :column="3" border size="default">
                <el-descriptions-item label="申请编号">
                  <el-tag type="info">{{ application.code || '-' }}</el-tag>
                </el-descriptions-item>
                <el-descriptions-item label="学生姓名">
                  {{ application.studentName || '-' }}
                </el-descriptions-item>
                <el-descriptions-item label="年级">
                  {{ application.grade || '-' }}
                </el-descriptions-item>
                <el-descriptions-item label="课程">{{ application.courseType || '-' }}</el-descriptions-item>
                <el-descriptions-item label="申请类型">
                  {{ application.type === 'leave_makeup' ? '请假补课' : '课时核销' }}
                </el-descriptions-item>
                <el-descriptions-item label="班主任">{{ application.assignee?.name || '-' }}</el-descriptions-item>
                <el-descriptions-item label="请假课时">{{ application.leaveHours || 0 }} 课时</el-descriptions-item>
                <el-descriptions-item label="补课课时">{{ application.makeupHours || 0 }} 课时</el-descriptions-item>
                <el-descriptions-item label="创建时间">{{ application.createTime || '-' }}</el-descriptions-item>
              </el-descriptions>

              <h4 class="section-title mt-16">
                <el-icon><ChatDotRound /></el-icon> 申请事由
              </h4>
              <div class="reason-box">
                {{ application.reason || '暂无说明' }}
              </div>
            </div>
          </div>
        </el-tab-pane>

        <el-tab-pane name="verify">
          <template #label>
            <el-icon><CircleCheck /></el-icon>
            <span>过程核验</span>
            <el-badge v-if="!['verified','archived'].includes(application.status)" value="待核验" type="warning" class="tab-badge" />
          </template>
          <div class="tab-content">
            <div class="verify-section">
              <div class="verify-row">
                <div class="verify-label">
                  <el-icon><UserFilled /></el-icon> 班主任核验
                </div>
                <div class="verify-value">
                  <el-switch
                    v-model="verifyData.teacherVerified"
                    :disabled="!canVerify"
                    active-text="已核验"
                    inactive-text="待核验"
                  />
                </div>
              </div>
              <div class="verify-row">
                <div class="verify-label">
                  <el-icon><House /></el-icon> 家长确认
                </div>
                <div class="verify-value">
                  <el-switch
                    v-model="verifyData.parentConfirmed"
                    :disabled="!canVerify"
                    active-text="已确认"
                    inactive-text="待确认"
                  />
                </div>
              </div>

              <div class="verify-edit" v-if="canVerify">
                <h4 class="section-title">核验意见</h4>
                <el-input
                  v-model="verifyData.remark"
                  type="textarea"
                  :rows="3"
                  placeholder="请填写核验意见（选填）"
                />
                <div class="verify-actions">
                  <el-button type="danger" plain @click="handleReject">驳回</el-button>
                  <el-button type="success" @click="handleVerifyPass">核验通过</el-button>
                </div>
              </div>
            </div>
          </div>
        </el-tab-pane>

        <el-tab-pane name="archive">
          <template #label>
            <el-icon><Collection /></el-icon>
            <span>复核归档</span>
          </template>
          <div class="tab-content">
            <div class="archive-section">
              <el-alert
                title="请确认以下信息无误后进行归档"
                type="info"
                :closable="false"
                class="archive-alert"
                show-icon
              />

              <h4 class="section-title mt-16">流程时间线</h4>
              <el-timeline>
                <el-timeline-item
                  timestamp="2024-06-10 09:30:00"
                  placement="top"
                  type="primary"
                  :icon="Edit"
                >
                  教务老师 张老师 创建申请
                </el-timeline-item>
                <el-timeline-item
                  v-if="['verified','archived'].includes(application.status)"
                  timestamp="2024-06-11 10:15:00"
                  placement="top"
                  type="success"
                  :icon="CircleCheck"
                >
                  班主任 刘老师 核验通过
                </el-timeline-item>
                <el-timeline-item
                  v-if="application.parentConfirm"
                  timestamp="2024-06-11 18:30:00"
                  placement="top"
                  type="success"
                  :icon="House"
                >
                  家长 李明爸爸 已确认
                </el-timeline-item>
              </el-timeline>

              <div class="archive-actions" v-if="canArchive">
                <el-button type="primary" :icon="Collection" @click="handleArchive">
                  确认归档
                </el-button>
              </div>
            </div>
          </div>
        </el-tab-pane>
      </el-tabs>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, reactive, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  Edit,
  CircleCheck,
  Collection,
  Document,
  ChatDotRound,
  UserFilled,
  House
} from '@element-plus/icons-vue'
import { useUserStore, ROLE_TYPES } from '@/stores/user'

const props = defineProps({
  application: {
    type: Object,
    default: () => ({})
  }
})

const emit = defineEmits(['verify', 'archive', 'reject'])

const userStore = useUserStore()

const activeTab = ref('register')

const currentStep = computed(() => {
  const s = props.application.status
  if (s === 'archived') return 3
  if (s === 'verified') return 2
  if (['pending_submit', 'pending_accept', 'accepted', 'returned'].includes(s)) return 1
  return 0
})

watch(currentStep, (step) => {
  const tabs = ['register', 'verify', 'archive']
  activeTab.value = tabs[step - 1] || 'register'
})

const verifyData = reactive({
  teacherVerified: ['verified','archived'].includes(props.application.status),
  parentConfirmed: !!props.application.parentConfirm,
  remark: ''
})

watch(
  () => props.application,
  (val) => {
    verifyData.teacherVerified = ['verified','archived'].includes(val.status)
    verifyData.parentConfirmed = !!val.parentConfirm
  },
  { deep: true }
)

const canVerify = computed(() => userStore.currentRole === ROLE_TYPES.CLASS_TEACHER)
const canArchive = computed(() => userStore.currentRole === ROLE_TYPES.PRINCIPAL)

const handleVerifyPass = () => {
  emit('verify', { ...verifyData, passed: true })
  ElMessage.success('核验通过')
}

const handleReject = () => {
  ElMessageBox.prompt('请填写驳回原因', '驳回申请', {
    confirmButtonText: '确认驳回',
    cancelButtonText: '取消',
    inputType: 'textarea',
    inputPlaceholder: '请详细说明驳回原因'
  }).then(({ value }) => {
    emit('reject', { remark: value })
    ElMessage.warning('申请已驳回')
  }).catch(() => {})
}

const handleArchive = () => {
  ElMessageBox.confirm('归档后将无法修改，确认归档？', '确认归档', {
    type: 'warning',
    confirmButtonText: '确认归档',
    cancelButtonText: '取消'
  }).then(() => {
    emit('archive')
    ElMessage.success('已归档')
  }).catch(() => {})
}
</script>

<style scoped lang="scss">
.process-panel {
  .process-steps {
    padding: 24px 40px;
    background: #fff;
    border-radius: 8px;
    margin-bottom: 20px;
    box-shadow: 0 1px 4px rgba(0, 21, 41, 0.08);

    :deep(.el-step__icon.is-text) {
      border-radius: 50%;
    }

    .step-icon-wrap {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 36px;
      height: 36px;
    }
  }

  .panel-content {
    .process-tabs {
      background: #fff;
      border-radius: 8px;
      box-shadow: 0 1px 4px rgba(0, 21, 41, 0.08);

      :deep(.el-tabs__header) {
        margin: 0;
      }

      .tab-badge {
        margin-left: 6px;
      }
    }

    .tab-content {
      padding: 8px 4px;
    }

    .section-title {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 15px;
      font-weight: 600;
      color: #303133;
      margin-bottom: 12px;
    }

    .reason-box {
      background: #f5f7fa;
      padding: 16px;
      border-radius: 6px;
      line-height: 1.8;
      color: #606266;
      border-left: 3px solid #409eff;
    }

    .verify-section {
      max-width: 600px;
      margin: 0 auto;

      .verify-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 16px 20px;
        background: #f9fafb;
        border-radius: 8px;
        margin-bottom: 12px;

        .verify-label {
          display: flex;
          align-items: center;
          gap: 8px;
          font-weight: 500;
          font-size: 14px;
        }
      }

      .verify-edit {
        margin-top: 24px;
        padding: 20px;
        background: #ecf5ff;
        border-radius: 8px;

        .verify-actions {
          display: flex;
          justify-content: flex-end;
          gap: 12px;
          margin-top: 16px;
        }
      }
    }

    .archive-section {
      .archive-alert {
        margin-bottom: 8px;
      }

      .archive-actions {
        display: flex;
        justify-content: center;
        margin-top: 32px;
        padding: 20px;
        border-top: 1px dashed #ebeef5;
      }
    }
  }
}
</style>
