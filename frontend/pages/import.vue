<template>
  <div class="import-page">
    <el-card shadow="never" class="entry-card">
      <div class="entry-inner">
        <div class="entry-icon">
          <el-icon :size="36"><UploadFilled /></el-icon>
        </div>
        <div class="entry-content">
          <h2 class="entry-title">畜牧养殖场 - 批量导入出栏申请单入口</h2>
          <p class="entry-desc">支持通过 Excel 模板批量导入出栏申请单数据，系统将自动校验并创建申请单。</p>
        </div>
      </div>
      <el-alert
        type="error"
        :closable="false"
        show-icon
        class="warn-alert"
        title="操作说明"
      >
        <template #default>
          <ol class="warn-list">
            <li>请先下载标准导入模板，按照模板格式填写数据，请勿修改表头顺序和名称。</li>
            <li>申请单号若为空，系统将自动生成；若填写请确保唯一，重复将导致该条记录导入失败。</li>
            <li>数量、总重量须为正数值；计划出栏日期格式为 YYYY-MM-DD。</li>
            <li>单次导入最多支持 500 条记录，超过请分批次处理。</li>
            <li>导入成功后可在「导入结果查询」中查看完整记录，失败的记录可修正后重新导入。</li>
          </ol>
        </template>
      </el-alert>
    </el-card>

    <el-card shadow="never" class="action-card">
      <div class="action-header">
        <div class="action-title">
          <el-icon><Download /></el-icon>
          <span>第一步：下载并填写导入模板</span>
        </div>
        <el-button type="primary" :icon="Download" @click="handleDownloadTemplate">
          下载 Excel 模板
        </el-button>
      </div>

      <el-divider />

      <div class="action-header">
        <div class="action-title">
          <el-icon><Upload /></el-icon>
          <span>第二步：上传填写好的 Excel 文件</span>
        </div>
      </div>

      <el-upload
        class="upload-area"
        drag
        action="#"
        :auto-upload="true"
        :show-file-list="false"
        :http-request="handleUpload"
        accept=".xlsx,.xls"
        name="file"
        :disabled="uploading"
      >
        <el-icon class="upload-icon" :size="52">
          <UploadFilled />
        </el-icon>
        <div class="el-upload__text">
          将 Excel 文件拖到此处，或 <em>点击上传</em>
        </div>
        <template #tip>
          <div class="upload-tip">
            仅支持 .xlsx / .xls 格式，文件大小不超过 10MB
          </div>
        </template>
      </el-upload>

      <div v-if="uploading" class="uploading-progress">
        <el-progress :percentage="uploadPercent" status="success" :stroke-width="8" />
        <span class="uploading-text">正在解析并导入数据，请稍候...</span>
      </div>
    </el-card>

    <transition name="fade">
      <el-card v-if="batchResult" shadow="never" class="result-card">
        <div class="result-header">
          <div class="result-title">
            <el-icon v-if="batchResult.status === ImportRecordStatus.SUCCESS" color="#67c23a" :size="22">
              <CircleCheckFilled />
            </el-icon>
            <el-icon v-else-if="batchResult.status === ImportRecordStatus.FAILED" color="#f56c6c" :size="22">
              <CircleCloseFilled />
            </el-icon>
            <el-icon v-else color="#e6a23c" :size="22">
              <WarningFilled />
            </el-icon>
            <span>导入批次概览</span>
          </div>
          <el-tag :type="statusTagType(batchResult.status)" effect="dark" size="default">
            {{ ImportStatusDisplayMap[batchResult.status] }}
          </el-tag>
        </div>

        <el-row :gutter="16" class="result-stats">
          <el-col :span="8">
            <div class="stat-box">
              <div class="stat-label">批次号</div>
              <div class="stat-value batch-no">{{ batchResult.batchNo }}</div>
            </div>
          </el-col>
          <el-col :span="8">
            <div class="stat-box">
              <div class="stat-label">文件名</div>
              <div class="stat-value file-name" :title="batchResult.fileName || ''">
                {{ batchResult.fileName || '-' }}
              </div>
            </div>
          </el-col>
          <el-col :span="8">
            <div class="stat-box">
              <div class="stat-label">导入人 / 时间</div>
              <div class="stat-value small">
                {{ batchResult.importedByName || '-' }} / {{ formatDate(batchResult.createdAt) }}
              </div>
            </div>
          </el-col>
          <el-col :span="8">
            <div class="stat-box stat-total-box">
              <div class="stat-label">总记录数</div>
              <div class="stat-value big">{{ batchResult.totalCount }}</div>
            </div>
          </el-col>
          <el-col :span="8">
            <div class="stat-box stat-success-box">
              <div class="stat-label">成功数</div>
              <div class="stat-value big success">{{ batchResult.successCount }}</div>
            </div>
          </el-col>
          <el-col :span="8">
            <div class="stat-box stat-failed-box">
              <div class="stat-label">失败数</div>
              <div class="stat-value big danger">{{ batchResult.failedCount }}</div>
            </div>
          </el-col>
        </el-row>

        <el-alert
          v-if="batchResult.status === ImportRecordStatus.PARTIAL"
          type="warning"
          :closable="false"
          show-icon
          class="partial-tip"
          title="部分成功说明"
        >
          <p>本次导入为「部分成功」场景：</p>
          <ul class="tip-list">
            <li>成功的记录已自动创建为申请单，状态为「已导入」，饲养员可直接进行补正和提交。</li>
            <li>失败的记录请参照下方失败列表修正数据后，可将失败行单独整理为新文件重新导入。</li>
            <li>也可直接前往申请单详情页，对有问题的申请单进行手工补正。</li>
          </ul>
        </el-alert>

        <div v-if="topFailedRecords.length > 0" class="failed-section">
          <div class="section-title">
            <el-icon color="#f56c6c"><Warning /></el-icon>
            <span>失败记录预览（前 {{ topFailedRecords.length }} 条）</span>
          </div>
          <el-table :data="topFailedRecords" stripe border size="default" class="failed-table">
            <el-table-column prop="rowIndex" label="行号" width="80" align="center" />
            <el-table-column label="行数据">
              <template #default="{ row }">
                <div class="row-data-cell">
                  <span v-if="row.rowData?.applicationNo">单号: {{ row.rowData.applicationNo }} / </span>
                  <span v-if="row.rowData?.farmName">场名: {{ row.rowData.farmName }} / </span>
                  <span v-if="row.rowData?.livestockType">类型: {{ row.rowData.livestockType }} / </span>
                  <span v-if="row.rowData?.quantity" class="muted">数量: {{ row.rowData.quantity }}</span>
                </div>
              </template>
            </el-table-column>
            <el-table-column label="错误原因" min-width="220">
              <template #default="{ row }">
                <el-tag type="danger" effect="light" class="error-tag">
                  {{ row.errorMessage || '未知错误' }}
                </el-tag>
              </template>
            </el-table-column>
          </el-table>
        </div>

        <div class="result-actions">
          <el-button type="primary" :icon="Tickets" @click="goToBatches">
            查看完整导入结果
          </el-button>
          <el-button type="success" :icon="House" @click="goToHome">
            立即去办理
          </el-button>
        </div>
      </el-card>
    </transition>
  </div>
