<template>
  <div class="application-form">
    <el-form
      ref="formRef"
      :model="form"
      :rules="rules"
      label-width="110px"
      :disabled="!editable"
    >
      <el-divider content-position="left">
        <el-icon><User /></el-icon>
        <span class="divider-title">学生信息</span>
      </el-divider>

      <el-row :gutter="24">
        <el-col :span="8">
          <el-form-item label="学生姓名" prop="studentName">
            <el-input v-model="form.studentName" placeholder="请输入学生姓名" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="年级" prop="grade">
            <el-select v-model="form.grade" placeholder="请选择年级" style="width: 100%">
              <el-option v-for="g in gradeOptions" :key="g" :label="g" :value="g" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="班级" prop="className">
            <el-input v-model="form.className" placeholder="如：1班" />
          </el-form-item>
        </el-col>
      </el-row>

      <el-divider content-position="left">
        <el-icon><Reading /></el-icon>
        <span class="divider-title">申请信息</span>
      </el-divider>

      <el-row :gutter="24">
        <el-col :span="8">
          <el-form-item label="课程" prop="courseType">
            <el-select v-model="form.courseType" placeholder="请选择课程" style="width: 100%">
              <el-option v-for="c in courseOptions" :key="c" :label="c" :value="c" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="申请类型" prop="type">
            <el-radio-group v-model="form.type">
              <el-radio value="leave_makeup">请假补课</el-radio>
              <el-radio value="hour_writeoff">课时核销</el-radio>
            </el-radio-group>
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="优先级" prop="priority">
            <el-radio-group v-model="form.priority">
              <el-radio value="high" label="高">高</el-radio>
              <el-radio value="medium" label="中">中</el-radio>
              <el-radio value="low" label="低">低</el-radio>
            </el-radio-group>
          </el-form-item>
        </el-col>
      </el-row>

      <el-row :gutter="24">
        <el-col :span="8">
          <el-form-item label="请假课时" prop="leaveHours">
            <el-input-number
              v-model="form.leaveHours"
              :min="0"
              :max="100"
              :step="1"
              style="width: 100%"
            />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="补课/核销课时" prop="makeupHours">
            <el-input-number
              v-model="form.makeupHours"
              :min="0"
              :max="100"
              :step="1"
              style="width: 100%"
            />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="截止日期" prop="deadline">
            <el-date-picker
              v-model="form.deadline"
              type="date"
              placeholder="选择截止日期"
              value-format="YYYY-MM-DD"
              style="width: 100%"
            />
          </el-form-item>
        </el-col>
      </el-row>

      <el-row :gutter="24">
        <el-col :span="24">
          <el-form-item label="申请事由" prop="reason">
            <el-input
              v-model="form.reason"
              type="textarea"
              :rows="3"
              placeholder="请详细说明申请事由"
              maxlength="500"
              show-word-limit
            />
          </el-form-item>
        </el-col>
      </el-row>

      <el-divider content-position="left">
        <el-icon><UserFilled /></el-icon>
        <span class="divider-title">责任分配</span>
      </el-divider>

      <el-row :gutter="24">
        <el-col :span="8">
          <el-form-item label="班主任" prop="assigneeId">
            <el-select v-model="form.assigneeId" placeholder="选择班主任" style="width: 100%">
              <el-option label="张老师" value="张老师" />
              <el-option label="李老师" value="李老师" />
              <el-option label="王老师" value="王老师" />
              <el-option label="赵老师" value="赵老师" />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="班主任">
            <el-select v-model="form.headTeacher" placeholder="选择班主任" style="width: 100%">
              <el-option label="刘老师" value="刘老师" />
              <el-option label="陈老师" value="陈老师" />
              <el-option label="周老师" value="周老师" />
            </el-select>
          </el-form-item>
        </el-col>
      </el-row>
    </el-form>

    <div class="form-footer" v-if="editable">
      <el-button @click="handleCancel">取消</el-button>
      <el-button type="primary" @click="handleSaveDraft">保存草稿</el-button>
      <el-button type="success" @click="handleSubmit">提交申请</el-button>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { User, Reading, UserFilled } from '@element-plus/icons-vue'
import dayjs from 'dayjs'

const props = defineProps({
  modelValue: {
    type: Object,
    default: () => ({})
  },
  editable: {
    type: Boolean,
    default: true
  }
})

const emit = defineEmits(['update:modelValue', 'save', 'submit', 'cancel'])

const formRef = ref(null)

const gradeOptions = ['一年级', '二年级', '三年级', '四年级', '五年级', '六年级']
const courseOptions = ['语文', '数学', '英语', '物理', '化学', '生物', '历史', '地理', '政治']

const defaultForm = {
  studentName: '',
  grade: '',
  className: '',
  courseType: '',
  type: 'leave_makeup',
  priority: 'medium',
  leaveHours: 0,
  makeupHours: 0,
  deadline: dayjs().add(7, 'day').format('YYYY-MM-DD'),
  reason: '',
  assigneeId: '',
  headTeacher: ''
}

const form = reactive({ ...defaultForm })

watch(
  () => props.modelValue,
  (val) => {
    if (val && Object.keys(val).length > 0) {
      Object.assign(form, val)
    }
  },
  { immediate: true, deep: true }
)

const rules = {
  studentName: [{ required: true, message: '请输入学生姓名', trigger: 'blur' }],
  grade: [{ required: true, message: '请选择年级', trigger: 'change' }],
  className: [{ required: true, message: '请输入班级', trigger: 'blur' }],
  courseType: [{ required: true, message: '请选择课程', trigger: 'change' }],
  type: [{ required: true, message: '请选择申请类型', trigger: 'change' }],
  priority: [{ required: true, message: '请选择优先级', trigger: 'change' }],
  deadline: [{ required: true, message: '请选择截止日期', trigger: 'change' }],
  reason: [{ required: true, message: '请填写申请事由', trigger: 'blur' }],
  assigneeId: [{ required: true, message: '请选择班主任', trigger: 'change' }]
}

const handleSaveDraft = async () => {
  try {
    await formRef.value?.validate()
    emit('save', { ...form, status: 'pending_submit' })
    ElMessage.success('草稿已保存')
  } catch {
    ElMessage.warning('请完善必填信息')
  }
}

const handleSubmit = async () => {
  try {
    await formRef.value?.validate()
    emit('submit', { ...form, status: 'pending' })
    ElMessage.success('申请已提交')
  } catch {
    ElMessage.warning('请完善必填信息')
  }
}

const handleCancel = () => {
  emit('cancel')
}
</script>

<style scoped lang="scss">
.application-form {
  .divider-title {
    font-size: 14px;
    font-weight: 600;
    color: #303133;
    margin-left: 6px;
  }

  .form-footer {
    display: flex;
    justify-content: flex-end;
    gap: 12px;
    padding: 20px 0;
    margin-top: 20px;
    border-top: 1px solid #ebeef5;
  }

  :deep(.el-divider) {
    margin: 20px 0 16px;

    .el-divider__text {
      background: #fff;
    }
  }
}
</style>
