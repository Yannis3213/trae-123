<template>
  <div class="task-create-page">
    <div class="page-header">
      <el-button @click="goBack">
        <el-icon><ArrowLeft /></el-icon>返回列表
      </el-button>
      <h2>登记促销任务</h2>
    </div>

    <el-card class="form-card">
      <el-form
        ref="formRef"
        :model="form"
        :rules="rules"
        label-width="120px"
        style="max-width: 700px"
      >
        <el-form-item label="任务标题" prop="title">
          <el-input v-model="form.title" placeholder="请输入促销任务标题" />
        </el-form-item>
        <el-form-item label="品类" prop="category">
          <el-select v-model="form.category" placeholder="请选择品类" style="width: 100%">
            <el-option label="生鲜水果" value="生鲜水果" />
            <el-option label="蔬菜" value="蔬菜" />
            <el-option label="肉禽蛋品" value="肉禽蛋品" />
            <el-option label="水产海鲜" value="水产海鲜" />
            <el-option label="乳品饮料" value="乳品饮料" />
            <el-option label="熟食烘焙" value="熟食烘焙" />
            <el-option label="休闲食品" value="休闲食品" />
            <el-option label="粮油调味" value="粮油调味" />
            <el-option label="酒水饮料" value="酒水饮料" />
            <el-option label="日用百货" value="日用百货" />
            <el-option label="综合" value="综合" />
          </el-select>
        </el-form-item>
        <el-form-item label="促销类型" prop="promotion_type">
          <el-select v-model="form.promotion_type" placeholder="请选择促销类型" style="width: 100%">
            <el-option label="打折促销" value="打折促销" />
            <el-option label="满减活动" value="满减活动" />
            <el-option label="买赠活动" value="买赠活动" />
            <el-option label="限时特价" value="限时特价" />
            <el-option label="组合套餐" value="组合套餐" />
            <el-option label="第二件半价" value="第二件半价" />
            <el-option label="会员专享价" value="会员专享价" />
            <el-option label="全场促销" value="全场促销" />
          </el-select>
        </el-form-item>
        <el-form-item label="门店" prop="store">
          <el-select v-model="form.store" placeholder="请选择门店" style="width: 100%">
            <el-option label="朝阳门店" value="朝阳门店" />
            <el-option label="海淀门店" value="海淀门店" />
            <el-option label="西城门店" value="西城门店" />
          </el-select>
        </el-form-item>
        <el-form-item label="促销开始日期" prop="start_date">
          <el-date-picker
            v-model="form.start_date"
            type="date"
            placeholder="选择开始日期"
            value-format="YYYY-MM-DD"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="促销结束日期" prop="end_date">
          <el-date-picker
            v-model="form.end_date"
            type="date"
            placeholder="选择结束日期"
            value-format="YYYY-MM-DD"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="任务截止日期" prop="deadline">
          <el-date-picker
            v-model="form.deadline"
            type="date"
            placeholder="选择任务截止日期"
            value-format="YYYY-MM-DD"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="预算金额" prop="budget">
          <el-input-number v-model="form.budget" :min="0" :precision="2" style="width: 100%" />
        </el-form-item>
        <el-form-item label="任务描述" prop="description">
          <el-input v-model="form.description" type="textarea" :rows="4" placeholder="请输入任务描述" />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="handleSubmit">
            <el-icon><Check /></el-icon>提交登记
          </el-button>
          <el-button @click="goBack">取消</el-button>
        </el-form-item>
      </el-form>
    </el-card>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { createTask } from '../api/task'
import { useUserStore } from '../store/user'
import { storeToRefs } from 'pinia'

const router = useRouter()
const userStore = useUserStore()
const { currentUser } = storeToRefs(userStore)

const formRef = ref(null)

const form = reactive({
  title: '',
  description: '',
  category: '',
  promotion_type: '',
  store: '',
  start_date: '',
  end_date: '',
  deadline: '',
  budget: 0
})

const rules = {
  title: [{ required: true, message: '请输入任务标题', trigger: 'blur' }],
  category: [{ required: true, message: '请选择品类', trigger: 'change' }],
  promotion_type: [{ required: true, message: '请选择促销类型', trigger: 'change' }],
  store: [{ required: true, message: '请选择门店', trigger: 'change' }],
  start_date: [{ required: true, message: '请选择开始日期', trigger: 'change' }],
  end_date: [{ required: true, message: '请选择结束日期', trigger: 'change' }],
  deadline: [{ required: true, message: '请选择截止日期', trigger: 'change' }],
  budget: [{ required: true, message: '请输入预算金额', trigger: 'blur' }]
}

const handleSubmit = async () => {
  try {
    await formRef.value.validate()
    const data = {
      ...form,
      created_by: currentUser.value.id
    }
    const res = await createTask(data)
    ElMessage.success('登记成功')
    router.push(`/tasks/${res.data}`)
  } catch (e) {
    if (e !== false) {
      console.error('提交失败', e)
    }
  }
}

const goBack = () => {
  router.back()
}
</script>

<style scoped>
.task-create-page {
  padding: 0;
}
.page-header {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 16px;
}
.page-header h2 {
  margin: 0;
  color: #2b5f3e;
}
.form-card {
  max-width: 900px;
}
</style>