</template>

<script setup lang="ts">
import { ElMessage } from 'element-plus';
import {
  UploadFilled,
  CircleCheckFilled,
  CircleCloseFilled,
  WarningFilled,
  Warning,
  Download,
  Upload,
  Tickets,
  House,
} from '@element-plus/icons-vue';
import * as XLSX from 'xlsx';
import {
  ImportRecordStatus,
  ImportStatusDisplayMap,
  type ImportBatchItem,
  type ImportRecordItem,
} from '../types';

const api = useApi();
const router = useRouter();
const token = useCookie('token');

const uploading = ref(false);
const uploadPercent = ref(0);
const batchResult = ref<ImportBatchItem | null>(null);
const topFailedRecords = ref<ImportRecordItem[]>([]);

const statusTagType = (status: ImportRecordStatus) => {
  if (status === ImportRecordStatus.SUCCESS) return 'success';
  if (status === ImportRecordStatus.FAILED) return 'danger';
  return 'warning';
};

const formatDate = (val: string | null) => {
  if (!val) return '-';
  return val.replace('T', ' ').slice(0, 16);
};

const handleDownloadTemplate = () => {
  const headers = [
    '申请单号',
    '养殖场名称',
    '畜禽类型',
    '数量',
    '总重量',
    '栏舍号',
    '批次号',
    '计划出栏日期',
    '备注',
  ];
  const sampleData = [
    headers,
    [
      'CQ202606001',
      '第一养殖场',
      '生猪',
      50,
      5200.5,
      'A-01',
      'BATCH-2026-06-001',
      '2026-06-30',
      '正常出栏',
    ],
    [
      '',
      '第二养殖场',
      '肉牛',
      20,
      12500,
      'B-03',
      'BATCH-2026-06-002',
      '2026-07-05',
      '',
    ],
  ];

  const ws = XLSX.utils.aoa_to_sheet(sampleData);
  ws['!cols'] = [
    { wch: 18 },
    { wch: 16 },
    { wch: 10 },
    { wch: 10 },
    { wch: 12 },
    { wch: 10 },
    { wch: 22 },
    { wch: 14 },
    { wch: 20 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, '出栏申请单');
  XLSX.writeFile(wb, `出栏申请单导入模板_${Date.now()}.xlsx`);
  ElMessage.success('模板下载成功，请按格式填写后上传');
};

const handleUpload = async (options: any) => {
  const file = options.file as File;
  if (!file) return;

  const validExt = /\.(xlsx|xls)$/i.test(file.name);
  if (!validExt) {
    ElMessage.error('请上传 .xlsx 或 .xls 格式的 Excel 文件');
    return;
  }
  if (file.size > 10 * 1024 * 1024) {
    ElMessage.error('文件大小不能超过 10MB');
    return;
  }

  uploading.value = true;
  uploadPercent.value = 10;

  try {
    const formData = new FormData();
    formData.append('file', file);

    uploadPercent.value = 40;

    const res = await api.upload<any>('/imports/upload', formData);

    uploadPercent.value = 85;

    const batch: ImportBatchItem = res?.batch || res?.data?.batch || res;
    const failedList: ImportRecordItem[] =
      res?.failedRecords || res?.data?.failedRecords || [];

    batchResult.value = batch;
    topFailedRecords.value = (failedList || []).slice(0, 5);

    uploadPercent.value = 100;

    if (batch.status === ImportRecordStatus.SUCCESS) {
      ElMessage.success(`导入成功！共 ${batch.successCount} 条记录`);
    } else if (batch.status === ImportRecordStatus.FAILED) {
      ElMessage.error(`导入失败！${batch.failedCount} 条记录全部失败，请检查数据`);
    } else {
      ElMessage.warning(
        `部分成功：成功 ${batch.successCount} 条，失败 ${batch.failedCount} 条`,
      );
    }
  } catch (err: any) {
    const msg = err?.data?.message || err?.message || '导入失败，请重试';
    ElMessage.error(msg);
  } finally {
    setTimeout(() => {
      uploading.value = false;
      uploadPercent.value = 0;
    }, 500);
  }
};

const goToBatches = () => {
  router.push('/batches');
};

const goToHome = () => {
  router.push('/');
};
</script>

<style scoped>
.import-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.entry-card,
.action-card,
.result-card {
  border-radius: 10px;
}

.entry-inner {
  display: flex;
  align-items: center;
  gap: 18px;
  margin-bottom: 16px;
}

.entry-icon {
  width: 68px;
  height: 68px;
  border-radius: 16px;
  background: linear-gradient(135deg, #ecf5ff, #d9ecff);
  color: #409eff;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.entry-title {
  margin: 0 0 6px;
  font-size: 19px;
  font-weight: 700;
  color: #1f2d3d;
}

.entry-desc {
  margin: 0;
  color: #606266;
  font-size: 13px;
  line-height: 1.6;
}

.warn-alert {
  margin-top: 4px;
}

.warn-list {
  margin: 6px 0 0 18px;
  padding: 0;
  line-height: 1.9;
  font-size: 13px;
}

.action-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.action-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 15px;
  font-weight: 600;
  color: #303133;
}

.upload-area {
  margin-top: 16px;
}

.upload-icon {
  color: #c0c4cc;
  margin-bottom: 10px;
}

.upload-tip {
  color: #909399;
  font-size: 12px;
  margin-top: 6px;
}

.uploading-progress {
  margin-top: 20px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

.uploading-progress :deep(.el-progress) {
  width: 70%;
}

.uploading-text {
  color: #67c23a;
  font-size: 13px;
  font-weight: 500;
}

.result-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 20px;
}

.result-title {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 16px;
  font-weight: 700;
  color: #1f2d3d;
}

.result-stats {
  margin-bottom: 16px;
}

.stat-box {
  background: #fafbfc;
  border-radius: 10px;
  padding: 14px 16px;
  margin-bottom: 12px;
  border: 1px solid #ebeef5;
}

.stat-label {
  color: #909399;
  font-size: 12px;
  margin-bottom: 6px;
}

.stat-value {
  color: #303133;
  font-weight: 600;
  font-size: 14px;
  line-height: 1.4;
}

.stat-value.small {
  font-size: 13px;
  font-weight: 500;
}

.stat-value.big {
  font-size: 26px;
  font-weight: 700;
}

.stat-value.success {
  color: #67c23a;
}

.stat-value.danger {
  color: #f56c6c;
}

.stat-value.batch-no {
  font-family: monospace;
  color: #409eff;
}

.stat-value.file-name {
  color: #606266;
  word-break: break-all;
}

.stat-total-box {
  background: linear-gradient(135deg, #f4f4f5, #e9e9eb);
}

.stat-success-box {
  background: linear-gradient(135deg, #f0f9eb, #e1f3d8);
}

.stat-failed-box {
  background: linear-gradient(135deg, #fef0f0, #fde2e2);
}

.partial-tip {
  margin-bottom: 16px;
}

.tip-list {
  margin: 6px 0 0 18px;
  padding: 0;
  line-height: 1.9;
  font-size: 13px;
  color: #606266;
}

.failed-section {
  margin-top: 10px;
}

.section-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 600;
  color: #303133;
  margin-bottom: 12px;
}

.failed-table {
  margin-bottom: 8px;
}

.row-data-cell {
  font-size: 13px;
  color: #606266;
}

.row-data-cell .muted {
  color: #909399;
}

.error-tag {
  word-break: break-all;
}

.result-actions {
  margin-top: 22px;
  display: flex;
  gap: 12px;
  justify-content: center;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.3s ease, transform 0.3s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}
</style>
