<template>
  <div>
    <div class="modal-overlay" @click.self="$emit('close')">
      <div class="modal" style="max-width:640px;">
        <div class="modal-header">
          <div class="modal-title">{{ isEdit ? '📝 编辑住院护理单' : '➕ 新建住院护理单' }}</div>
          <button class="modal-close" @click="$emit('close')">×</button>
        </div>
        <div class="modal-body">
          <div class="grid grid-cols-2 gap-3">
            <div class="form-group">
              <label class="form-label">宠物名称 *</label>
              <input v-model="form.pet_name" class="form-input" />
            </div>
            <div class="form-group">
              <label class="form-label">宠物类型 *</label>
              <select v-model="form.pet_type" class="form-select">
                <option value="">请选择</option><option>犬</option><option>猫</option><option>兔</option>
                <option>鸟</option><option>其他</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">品种</label>
              <input v-model="form.pet_breed" class="form-input" />
            </div>
            <div class="form-group">
              <label class="form-label">性别</label>
              <select v-model="form.pet_gender" class="form-select">
                <option value="">请选择</option><option>公</option><option>母</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">年龄</label>
              <input v-model="form.pet_age" class="form-input" placeholder="如：3岁" />
            </div>
            <div class="form-group">
              <label class="form-label">体重</label>
              <input v-model="form.pet_weight" class="form-input" placeholder="如：25kg" />
            </div>
            <div class="form-group">
              <label class="form-label">主人姓名 *</label>
              <input v-model="form.owner_name" class="form-input" />
            </div>
            <div class="form-group">
              <label class="form-label">主人电话 *</label>
              <input v-model="form.owner_phone" class="form-input" />
            </div>
            <div class="form-group">
              <label class="form-label">入院时间 *</label>
              <input v-model="form.admit_date" type="datetime-local" class="form-input" />
            </div>
            <div class="form-group">
              <label class="form-label">预计出院</label>
              <input v-model="form.expected_discharge_date" type="date" class="form-input" />
            </div>
            <div class="form-group">
              <label class="form-label">主治兽医师</label>
              <input v-model="form.attending_vet" class="form-input" placeholder="如：张医师" />
            </div>
            <div class="form-group">
              <label class="form-label">护理级别</label>
              <select v-model="form.nursing_level" class="form-select">
                <option value="">请选择</option><option>特级护理</option>
                <option>一级护理</option><option>二级护理</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">病区</label>
              <select v-model="form.ward" class="form-select">
                <option value="">请选择</option><option>A区</option>
                <option>B区</option><option>C区</option><option>ICU</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">笼位号</label>
              <input v-model="form.cage_no" class="form-input" placeholder="如：A-101" />
            </div>
          </div>
          <div class="form-group">
            <label class="form-label">初步诊断 *</label>
            <textarea v-model="form.primary_diagnosis" class="form-textarea" rows="3" placeholder="入院诊断说明"></textarea>
          </div>
          <div v-if="isEdit" class="form-group">
            <label class="form-label">编辑备注</label>
            <input v-model="form.editRemark" class="form-input" placeholder="修改原因或说明" />
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-default" @click="$emit('close')">取消</button>
          <button class="btn btn-primary" :disabled="submitting" @click="save">
            {{ submitting ? '保存中...' : '确认保存' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { reactive, ref, computed, inject, onMounted } from 'vue'
import request from '../utils/request'

const props = defineProps({ order: Object })
const emit = defineEmits(['close', 'saved'])
const toast = inject('toast')

const isEdit = computed(() => !!props.order)
const submitting = ref(false)

const form = reactive({
  pet_name: '', pet_type: '', pet_breed: '', pet_gender: '', pet_age: '', pet_weight: '',
  owner_name: '', owner_phone: '', admit_date: '', expected_discharge_date: '',
  primary_diagnosis: '', attending_vet: '', nursing_level: '', ward: '', cage_no: '',
  editRemark: ''
})

onMounted(() => {
  if (props.order) {
    Object.assign(form, {
      pet_name: props.order.pet_name || '',
      pet_type: props.order.pet_type || '',
      pet_breed: props.order.pet_breed || '',
      pet_gender: props.order.pet_gender || '',
      pet_age: props.order.pet_age || '',
      pet_weight: props.order.pet_weight || '',
      owner_name: props.order.owner_name || '',
      owner_phone: props.order.owner_phone || '',
      admit_date: props.order.admit_date?.slice(0, 16) || '',
      expected_discharge_date: props.order.expected_discharge_date || '',
      primary_diagnosis: props.order.primary_diagnosis || '',
      attending_vet: props.order.attending_vet || '',
      nursing_level: props.order.nursing_level || '',
      ward: props.order.ward || '',
      cage_no: props.order.cage_no || ''
    })
  } else {
    form.admit_date = new Date().toISOString().slice(0, 16)
  }
})

async function save() {
  const required = ['pet_name', 'pet_type', 'owner_name', 'owner_phone', 'admit_date', 'primary_diagnosis']
  for (const k of required) {
    if (!form[k]) { toast.warning('请填写必填字段'); return }
  }
  submitting.value = true
  try {
    if (isEdit.value) {
      await request.put(`/orders/${props.order.id}`, form)
    } else {
      await request.post('/orders', form)
    }
    emit('saved')
  } catch (e) {
    toast.error(e.message || '保存失败')
  } finally {
    submitting.value = false
  }
}
</script>
