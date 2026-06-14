<template>
  <div class="action-buttons">
    <template v-if="status === ReceiptStatus.DRAFT">
      <el-button
        v-if="canSubmit"
        type="primary"
        :icon="Promotion"
        @click="$emit('submit')"
      >
        待签收
      </el-button>
    </template>
    
    <template v-if="status === ReceiptStatus.PENDING_SIGN">
      <el-button
        v-if="canExceptionReturn"
        type="danger"
        :icon="Close"
        @click="$emit('exception-return')"
      >
        异常回传
      </el-button>
      <el-button
        v-if="canSignComplete"
        type="success"
        :icon="Check"
        @click="$emit('sign-complete')"
      >
        签收完成
      </el-button>
    </template>
    
    <template v-if="status === ReceiptStatus.EXCEPTION_RETURN">
      <el-button
        v-if="canResubmit"
        type="primary"
        :icon="RefreshRight"
        @click="$emit('resubmit')"
      >
        补正重提
      </el-button>
    </template>
    
    <template v-if="status === ReceiptStatus.SIGN_COMPLETED">
      <el-button
        v-if="canArchive"
        type="primary"
        :icon="FolderChecked"
        @click="$emit('archive')"
      >
        归档确认
      </el-button>
    </template>
    
    <el-button
      type="warning"
      plain
      :icon="ChatDotRound"
      @click="$emit('add-note')"
    >
      添加审计备注
    </el-button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Promotion, Close, Check, RefreshRight, FolderChecked, ChatDotRound } from '@element-plus/icons-vue'
import { useUserStore } from '@/stores/user'
import { ReceiptStatus, Role } from '@/utils/constants'

const props = defineProps<{
  status: ReceiptStatus
  responsiblePerson?: string
  currentHandler?: string
}>()

defineEmits<{
  (e: 'submit'): void
  (e: 'exception-return'): void
  (e: 'sign-complete'): void
  (e: 'archive'): void
  (e: 'resubmit'): void
  (e: 'add-note'): void
}>()

const userStore = useUserStore()

const isWindowStaff = computed(() => userStore.hasRole(Role.WINDOW_CLERK))
const isApprovalOfficer = computed(() => userStore.hasRole(Role.APPROVAL_OFFICER))
const isHallManager = computed(() => userStore.hasRole(Role.HALL_MANAGER))
const currentUsername = computed(() => userStore.userInfo?.username || '')

const isResponsible = computed(() => props.responsiblePerson === currentUsername)
const isCurrentHandler = computed(() => props.currentHandler === currentUsername)

const canSubmit = computed(() => isWindowStaff.value)
const canExceptionReturn = computed(() => isApprovalOfficer.value || isCurrentHandler.value || isHallManager.value)
const canSignComplete = computed(() => isApprovalOfficer.value || isCurrentHandler.value || isHallManager.value)
const canArchive = computed(() => isHallManager.value)
const canResubmit = computed(() => isWindowStaff.value || isResponsible.value)
</script>

<style lang="scss" scoped>
.action-buttons {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
}
</style>
