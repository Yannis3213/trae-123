<template>
  <div class="evidence-upload">
    <div class="upload-header flex-between mb-16">
      <h4 class="section-title">
        <el-icon><FolderOpened /></el-icon>
        <span>凭证上传</span>
        <el-tag size="small" type="info" class="count-tag">
          已上传 {{ fileList.length }} 个
        </el-tag>
      </h4>
      <el-upload
        :show-file-list="false"
        :before-upload="handleBeforeUpload"
        :http-request="handleUpload"
        :disabled="!editable"
        accept=".jpg,.jpeg,.png,.pdf,.doc,.docx"
        multiple
      >
        <el-button type="primary" :icon="Upload" :disabled="!editable">
          上传凭证
        </el-button>
      </el-upload>
    </div>

    <el-empty
      v-if="!fileList.length"
      description="暂无凭证文件"
      :image-size="80"
      class="empty-upload"
    >
      <template #image>
        <el-icon :size="60" color="#c0c4cc"><FolderOpened /></el-icon>
      </template>
      <el-button v-if="editable" type="primary" :icon="Upload">立即上传</el-button>
    </el-empty>

    <div v-else class="file-list">
      <div
        v-for="(file, index) in fileList"
        :key="file.uid || index"
        class="file-item card-shadow"
      >
        <div class="file-icon-wrap" :class="getIconClass(file.type)">
          <el-icon :size="28"><component :is="getFileIcon(file.type)" /></el-icon>
        </div>
        <div class="file-info">
          <div class="file-name text-ellipsis" :title="file.name">{{ file.name }}</div>
          <div class="file-meta">
            <span>{{ formatSize(file.size) }}</span>
            <span class="divider">|</span>
            <span>{{ file.uploadTime || '刚刚' }}</span>
            <span class="divider">|</span>
            <span class="uploader">{{ file.uploader || '当前用户' }}</span>
          </div>
        </div>
        <div class="file-actions">
          <el-button type="primary" link :icon="View" @click="handlePreview(file)">
            预览
          </el-button>
          <el-button type="primary" link :icon="Download" @click="handleDownload(file)">
            下载
          </el-button>
          <el-button
            v-if="editable"
            type="danger"
            link
            :icon="Delete"
            @click="handleRemove(index)"
          >
            删除
          </el-button>
        </div>
      </div>
    </div>

    <el-dialog v-model="previewVisible" title="文件预览" width="720px" destroy-on-close>
      <div class="preview-content">
        <div v-if="isImage(previewFile?.type)" class="image-preview">
          <el-image :src="previewFile?.url || previewFile?.preview" fit="contain" style="width: 100%" />
        </div>
        <div v-else class="doc-preview">
          <el-empty description="该文件类型暂不支持在线预览，请下载后查看">
            <template #image>
              <el-icon :size="60" color="#c0c4cc"><Document /></el-icon>
            </template>
            <el-button type="primary" :icon="Download" @click="handleDownload(previewFile)">
              下载文件
            </el-button>
          </el-empty>
        </div>
      </div>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import dayjs from 'dayjs'
import {
  FolderOpened,
  Upload,
  View,
  Download,
  Delete,
  Document,
  PictureFilled,
  Files
} from '@element-plus/icons-vue'

const props = defineProps({
  modelValue: {
    type: Array,
    default: () => []
  },
  editable: {
    type: Boolean,
    default: true
  },
  maxSize: {
    type: Number,
    default: 10
  }
})

const emit = defineEmits(['update:modelValue', 'change'])

const fileList = ref([...props.modelValue])
const previewVisible = ref(false)
const previewFile = ref(null)

const imageTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp']
const docTypes = ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']

const isImage = (type) => imageTypes.includes(type)

const getIconClass = (type) => {
  if (imageTypes.includes(type)) return 'icon-image'
  if (docTypes.includes(type)) return 'icon-doc'
  return 'icon-default'
}

const getFileIcon = (type) => {
  if (imageTypes.includes(type)) return PictureFilled
  if (docTypes.includes(type)) return Document
  return Files
}

const formatSize = (bytes) => {
  if (!bytes) return '未知大小'
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
  return (bytes / 1024 / 1024).toFixed(2) + ' MB'
}

const handleBeforeUpload = (file) => {
  const maxSize = props.maxSize * 1024 * 1024
  if (file.size > maxSize) {
    ElMessage.error(`文件大小不能超过 ${props.maxSize}MB`)
    return false
  }
  return true
}

const handleUpload = ({ file }) => {
  const reader = new FileReader()
  reader.readAsDataURL(file)
  reader.onload = (e) => {
    const newFile = {
      uid: Date.now(),
      name: file.name,
      type: file.type,
      size: file.size,
      preview: e.target.result,
      uploadTime: dayjs().format('YYYY-MM-DD HH:mm'),
      uploader: '当前用户'
    }
    fileList.value.push(newFile)
    emit('update:modelValue', [...fileList.value])
    emit('change', [...fileList.value])
    ElMessage.success('上传成功')
  }
}

const handlePreview = (file) => {
  previewFile.value = file
  previewVisible.value = true
}

const handleDownload = (file) => {
  ElMessage.info(`下载功能：${file.name}`)
}

const handleRemove = (index) => {
  ElMessageBox.confirm(`确定删除文件「${fileList.value[index]?.name}」？`, '删除确认', {
    type: 'warning',
    confirmButtonText: '删除',
    cancelButtonText: '取消'
  }).then(() => {
    fileList.value.splice(index, 1)
    emit('update:modelValue', [...fileList.value])
    emit('change', [...fileList.value])
    ElMessage.success('已删除')
  }).catch(() => {})
}
</script>

<style scoped lang="scss">
.evidence-upload {
  .upload-header {
    .section-title {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 15px;
      font-weight: 600;
      color: #303133;

      .count-tag {
        margin-left: 4px;
      }
    }
  }

  .empty-upload {
    padding: 40px 0;
  }

  .file-list {
    display: flex;
    flex-direction: column;
    gap: 12px;

    .file-item {
      display: flex;
      align-items: center;
      gap: 16px;
      padding: 14px 18px;
      background: #fff;
      border-radius: 8px;
      transition: all 0.2s;

      &:hover {
        background: #f9fafb;
      }

      .file-icon-wrap {
        width: 56px;
        height: 56px;
        border-radius: 10px;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;

        &.icon-image {
          background: linear-gradient(135deg, #bae7ff 0%, #91d5ff 100%);
          color: #096dd9;
        }

        &.icon-doc {
          background: linear-gradient(135deg, #ffd8bf 0%, #ffbb96 100%);
          color: #d46b08;
        }

        &.icon-default {
          background: linear-gradient(135deg, #d9d9d9 0%, #bfbfbf 100%);
          color: #595959;
        }
      }

      .file-info {
        flex: 1;
        min-width: 0;

        .file-name {
          font-size: 14px;
          font-weight: 500;
          color: #303133;
          margin-bottom: 4px;
        }

        .file-meta {
          font-size: 12px;
          color: #909399;

          .divider {
            margin: 0 8px;
            color: #dcdfe6;
          }

          .uploader {
            color: #606266;
          }
        }
      }

      .file-actions {
        display: flex;
        gap: 4px;
        flex-shrink: 0;
      }
    }
  }

  .preview-content {
    min-height: 400px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: #f5f7fa;
    border-radius: 6px;

    .image-preview {
      width: 100%;
      padding: 20px;
    }
  }
}
</style>
