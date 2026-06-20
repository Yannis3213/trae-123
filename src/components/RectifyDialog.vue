<template>
  <el-dialog v-model="visible" title="补正操作" width="500px" @close="handleClose">
    <el-form ref="formRef" :model="form" label-width="100px">
      <el-form-item label="异常原因" prop="exception_reason">
        <el-input v-model="form.exception_reason" type="textarea" :rows="3" placeholder="请输入补正说明/异常原因" />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="handleClose">取消</el-button>
      <el-button type="warning" :loading="loading" class="el-button--accent" @click="handleSubmit">
        确认补正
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
  exception_reason: '',
})

async function handleSubmit() {
  loading.value = true
  try {
    await confirmationStore.doRectify(props.formId, {
      exception_reason: form.exception_reason,
    })
    ElMessage.success('补正操作成功，已提交至审核主管办理')
    emit('success')
    handleClose()
  } catch {
    ElMessage.error('补正操作失败')
  } finally {
    loading.value = false
  }
}

function handleClose() {
  form.exception_reason = ''
  visible.value = false
}
</script>
