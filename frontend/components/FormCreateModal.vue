<template>
  <div v-if="visible" class="modal-overlay" @click.self="$emit('close')">
    <div class="modal">
      <div class="modal-header">
        <span>{{ isEdit ? '编辑见证取样单' : '新建见证取样单' }}</span>
        <button class="btn btn-sm" @click="$emit('close')">✕</button>
      </div>
      <div class="modal-body">
        <div v-if="errorMsg" class="alert alert-danger">{{ errorMsg }}</div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label form-required">工程名称</label>
            <input v-model="form.project_name" class="input input-full" />
          </div>
          <div class="form-group">
            <label class="form-label form-required">取样部位</label>
            <input v-model="form.sampling_location" class="input input-full" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label form-required">取样日期</label>
            <input v-model="form.sampling_date" type="date" class="input input-full" />
          </div>
          <div class="form-group">
            <label class="form-label form-required">截止日期</label>
            <input v-model="form.deadline" type="date" class="input input-full" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label form-required">材料名称</label>
            <input v-model="form.material_name" class="input input-full" />
          </div>
          <div class="form-group">
            <label class="form-label">规格型号</label>
            <input v-model="form.material_spec" class="input input-full" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label class="form-label form-required">样品数量</label>
            <input v-model="form.sample_quantity" class="input input-full" />
          </div>
          <div class="form-group">
            <label class="form-label">单位</label>
            <input v-model="form.sample_unit" class="input input-full" />
          </div>
        </div>

        <h4 style="margin: 16px 0 8px; color: var(--primary);">材料见证</h4>
        <MaterialWitnessForm
          v-for="(mw, idx) in form.material_witnesses"
          :key="idx"
          :data="mw"
          :index="idx"
          :editable="true"
          @remove="form.material_witnesses.splice(idx, 1)"
        />
        <button class="btn btn-sm" style="margin-bottom: 12px" @click="addMaterialWitness">+ 添加材料见证</button>

        <h4 style="margin: 16px 0 8px; color: var(--primary);">送检登记</h4>
        <TestingRegistrationForm
          v-for="(tr, idx) in form.testing_registrations"
          :key="idx"
          :data="tr"
          :index="idx"
          :editable="true"
          @remove="form.testing_registrations.splice(idx, 1)"
        />
        <button class="btn btn-sm" style="margin-bottom: 12px" @click="addTestingRegistration">+ 添加送检登记</button>

        <h4 style="margin: 16px 0 8px; color: var(--primary);">报告回收</h4>
        <ReportRecoveryForm
          v-for="(rr, idx) in form.report_recoveries"
          :key="idx"
          :data="rr"
          :index="idx"
          :editable="true"
          @remove="form.report_recoveries.splice(idx, 1)"
        />
        <button class="btn btn-sm" style="margin-bottom: 12px" @click="addReportRecovery">+ 添加报告回收</button>
      </div>
      <div class="modal-footer">
        <button class="btn" @click="$emit('close')">取消</button>
        <button class="btn btn-primary" :disabled="saving" @click="onSave">
          {{ saving ? '保存中...' : '保存' }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { WitnessSamplingForm, MaterialWitness, TestingRegistration, ReportRecovery } from '~/types'

const props = defineProps<{
  visible: boolean
  editForm?: WitnessSamplingForm | null
}>()

const emit = defineEmits<{
  close: []
  saved: []
}>()

const { currentUser, canSubmit } = useAuth()
const { request } = useApi()

const saving = ref(false)
const errorMsg = ref('')

const isEdit = computed(() => !!props.editForm?.id)

const defaultForm = () => ({
  project_name: '',
  sampling_location: '',
  sampling_date: '',
  material_name: '',
  material_spec: '',
  sample_quantity: '',
  sample_unit: '',
  deadline: '',
  material_witnesses: [] as MaterialWitness[],
  testing_registrations: [] as TestingRegistration[],
  report_recoveries: [] as ReportRecovery[],
  version: 1
})

const form = ref(defaultForm())

watch(() => props.visible, (val) => {
  if (val) {
    errorMsg.value = ''
    if (props.editForm) {
      form.value = {
        project_name: props.editForm.project_name,
        sampling_location: props.editForm.sampling_location,
        sampling_date: props.editForm.sampling_date,
        material_name: props.editForm.material_name,
        material_spec: props.editForm.material_spec,
        sample_quantity: props.editForm.sample_quantity,
        sample_unit: props.editForm.sample_unit,
        deadline: props.editForm.deadline,
        material_witnesses: (props.editForm.material_witnesses || []).map(mw => ({ ...mw })),
        testing_registrations: (props.editForm.testing_registrations || []).map(tr => ({ ...tr })),
        report_recoveries: (props.editForm.report_recoveries || []).map(rr => ({ ...rr })),
        version: props.editForm.version
      }
    } else {
      form.value = defaultForm()
    }
  }
})

const addMaterialWitness = () => {
  form.value.material_witnesses.push({
    witness_method: '',
    witness_result: '',
    witness_person: '',
    witness_date: '',
    description: ''
  })
}

const addTestingRegistration = () => {
  form.value.testing_registrations.push({
    test_item: '',
    test_standard: '',
    test_institution: '',
    sent_date: '',
    expected_return_date: '',
    sample_condition: '',
    description: ''
  })
}

const addReportRecovery = () => {
  form.value.report_recoveries.push({
    report_no: '',
    report_date: '',
    test_result: '',
    conclusion: '',
    receiver: '',
    receive_date: '',
    description: ''
  })
}

const onSave = async () => {
  errorMsg.value = ''
  if (isEdit.value) {
    if (!currentUser.value || props.editForm?.current_handler_id !== currentUser.value.id) {
      errorMsg.value = '您不是当前处理人，无法执行此操作'
      return
    }
    if (!form.value.version || form.value.version <= 0) {
      errorMsg.value = '缺少版本信息，请刷新后重试'
      return
    }
  } else {
    if (!canSubmit.value) {
      errorMsg.value = '当前角色无权创建见证取样单'
      return
    }
  }
  saving.value = true
  try {
    const body = {
      project_name: form.value.project_name,
      sampling_location: form.value.sampling_location,
      sampling_date: form.value.sampling_date,
      material_name: form.value.material_name,
      material_spec: form.value.material_spec,
      sample_quantity: form.value.sample_quantity,
      sample_unit: form.value.sample_unit,
      deadline: form.value.deadline,
      material_witnesses: form.value.material_witnesses,
      testing_registrations: form.value.testing_registrations,
      report_recoveries: form.value.report_recoveries,
      version: form.value.version
    }

    if (isEdit.value && props.editForm?.id) {
      await request(`/api/forms/${props.editForm.id}`, {
        method: 'PUT',
        body
      })
    } else {
      await request('/api/forms', {
        method: 'POST',
        body
      })
    }
    emit('saved')
    emit('close')
  } catch (err: any) {
    errorMsg.value = err.message || '保存失败'
  } finally {
    saving.value = false
  }
}
</script>
