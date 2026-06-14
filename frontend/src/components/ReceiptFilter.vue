<template>
  <el-card class="receipt-filter" shadow="never">
    <el-form :model="filters" :inline="true" label-width="90px" size="default">
      <el-form-item label="关键字">
        <el-input
          v-model="filters.keyword"
          placeholder="领取单号/证照名称/领取人姓名/身份证号"
          clearable
          style="width: 280px"
          @keyup.enter="handleSearch"
        >
          <template #prefix><el-icon><Search /></el-icon></template>
        </el-input>
      </el-form-item>
      
      <el-form-item label="状态">
        <el-select v-model="filters.status" placeholder="全部" clearable style="width: 140px">
          <el-option v-for="(item, key) in StatusMap" :key="key" :label="item.label" :value="key" />
        </el-select>
      </el-form-item>
      
      <el-form-item label="优先级">
        <el-select v-model="filters.priority" placeholder="全部" clearable style="width: 120px">
          <el-option v-for="(item, key) in PriorityMap" :key="key" :label="item.label" :value="key" />
        </el-select>
      </el-form-item>
      
      <el-form-item label="异常标签">
        <el-select v-model="filters.exceptionTag" placeholder="全部" clearable style="width: 140px">
          <el-option v-for="(item, key) in ExceptionTagMap" :key="key" :label="item.label" :value="key" />
        </el-select>
      </el-form-item>
      
      <el-form-item label="截止时间">
        <el-date-picker
          v-model="deadlineRange"
          type="daterange"
          range-separator="至"
          start-placeholder="开始日期"
          end-placeholder="结束日期"
          value-format="YYYY-MM-DD"
          style="width: 260px"
        />
      </el-form-item>
      
      <el-form-item label="责任人">
        <el-input v-model="filters.responsiblePerson" placeholder="请输入" clearable style="width: 140px" />
      </el-form-item>
      
      <el-form-item label="处理人">
        <el-input v-model="filters.currentHandler" placeholder="请输入" clearable style="width: 140px" />
      </el-form-item>
      
      <el-form-item label="批次号">
        <el-input v-model="filters.batchNo" placeholder="请输入" clearable style="width: 160px" />
      </el-form-item>
      
      <el-form-item>
        <el-button type="primary" @click="handleSearch">
          <el-icon><Search /></el-icon>
          查询
        </el-button>
        <el-button @click="handleReset">
          <el-icon><Refresh /></el-icon>
          重置
        </el-button>
      </el-form-item>
    </el-form>
  </el-card>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useReceiptStore } from '@/stores/receipt'
import { StatusMap, PriorityMap, ExceptionTagMap } from '@/utils/constants'

const emit = defineEmits<{
  (e: 'search'): void
  (e: 'reset'): void
}>()

const receiptStore = useReceiptStore()
const filters = receiptStore.filters

const deadlineRange = ref<[string, string] | null>(null)

watch(deadlineRange, (val) => {
  if (val && val.length === 2) {
    filters.deadlineStart = val[0]
    filters.deadlineEnd = val[1]
  } else {
    filters.deadlineStart = ''
    filters.deadlineEnd = ''
  }
}, { immediate: true })

function handleSearch() {
  filters.page = 1
  emit('search')
}

function handleReset() {
  receiptStore.resetFilters()
  deadlineRange.value = null
  emit('reset')
}
</script>

<style lang="scss" scoped>
.receipt-filter {
  margin-bottom: 16px;
  
  :deep(.el-form-item) {
    margin-bottom: 16px;
  }
}
</style>
