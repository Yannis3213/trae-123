<template>
  <div class="filter-bar card-shadow">
    <el-form :inline="true" :model="form" class="filter-form">
      <el-form-item label="关键词">
        <el-input
          v-model="form.keyword"
          placeholder="搜索编号/学生/课程"
          clearable
          :prefix-icon="Search"
          style="width: 220px"
          @keyup.enter="handleSearch"
        />
      </el-form-item>

      <el-form-item label="班主任" v-if="showOwner">
        <el-select v-model="form.assigneeId" placeholder="全部" clearable style="width: 140px">
          <el-option
            v-for="item in ownerOptions"
            :key="item.value"
            :label="item.label"
            :value="item.value"
          />
        </el-select>
      </el-form-item>

      <el-form-item label="优先级" v-if="showPriority">
        <el-select v-model="form.priority" placeholder="全部" clearable style="width: 120px">
          <el-option label="高" value="high" />
          <el-option label="中" value="medium" />
          <el-option label="低" value="low" />
        </el-select>
      </el-form-item>

      <el-form-item label="状态" v-if="showStatus">
        <el-select v-model="form.status" placeholder="全部" clearable style="width: 140px">
          <el-option
            v-for="(label, value) in statusOptions"
            :key="value"
            :label="label"
            :value="value"
          />
        </el-select>
      </el-form-item>

      <el-form-item label="截止时间" v-if="showDeadline">
        <el-date-picker
          v-model="form.deadlineRange"
          type="daterange"
          range-separator="至"
          start-placeholder="开始日期"
          end-placeholder="结束日期"
          value-format="YYYY-MM-DD"
          style="width: 260px"
        />
      </el-form-item>

      <el-form-item>
        <el-button type="primary" :icon="Search" @click="handleSearch">搜索</el-button>
        <el-button :icon="Refresh" @click="handleReset">重置</el-button>
      </el-form-item>
    </el-form>

    <div class="filter-actions" v-if="$slots.actions">
      <slot name="actions" />
    </div>
  </div>
</template>

<script setup>
import { reactive, watch } from 'vue'
import { Search, Refresh } from '@element-plus/icons-vue'
import { STATUS_LABELS } from '@/stores/application'

const props = defineProps({
  showOwner: { type: Boolean, default: true },
  showPriority: { type: Boolean, default: true },
  showStatus: { type: Boolean, default: true },
  showDeadline: { type: Boolean, default: true },
  initialFilters: { type: Object, default: () => ({}) },
  ownerOptions: {
    type: Array,
    default: () => [
      { value: '张老师', label: '张老师' },
      { value: '李老师', label: '李老师' },
      { value: '王老师', label: '王老师' },
      { value: '赵老师', label: '赵老师' }
    ]
  }
})

const emit = defineEmits(['search', 'reset', 'update:filters'])

const statusOptions = STATUS_LABELS

const form = reactive({
  keyword: '',
  assigneeId: '',
  priority: '',
  status: '',
  deadlineRange: [],
  ...props.initialFilters
})

const handleSearch = () => {
  emit('search', { ...form })
  emit('update:filters', { ...form })
}

const handleReset = () => {
  Object.keys(form).forEach(key => {
    if (Array.isArray(form[key])) {
      form[key] = []
    } else {
      form[key] = ''
    }
  })
  emit('reset')
  emit('update:filters', { ...form })
}

watch(
  () => props.initialFilters,
  (val) => {
    if (val) {
      Object.assign(form, val)
    }
  },
  { deep: true }
)
</script>

<style scoped lang="scss">
.filter-bar {
  background: #fff;
  border-radius: 8px;
  padding: 16px 20px;
  margin-bottom: 16px;
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  flex-wrap: wrap;
  gap: 16px;

  .filter-form {
    flex: 1;
    min-width: 0;
    margin: 0;

    :deep(.el-form-item) {
      margin-bottom: 0;
      margin-right: 16px;
    }
  }

  .filter-actions {
    display: flex;
    gap: 8px;
    padding-top: 2px;
  }
}
</style>
