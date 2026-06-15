<template>
  <div>
    <div class="page-header">
      <div>
        <div class="page-title">📥 批量导入住院护理单</div>
        <div class="page-subtitle">离线台账 / HIS系统同步导入，自动校验重复、冲突、必填字段</div>
      </div>
    </div>

    <div class="grid grid-cols-3 gap-4">
      <div class="card" style="grid-column: span 2;">
        <div class="list-section-title">1️⃣ 填写导入信息</div>
        <div class="grid grid-cols-2 gap-3 mb-4">
          <div class="form-group">
            <label class="form-label">导入来源 *</label>
            <select v-model="form.source" class="form-select">
              <option value="">请选择</option>
              <option>离线台账导入</option>
              <option>HIS系统同步</option>
              <option>Excel批量导入</option>
              <option>微信登记转入</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">文件名</label>
            <input v-model="form.fileName" class="form-input" placeholder="如：6月住院台账.xlsx" />
          </div>
          <div class="form-group">
            <label class="form-label">自定义批次号 (可选)</label>
            <input v-model="form.batchNo" class="form-input font-mono" placeholder="不填将自动生成" />
            <div class="text-xs text-gray mt-1">重复批次号会被后端拦截，禁止重复回填</div>
          </div>
        </div>

        <div class="list-section-title">2️⃣ 编辑导入数据（模拟解析后的数据）</div>
        <div class="text-sm text-gray mb-2">
          共 <b>{{ dataList.length }}</b> 条 · 可在下方增删改每条数据 ·
          <button class="btn btn-default" style="padding:2px 10px; font-size:12px;" @click="addRow">＋ 新增一条</button>
          <button class="btn btn-default" style="padding:2px 10px; font-size:12px; margin-left:6px;" @click="loadDemo">📋 加载演示数据（含4类异常）</button>
        </div>
        <div style="overflow-x:auto;">
          <table>
            <thead>
              <tr>
                <th style="width:40px;">#</th>
                <th>单号 (留空自动生成)</th>
                <th>宠物名 *</th>
                <th>类型 *</th>
                <th>主人 *</th>
                <th>电话 *</th>
                <th>入院日期 *</th>
                <th>诊断 *</th>
                <th>模拟异常</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, idx) in dataList" :key="idx">
                <td class="text-gray">{{ idx + 1 }}</td>
                <td><input v-model="row.order_no" class="form-input" style="font-size:12px; padding:4px 6px;" /></td>
                <td><input v-model="row.pet_name" class="form-input" style="padding:4px 6px;" /></td>
                <td>
                  <select v-model="row.pet_type" class="form-select" style="padding:4px 6px;">
                    <option>犬</option><option>猫</option><option>兔</option><option>鸟</option>
                  </select>
                </td>
                <td><input v-model="row.owner_name" class="form-input" style="padding:4px 6px;" /></td>
                <td><input v-model="row.owner_phone" class="form-input" style="padding:4px 6px;" /></td>
                <td><input v-model="row.admit_date" type="date" class="form-input" style="padding:4px 6px;" /></td>
                <td><input v-model="row.primary_diagnosis" class="form-input" style="padding:4px 6px;" /></td>
                <td>
                  <select v-model="row._simulate" class="form-select" style="padding:4px 6px; font-size:12px;">
                    <option value="">正常</option>
                    <option value="missing_field">缺字段</option>
                    <option value="duplicate_no">重复单号</option>
                    <option value="offline_conflict">线上线下冲突</option>
                    <option value="overwrite">覆盖请求</option>
                    <option value="missing_material">标记缺材料</option>
                  </select>
                </td>
                <td>
                  <button class="btn btn-danger" style="padding:2px 8px; font-size:12px;" @click="removeRow(idx)">删除</button>
                </td>
              </tr>
              <tr v-if="!dataList.length"><td colspan="10"><div class="empty-state"><div class="empty-icon">📋</div>暂无数据，点击"加载演示数据"试试</div></td></tr>
            </tbody>
          </table>
        </div>

        <div class="mt-4 flex justify-end gap-2">
          <button class="btn btn-default" @click="resetForm">清空</button>
          <button class="btn btn-primary" :disabled="submitting" @click="doImport">
            {{ submitting ? '导入中...' : `🚀 执行导入 (${dataList.length}条)` }}
          </button>
        </div>
      </div>

      <div>
        <div class="card mb-4">
          <div class="list-section-title">ℹ️ 异常类型说明</div>
          <div style="font-size:13px; line-height:1.9;">
            <div class="batch-result-item batch-success">✅ 正常：字段完整，创建成功</div>
            <div class="batch-result-item batch-fail">❌ 缺字段：必填字段缺失，后端拦截</div>
            <div class="batch-result-item batch-fail">❌ 重复单号：数据库已存在，防止重复回填</div>
            <div class="batch-result-item batch-fail">❌ 线上线下冲突：线下台账与系统数据不一致</div>
            <div class="batch-result-item batch-fail">❌ 覆盖请求：不允许通过导入覆盖已有数据</div>
            <div class="batch-result-item" style="background:#ffedd5; border:1px solid #fdba74; color:#9a3412;">
              ⚠️ 标记缺材料：成功创建但标记需补全材料
            </div>
          </div>
        </div>

        <div v-if="importResult" class="card">
          <div class="list-section-title">
            📊 导入结果
            <span class="text-sm font-normal ml-2">
              批次号：<span class="font-mono font-medium text-primary">{{ importResult.batchNo }}</span>
            </span>
          </div>
          <div class="grid grid-cols-3 gap-2 mb-3">
            <div class="stat-card" style="border-left-color:#6b7280; padding:12px;">
              <div class="stat-number" style="font-size:20px;">{{ importResult.total }}</div>
              <div class="stat-label" style="font-size:12px;">总数</div>
            </div>
            <div class="stat-card" style="border-left-color:#10b981; padding:12px;">
              <div class="stat-number" style="font-size:20px;">{{ importResult.success }}</div>
              <div class="stat-label" style="font-size:12px;">成功</div>
            </div>
            <div class="stat-card" style="border-left-color:#ef4444; padding:12px;">
              <div class="stat-number" style="font-size:20px;">{{ importResult.fail }}</div>
              <div class="stat-label" style="font-size:12px;">失败</div>
            </div>
          </div>
          <div style="max-height:400px; overflow-y:auto;">
            <div v-for="r in importResult.results" :key="r.index" class="batch-result-item"
              :class="r.success ? 'batch-success' : 'batch-fail'" style="font-size:12px;">
              <div class="font-medium">
                #{{ r.index + 1 }} {{ r.orderNo }} {{ r.success ? '✅' : '❌' }}
              </div>
              <div v-if="!r.success" style="margin-top:2px;">{{ r.reason }}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, inject } from 'vue'
