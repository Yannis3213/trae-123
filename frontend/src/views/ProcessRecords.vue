<template>
  <div class="process-records-page">
    <div class="page-header">
      <div>
        <div class="page-title">处理记录</div>
        <div class="page-subtitle">完整审计日志，追溯每一条申请的处理流程</div>
      </div>
      <div class="header-actions">
        <el-radio-group v-model="viewMode" size="default">
          <el-radio-button label="list">
            <el-icon><List /></el-icon> 列表模式
          </el-radio-button>
          <el-radio-button label="timeline">
            <el-icon><Clock /></el-icon> 时间轴
          </el-radio-button>
        </el-radio-group>
        <el-button :icon="Download" plain @click="handleExport">导出</el-button>
      </div>
    </div>

    <div class="filter-card card-shadow mb-16">
      <el-form :inline="true" :model="filters" class="filter-form">
        <el-form-item label="操作类型">
          <el-select v-model="filters.actionType" placeholder="全部" clearable style="width: 150px">
            <el-option label="创建申请" value="create" />
            <el-option label="修改状态" value="status" />
            <el-option label="核验" value="verify" />
            <el-option label="归档" value="archive" />
            <el-option label="驳回" value="reject" />
            <el-option label="上传凭证" value="upload" />
          </el-select>
        </el-form-item>
        <el-form-item label="操作人">
          <el-select v-model="filters.operator" placeholder="全部" clearable style="width: 140px">
            <el-option
              v-for="op in operatorOptions"
              :key="op.value"
              :label="op.label"
              :value="op.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="时间范围">
          <el-date-picker
            v-model="filters.dateRange"
            type="daterange"
            range-separator="至"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            value-format="YYYY-MM-DD"
            style="width: 280px"
          />
        </el-form-item>
        <el-form-item label="关键词">
          <el-input
            v-model="filters.keyword"
            placeholder="搜索申请编号/学生"
            clearable
            style="width: 200px"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="handleSearch">搜索</el-button>
          <el-button @click="handleReset">重置</el-button>
        </el-form-item>
      </el-form>
    </div>

    <div v-if="viewMode === 'list'" class="table-card card-shadow">
      <el-table
        v-loading="loading"
        :data="filteredRecords"
        style="width: 100%"
        :header-cell-style="{ background: '#fafafa' }"
        stripe
      >
        <el-table-column label="序号" type="index" width="70" align="center" />
        <el-table-column label="时间" width="180" prop="time" sortable />
        <el-table-column label="申请编号" width="140">
          <template #default="{ row }">
            <el-link type="primary" :underline="false" @click="goToDetail(row)">
              {{ row.applicationId }}
            </el-link>
          </template>
        </el-table-column>
        <el-table-column label="学生" width="120" prop="studentName" />
        <el-table-column label="操作类型" width="120">
          <template #default="{ row }">
            <el-tag :type="getActionTagType(row.actionType)" effect="light" round size="small">
              {{ getActionLabel(row.actionType) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作说明">
          <template #default="{ row }">
            <div class="action-content">
              <span>{{ row.content }}</span>
              <el-tag v-if="row.statusBefore !== row.statusAfter" size="small" effect="plain">
                {{ getStatusLabel(row.statusBefore) }}
                <el-icon><ArrowRight /></el-icon>
                {{ getStatusLabel(row.statusAfter) }}
              </el-tag>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="操作人" width="110">
          <template #default="{ row }">
            <div class="operator-cell">
              <el-avatar :size="24" :style="{ background: getAvatarColor(row.operator) }">
                {{ row.operator.charAt(0) }}
              </el-avatar>
              <span>{{ row.operator }}</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="IP地址" width="130" prop="ip" />
        <el-table-column label="操作" width="100" fixed="right">
          <template #default="{ row }">
            <el-button type="primary" link size="small" @click="showDetail(row)">
              详情
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="pagination-wrap">
        <el-pagination
          v-model:current-page="pagination.page"
          v-model:page-size="pagination.pageSize"
          :page-sizes="[20, 50, 100]"
          :total="totalCount"
          layout="total, sizes, prev, pager, next, jumper"
          background
        />
      </div>
    </div>

    <div v-else class="timeline-card card-shadow">
      <el-timeline class="audit-timeline">
        <el-timeline-item
          v-for="(record, idx) in filteredRecords"
          :key="idx"
          :timestamp="record.time"
          placement="top"
          :type="getTimelineType(record.actionType)"
          :icon="getTimelineIcon(record.actionType)"
          size="large"
        >
          <el-card shadow="hover" class="timeline-card-item" @click="goToDetail(record)">
            <div class="timeline-header">
              <el-tag
                :type="getActionTagType(record.actionType)"
                effect="dark"
                round
                size="small"
              >
                {{ getActionLabel(record.actionType) }}
              </el-tag>
              <span class="timeline-app-id">{{ record.applicationId }}</span>
              <span class="timeline-student">{{ record.studentName }}</span>
            </div>
            <div class="timeline-body">
              <p>{{ record.content }}</p>
              <div v-if="record.remark" class="timeline-remark">
                <b>备注：</b>{{ record.remark }}
              </div>
            </div>
            <div class="timeline-footer">
              <div class="footer-left">
                <el-avatar :size="22" :style="{ background: getAvatarColor(record.operator) }">
                  {{ record.operator.charAt(0) }}
                </el-avatar>
                <span>{{ record.operator }}</span>
                <span class="dot-divider">·</span>
                <span>IP: {{ record.ip }}</span>
              </div>
              <el-link type="primary" :underline="false" @click.stop="showDetail(record)">
                查看详情 <el-icon><ArrowRight /></el-icon>
              </el-link>
            </div>
          </el-card>
        </el-timeline-item>
      </el-timeline>

      <div class="pagination-wrap">
        <el-pagination
          v-model:current-page="pagination.page"
          v-model:page-size="pagination.pageSize"
          :page-sizes="[20, 50, 100]"
          :total="totalCount"
          layout="total, sizes, prev, pager, next, jumper"
          background
        />
      </div>
    </div>

    <el-dialog v-model="detailVisible" title="操作详情" width="600px" destroy-on-close>
      <el-descriptions :column="2" border v-if="currentRecord">
        <el-descriptions-item label="操作时间">{{ currentRecord.time }}</el-descriptions-item>
        <el-descriptions-item label="操作类型">
          {{ getActionLabel(currentRecord.actionType) }}
        </el-descriptions-item>
        <el-descriptions-item label="申请编号" :span="2">
          <el-link type="primary" @click="goToDetail(currentRecord)">
            {{ currentRecord.applicationId }}
          </el-link>
        </el-descriptions-item>
        <el-descriptions-item label="学生姓名">{{ currentRecord.studentName }}</el-descriptions-item>
        <el-descriptions-item label="操作人">{{ currentRecord.operator }}</el-descriptions-item>
        <el-descriptions-item label="IP地址">{{ currentRecord.ip }}</el-descriptions-item>
        <el-descriptions-item label="浏览器">{{ currentRecord.browser || 'Chrome 120' }}</el-descriptions-item>
        <el-descriptions-item label="操作内容" :span="2">
          {{ currentRecord.content }}
        </el-descriptions-item>
        <el-descriptions-item
          v-if="currentRecord.statusBefore !== currentRecord.statusAfter"
          label="状态变更"
          :span="2"
        >
          <el-tag size="small">{{ getStatusLabel(currentRecord.statusBefore) }}</el-tag>
          <el-icon style="margin: 0 8px;"><ArrowRight /></el-icon>
          <el-tag type="success" size="small">{{ getStatusLabel(currentRecord.statusAfter) }}</el-tag>
        </el-descriptions-item>
        <el-descriptions-item v-if="currentRecord.remark" label="备注" :span="2">
          <div style="background: #f5f7fa; padding: 10px; border-radius: 4px;">
            {{ currentRecord.remark }}
          </div>
        </el-descriptions-item>
      </el-descriptions>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import {
  List,
  Clock,
  Download,
  ArrowRight,
  Edit,
  CircleCheck,
  Collection,
  CircleClose,
  Upload,
  RefreshRight
} from '@element-plus/icons-vue'
import { getProcessRecords, getAuditLogs } from '@/api/process'
import { getUserList } from '@/api/users'
import { getApplicationList } from '@/api/applications'
import { APPLICATION_STATUS, STATUS_LABELS } from '@/stores/application'

const router = useRouter()

const viewMode = ref('list')
const loading = ref(false)
const detailVisible = ref(false)
const currentRecord = ref(null)
const pagination = reactive({ page: 1, pageSize: 20 })
const operatorOptions = ref([])
const allRecords = ref([])
const totalCount = ref(0)

const filters = reactive({
  actionType: '',
  operator: '',
  dateRange: [],
  keyword: ''
})

const fetchRecords = async () => {
  loading.value = true
  try {
    const [recordsRes, auditRes, usersRes, appsRes] = await Promise.all([
      getProcessRecords({ page: pagination.page, pageSize: pagination.pageSize }),
      getAuditLogs({ page: 1, pageSize: 500 }),
      getUserList().catch(() => ({list: []})),
      getApplicationList({ pageSize: 500 }).catch(() => ({list: []}))
    ])
    const list = recordsRes?.data?.list || recordsRes?.list || recordsRes || []
    const apps = appsRes?.data?.list || appsRes?.list || appsRes || []
    const users = usersRes?.data?.list || usersRes?.list || usersRes || []
    allRecords.value = list.map(r => {
      const app = apps.find(a => a.id === r.applicationId) || {}
      const op = users.find(u => u.id === r.operatorId) || {}
      return {
        id: r.id,
        time: String(r.createdAt || '').slice(0,16).replace('T',' '),
        applicationId: app.code || r.applicationId,
        applicationRawId: r.applicationId,
        studentName: app.studentName || '-',
        actionType: r.action || (r.fromStatus && r.toStatus ? 'status' : r.actionType || 'create'),
        content: r.remark || r.evidence || r.content || '-',
        statusBefore: r.fromStatus, statusAfter: r.toStatus,
        operator: op.name || op.username || '-',
        operatorRawId: r.operatorId,
        ip: r.ip || '-',
        remark: r.remark || ''
      }
    })
    totalCount.value = (recordsRes?.data?.total || recordsRes?.total || allRecords.value.length)
  } catch (e) {
    console.error('获取处理记录失败', e)
    allRecords.value = []
    totalCount.value = 0
  } finally {
    loading.value = false
  }
}

const fetchOperators = async () => {
  try {
    const res = await getUserList()
    const list = res?.data?.list || res?.list || res || []
    operatorOptions.value = list.map(u => ({ value: u.id, label: u.name || u.username }))
  } catch (e) {
    operatorOptions.value = []
  }
}

const filteredRecords = computed(() => {
  let list = [...allRecords.value]
  if (filters.actionType) {
    list = list.filter(r => r.actionType === filters.actionType)
  }
  if (filters.operator) {
    list = list.filter(r => r.operatorRawId == filters.operator || r.operator.includes(filters.operator))
  }
  if (filters.keyword) {
    const kw = filters.keyword.toLowerCase()
    list = list.filter(r =>
      String(r.applicationId || '').toLowerCase().includes(kw) ||
      String(r.studentName || '').toLowerCase().includes(kw)
    )
  }
  return list
})

const avatarColors = ['#409eff', '#67c23a', '#e6a23c', '#f56c6c', '#909399', '#8e44ad']

const getAvatarColor = (name) => {
  let hash = 0
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash)
  return avatarColors[Math.abs(hash) % avatarColors.length]
}

const getActionLabel = (type) => {
  const map = {
    create: '创建申请', status: '修改状态', verify: '核验',
    archive: '归档', reject: '驳回', upload: '上传凭证'
  }
  return map[type] || type
}

const getActionTagType = (type) => {
  const map = {
    create: 'primary', status: 'warning', verify: 'success',
    archive: 'success', reject: 'danger', upload: 'info'
  }
  return map[type] || 'info'
}

const getTimelineType = (type) => {
  const map = {
    create: 'primary', status: 'warning', verify: 'success',
    archive: 'success', reject: 'danger', upload: 'info'
  }
  return map[type] || 'info'
}

const getTimelineIcon = (type) => {
  const map = {
    create: Edit, status: RefreshRight, verify: CircleCheck,
    archive: Collection, reject: CircleClose, upload: Upload
  }
  return map[type] || Edit
}

const getStatusLabel = (status) => STATUS_LABELS[status] || '-'

const handleSearch = () => {
  pagination.page = 1
  fetchRecords()
}

const handleReset = () => {
  filters.actionType = ''
  filters.operator = ''
  filters.dateRange = []
  filters.keyword = ''
  pagination.page = 1
  fetchRecords()
}

const handleExport = () => {
  ElMessage.success('正在导出处理记录...')
}

const goToDetail = (row) => {
  router.push(`/applications/${row.applicationRawId || row.applicationId}`)
}

const showDetail = (row) => {
  currentRecord.value = row
  detailVisible.value = true
}

watch(() => pagination.page, () => fetchRecords())
watch(() => pagination.pageSize, () => { pagination.page = 1; fetchRecords() })

onMounted(() => {
  fetchRecords()
  fetchOperators()
})
</script>

<style scoped lang="scss">
.process-records-page {
  .header-actions {
    display: flex;
    gap: 12px;
    align-items: center;
  }

  .filter-card {
    background: #fff;
    border-radius: 8px;
    padding: 16px 20px;

    .filter-form {
      margin: 0;
      :deep(.el-form-item) {
        margin-bottom: 0;
        margin-right: 16px;
      }
    }
  }

  .table-card {
    background: #fff;
    border-radius: 8px;
    padding: 16px;

    .action-content {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .operator-cell {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .pagination-wrap {
      display: flex;
      justify-content: flex-end;
      padding-top: 20px;
    }
  }

  .timeline-card {
    background: #fff;
    border-radius: 8px;
    padding: 30px 40px;

    .audit-timeline {
      :deep(.el-timeline-item__tail) {
        border-left: 2px dashed #e4e7ed;
      }

      :deep(.el-timeline-item__wrapper) {
        padding-left: 20px;
      }

      .timeline-card-item {
        cursor: pointer;
        border: 1px solid #ebeef5;
        transition: all 0.3s;

        &:hover {
          border-color: #409eff;
          box-shadow: 0 4px 12px rgba(64, 158, 255, 0.1);
        }

        :deep(.el-card__body) {
          padding: 16px 20px;
        }

        .timeline-header {
          display: flex;
          align-items: center;
          gap: 12px;
          margin-bottom: 12px;

          .timeline-app-id {
            font-family: 'SF Mono', Consolas, monospace;
            color: #409eff;
            font-weight: 500;
          }

          .timeline-student {
            color: #606266;
            font-size: 13px;
            margin-left: auto;
          }
        }

        .timeline-body {
          color: #606266;
          line-height: 1.6;
          margin-bottom: 12px;

          .timeline-remark {
            margin-top: 10px;
            padding: 10px 14px;
            background: #fff7e6;
            border-left: 3px solid #e6a23c;
            border-radius: 4px;
            color: #8b5a00;
            font-size: 13px;
          }
        }

        .timeline-footer {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding-top: 12px;
          border-top: 1px dashed #ebeef5;
          font-size: 13px;
          color: #909399;

          .footer-left {
            display: flex;
            align-items: center;
            gap: 8px;

            .dot-divider {
              margin: 0 2px;
              color: #dcdfe6;
            }
          }
        }
      }
    }

    .pagination-wrap {
      display: flex;
      justify-content: flex-end;
      padding-top: 20px;
    }
  }
}
</style>
