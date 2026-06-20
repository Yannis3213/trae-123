<template>
  <el-dialog v-model="visible" title="办理操作" width="500px" @close="handleClose">
    <el-form ref="formRef" :model="form" label-width="100px">
      <el-form-item label="办理结果" prop="action">
        <el-radio-group v-model="form.reject">
          <el-radio :value="false">审核通过</el-radio>
          <el-radio :value="true">退回补正</el-radio>
        </el-radio-group>
      </el-form-item>
      <el-form-item label="异常原因" prop="exception_reason">
        <el-input v-model="form.exception_reason" type="textarea" :rows="3" placeholder="请输入办理说明" />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="handleClose">取消</el-button>
      <el-button type="primary" :loading="loading" class="el-button--primary-custom" @click="handleSubmit">
        确认办理
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, reactive } from 'vue'
import { ElMessage } from 'element-plus'
import type { FormInstance } from 'element-plus'
import { useConfirmationStore } from '@/stores/confirmation'

const props = defineProps<{
  formId: number
}>()

const emit = defineEmits<{
  (e: 'success'): void
}>()

const visible = defineModel<boolean>({ default: false })

const confirmationStore = useConfirmationStore()
const formRef = ref<FormInstance>()
const loading = ref(false)

const form = reactive({
  reject: false,
  exception_reason: '',
})

async function handleSubmit() {
  loading.value = true
  try {
    await confirmationStore.doProcess(props.formId, {
      reject: form.reject,
      exception_reason: form.exception_reason,
    })
    ElMessage.success(form.reject ? '已退回补正' : '审核通过，已提交至复核负责人')
    emit('success')
    handleClose()
  } catch {
    ElMessage.error('办理操作失败')
  } finally {
    loading.value = false
  }
}

function handleClose() {
  form.reject = false
  form.exception_reason = ''
  visible.value = false
}
</script>