import { useRouter } from 'vue-router'
import request from '../utils/request'

const toast = inject('toast')
const router = useRouter()

const form = reactive({
  source: '', fileName: '', batchNo: ''
})

const dataList = ref([])
const submitting = ref(false)
const importResult = ref(null)

function addRow() {
  dataList.value.push({
    order_no: '', pet_name: '', pet_type: '犬', owner_name: '', owner_phone: '',
    admit_date: new Date().toISOString().slice(0, 10), primary_diagnosis: '',
    _simulate: ''
  })
}

function removeRow(idx) {
  dataList.value.splice(idx, 1)
}

function loadDemo() {
  form.source = '离线台账导入'
  form.fileName = '6月异常场景演示.xlsx'
  dataList.value = [
    { order_no: '', pet_name: '小黑', pet_type: '犬', owner_name: '赵先生', owner_phone: '13900000001',
      admit_date: '2024-06-15', primary_diagnosis: '肺炎住院', _simulate: '' },
    { order_no: '', pet_name: '小白', pet_type: '猫', owner_name: '孙女士', owner_phone: '13900000002',
      admit_date: '2024-06-15', primary_diagnosis: '尿路感染', _simulate: 'missing_material' },
    { order_no: 'ZY20240601001', pet_name: '豆豆(重复)', pet_type: '犬', owner_name: '张先生', owner_phone: '13900000003',
      admit_date: '2024-06-01', primary_diagnosis: '细小病毒', _simulate: 'duplicate_no' },
    { order_no: '', pet_name: '缺字段演示', pet_type: '', owner_name: '', owner_phone: '',
      admit_date: '', primary_diagnosis: '', _simulate: 'missing_field' },
    { order_no: '', pet_name: '冲突演示', pet_type: '犬', owner_name: '周先生', owner_phone: '13900000004',
      admit_date: '2024-06-15', primary_diagnosis: '外伤处理', _simulate: 'offline_conflict' },
    { order_no: '', pet_name: '覆盖请求', pet_type: '猫', owner_name: '吴女士', owner_phone: '13900000005',
      admit_date: '2024-06-15', primary_diagnosis: '肠胃炎', _simulate: 'overwrite' }
  ]
}

function resetForm() {
  form.source = ''
  form.fileName = ''
  form.batchNo = ''
  dataList.value = []
  importResult.value = null
}

async function doImport() {
  if (!form.source) { toast.warning('请选择导入来源'); return }
  if (!dataList.value.length) { toast.warning('请填写或加载导入数据'); return }

  submitting.value = true
  try {
    const items = dataList.value.map(r => {
      const item = { ...r }
      delete item._simulate
      if (r._simulate === 'missing_field') {
        delete item.pet_name
        delete item.owner_name
      }
      if (r._simulate === 'offline_conflict') {
        item.offline_conflict_flag = '1'
      }
      if (r._simulate === 'overwrite') {
        item.overwrite_flag = '1'
      }
      if (r._simulate === 'missing_material') {
        item.is_material_missing = 1
      }
      return item
    })

    const res = await request.post('/orders/batch/import', {
      items, source: form.source, batchNo: form.batchNo || undefined, fileName: form.fileName || undefined
    })
    importResult.value = res.data
    const { success, fail } = res.data
    if (success > 0 && fail === 0) toast.success(`导入全部成功：${success}条`)
    else if (success > 0) toast.warning(`部分成功：成功${success}条，失败${fail}条`)
    else toast.error(`全部失败：${fail}条`)
  } catch (e) {
    toast.error(e.message || '导入失败')
  } finally {
    submitting.value = false
  }
}
</script>
