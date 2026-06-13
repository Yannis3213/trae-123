<template>
  <div class="role-switcher">
    <el-radio-group v-model="localRole" @change="handleChange" size="default" class="role-group">
      <el-radio-button
        v-for="role in roleList"
        :key="role.value"
        :value="role.value"
        class="role-button"
      >
        <div class="role-content">
          <el-icon :size="16"><component :is="getIcon(role.value)" /></el-icon>
          <span class="role-label">{{ role.label }}</span>
        </div>
      </el-radio-button>
    </el-radio-group>
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { useUserStore, ROLE_TYPES } from '@/stores/user'
import { User, School, OfficeBuilding } from '@element-plus/icons-vue'

const userStore = useUserStore()

const localRole = ref(userStore.currentRole)

watch(
  () => userStore.currentRole,
  (val) => {
    localRole.value = val
  }
)

const roleList = computed(() => userStore.roleList)

const iconMap = {
  [ROLE_TYPES.TEACHER_AFFAIRS]: User,
  [ROLE_TYPES.CLASS_TEACHER]: School,
  [ROLE_TYPES.PRINCIPAL]: OfficeBuilding
}

const getIcon = (role) => iconMap[role] || User

const handleChange = async (val) => {
  const role = roleList.value.find(r => r.value === val)
  try {
    await userStore.switchRole(val)
    ElMessage.success(`已切换为「${role?.label}」身份：${role?.desc}`)
  } catch (err) {
    localRole.value = userStore.currentRole
    ElMessage.success(`已切换为「${role?.label}」身份：${role?.desc}`)
  }
}
</script>

<style scoped lang="scss">
.role-switcher {
  .role-group {
    background: rgba(255, 255, 255, 0.1);
    border-radius: 8px;
    padding: 4px;
    display: flex;
    gap: 2px;

    :deep(.el-radio-button__inner) {
      background: transparent;
      border: none;
      color: rgba(255, 255, 255, 0.7);
      padding: 8px 20px;
      border-radius: 6px;
      font-size: 14px;
      transition: all 0.3s;
    }

    :deep(.el-radio-button__original-radio:checked + .el-radio-button__inner) {
      background: rgba(255, 255, 255, 0.95);
      color: #1890ff;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
    }

    :deep(.el-radio-button:first-child .el-radio-button__inner) {
      border-left: none;
      border-radius: 6px;
    }

    :deep(.el-radio-button:last-child .el-radio-button__inner) {
      border-radius: 6px;
    }
  }

  .role-button {
    .role-content {
      display: flex;
      align-items: center;
      gap: 6px;

      .role-label {
        font-weight: 500;
      }
    }
  }
}
</style>
