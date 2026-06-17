<script setup lang="ts">
const route = useRoute()
const { currentUser } = useAuth()
const { get, post, put } = useApi()

const id = computed(() => parseInt(route.params.id as string))
const detail = ref<any>(null)
const loading = ref(false)
const activeTab = ref('basic')
const showReviewModal = ref(false)
const reviewAction = ref<'archive' | 'return'>('archive')
const reviewRemark = ref('')
const showForwardModal = ref(false)
const forwardRemark = ref('')
const showEditForm = ref(false)
const editForm = ref<any>({})
const editSaving = ref(false)

const statusClass = (status: string) => {
  switch (status) {
    case '草稿': return 'status-draft'
    case '待复核': return 'status-pending'
    case '已归档': return 'status-archived'
    case '已退回': return 'status-returned'
    default: return 'status-draft'
  }
}

const loadDetail = async () => {
  if (!currentUser.value) return
  loading.value = true
  try {
    const res = await get(`/vehicle-applications/${id.value}`)
    detail.value = res.data
  } catch (err: any) {
    alert(err.message)
  } finally {
    loading.value = false
  }
}

const canSubmit = computed(() => {
  return currentUser.value?.role === 'admin_staff'
    && detail.value?.application?.status === '草稿'
    && detail.value?.application?.current_handler === currentUser.value?.username
})

const canForward = computed(() => {
  return currentUser.value?.role === 'logistics_supervisor'
    && detail.value?.application?.status === '待复核'
    && detail.value?.application?.current_handler === currentUser.value?.username
})

const canReview = computed(() => {
  return (currentUser.value?.role === 'logistics_supervisor' || currentUser.value?.role === 'admin_manager')
    && detail.value?.application?.status === '待复核'
    && detail.value?.application?.current_handler === currentUser.value?.username
})

const canArchive = computed(() => {
  return currentUser.value?.role === 'admin_manager'
    && detail.value?.application?.status === '待复核'
    && detail.value?.application?.current_handler === currentUser.value?.username
})

const canReturn = computed(() => {
  return (currentUser.value?.role === 'logistics_supervisor' || currentUser.value?.role === 'admin_manager')
    && detail.value?.application?.status === '待复核'
    && detail.value?.application?.current_handler === currentUser.value?.username
})

const canRedraft = computed(() => {
  return currentUser.value?.role === 'admin_staff'
    && detail.value?.application?.status === '已退回'
    && detail.value?.application?.current_handler === currentUser.value?.username
})

const canEdit = computed(() => {
  return currentUser.value?.role === 'admin_staff'
    && (detail.value?.application?.status === '草稿' || detail.value?.application?.status === '已退回')
    && detail.value?.application?.current_handler === currentUser.value?.username
})

const handleSubmit = async () => {
  if (!confirm('确定要提交此用车申请单进入复核流程吗？')) return
  try {
    await post(`/vehicle-applications/${id.value}/submit`, {
      expectedVersion: detail.value.application.version
    })
    alert('提交成功，已流转至后勤主管')
    loadDetail()
  } catch (err: any) {
    alert(err.message)
  }
}

const handleForward = async () => {
  try {
    await post(`/vehicle-applications/${id.value}/forward`, {
      remark: forwardRemark.value,
      expectedVersion: detail.value.application.version
    })
    alert('送审成功，已流转至行政经理')
    showForwardModal.value = false
    forwardRemark.value = ''
    loadDetail()
  } catch (err: any) {
    alert(err.message)
  }
}

const openReviewModal = (action: 'archive' | 'return') => {
  reviewAction.value = action
  reviewRemark.value = ''
  showReviewModal.value = true
}

const handleReview = async () => {
  if (reviewAction.value === 'return' && !reviewRemark.value.trim()) {
    alert('请填写退回原因')
    return
  }
  try {
    await post(`/vehicle-applications/${id.value}/review`, {
      action: reviewAction.value,
      remark: reviewRemark.value,
      expectedVersion: detail.value.application.version
    })
    alert(reviewAction.value === 'archive' ? '归档成功' : '退回成功')
    showReviewModal.value = false
    loadDetail()
  } catch (err: any) {
    alert(err.message)
  }
}

const handleRedraft = async () => {
  if (!confirm('确定要将此申请单重新编辑吗？')) return
  try {
    await post(`/vehicle-applications/${id.value}/redraft`, {
      expectedVersion: detail.value.application.version
    })
    alert('已转为草稿状态，可以重新编辑')
    loadDetail()
  } catch (err: any) {
    alert(err.message)
  }
}

const openEditForm = () => {
  const app = detail.value.application
  editForm.value = {
    applicant_dept: app.applicant_dept || '',
    applicant_name: app.applicant_name || '',
    applicant_phone: app.applicant_phone || '',
    use_date: app.use_date || '',
    start_time: app.start_time || '',
    end_time: app.end_time || '',
    start_location: app.start_location || '',
    end_location: app.end_location || '',
    passenger_count: app.passenger_count || '',
    use_reason: app.use_reason || '',
    vehicle_plate: app.vehicle_plate || '',
    driver_name: app.driver_name || '',
    dispatch_remark: app.dispatch_remark || '',
    dispatch_time: app.dispatch_time || '',
    start_mileage: app.start_mileage ?? '',
    end_mileage: app.end_mileage ?? '',
    total_mileage: app.total_mileage ?? '',
    mileage_evidence: app.mileage_evidence || '',
    toll_fee: app.toll_fee ?? '',
    parking_fee: app.parking_fee ?? '',
    other_fee: app.other_fee ?? '',
    mileage_remark: app.mileage_remark || '',
    audit_remark: ''
  }
  showEditForm.value = true
}

const handleSaveEdit = async () => {
  editSaving.value = true
  try {
    const cleaned: any = {}
    for (const [key, val] of Object.entries(editForm.value)) {
      if (val !== '' && val !== null && val !== undefined) {
        cleaned[key] = val
      }
    }
    await put(`/vehicle-applications/${id.value}`, cleaned, {
      headers: { 'X-Expected-Version': String(detail.value.application.version) }
    })
    alert('保存成功')
    showEditForm.value = false
    loadDetail()
  } catch (err: any) {
    alert(err.message)
  } finally {
    editSaving.value = false
  }
}

watch(() => currentUser.value, () => {
  if (currentUser.value) {
    loadDetail()
  }
}, { immediate: true })
</script>

<template>
  <div>
    <AppHeader />
    <div class="container">
      <div v-if="loading" class="loading">加载中...</div>

      <div v-else-if="!detail" class="empty-state">
        <div class="empty-state-icon">❌</div>
        <div class="empty-state-text">用车申请单不存在</div>
      </div>

      <div v-else>
        <div class="card">
          <div class="card-header">
            <div>
              <h2 style="margin-bottom: 8px;">
                📋 用车申请单详情
                <span style="font-size: 14px; color: #6b7280; font-weight: normal;">
                  {{ detail.application.application_no }}
                </span>
              </h2>
              <div style="display: flex; gap: 16px; align-items: center;">
                <span :class="['status-badge', statusClass(detail.application.status)]">
                  {{ detail.application.status }}
                </span>
                <span style="font-size: 13px; color: #6b7280;">
                  版本号：v{{ detail.application.version }}
                </span>
                <span v-if="detail.application.current_handler_name" style="font-size: 13px; color: #6b7280;">
                  当前处理人：{{ detail.application.current_handler_name }}
                </span>
                <span v-if="detail.application.import_source" style="font-size: 13px; color: #6b7280;">
                  来源：{{ detail.application.import_source }}
                  <span v-if="detail.application.import_batch_no">({{ detail.application.import_batch_no }})</span>
                </span>
              </div>
            </div>
            <div style="display: flex; gap: 8px; flex-wrap: wrap;">
              <button v-if="canEdit" class="btn btn-default" @click="openEditForm">
                ✏️ 维护数据
              </button>
              <button v-if="canSubmit" class="btn btn-primary" @click="handleSubmit">
                提交复核
              </button>
              <button v-if="canForward" class="btn btn-info" @click="showForwardModal = true; forwardRemark = ''">
                核对通过，送审行政经理
              </button>
              <button v-if="canReturn" class="btn btn-warning" @click="openReviewModal('return')">
                退回
              </button>
              <button v-if="canArchive" class="btn btn-success" @click="openReviewModal('archive')">
                归档确认
              </button>
              <button v-if="canRedraft" class="btn btn-primary" @click="handleRedraft">
                重新编辑
              </button>
              <button class="btn btn-default" @click="navigateTo('/')">
                返回列表
              </button>
            </div>
          </div>

          <div v-if="detail.application.exception_type" class="alert" :class="{
            'alert-error': detail.application.exception_type === '退回' || detail.application.exception_type === '并发冲突',
            'alert-warning': detail.application.exception_type === '缺材料' || detail.application.exception_type === '逾期' || detail.application.exception_type === '数据不一致'
          }">
            <strong>⚠️ 异常类型：{{ detail.application.exception_type }}</strong>
            <div style="margin-top: 8px;">
              <template v-if="detail.application.exception_type === '缺材料'">
                <p>{{ detail.application.exception_remark }}</p>
                <p style="margin-top: 4px; font-size: 13px;">
                  需要补充的材料包括但不限于：油费发票、高速通行记录、行程拍照、停车费凭证等
                </p>
              </template>
              <template v-else>
                {{ detail.application.exception_remark }}
              </template>
            </div>
          </div>

          <nav class="nav-tabs" style="margin-top: 20px;">
            <button :class="['nav-tab', { active: activeTab === 'basic' }]" @click="activeTab = 'basic'">
              📝 基本信息
            </button>
            <button :class="['nav-tab', { active: activeTab === 'dispatch' }]" @click="activeTab = 'dispatch'">
              🚗 车辆调度
            </button>
            <button :class="['nav-tab', { active: activeTab === 'mileage' }]" @click="activeTab = 'mileage'">
              📊 里程回写
            </button>
            <button :class="['nav-tab', { active: activeTab === 'diff' }]" @click="activeTab = 'diff'">
              🔄 数据差异
            </button>
            <button :class="['nav-tab', { active: activeTab === 'versions' }]" @click="activeTab = 'versions'">
              📚 版本历史
            </button>
            <button :class="['nav-tab', { active: activeTab === 'audit' }]" @click="activeTab = 'audit'">
              📝 审计轨迹
            </button>
          </nav>

          <div v-show="activeTab === 'basic'">
            <div class="detail-section">
              <h3 class="section-title">🚗 用车申请信息</h3>
              <div class="detail-grid">
                <div class="detail-item">
                  <span class="detail-label">申请部门</span>
                  <span class="detail-value">{{ detail.application.applicant_dept }}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">申请人</span>
                  <span class="detail-value">{{ detail.application.applicant_name }}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">联系电话</span>
                  <span class="detail-value">{{ detail.application.applicant_phone || '-' }}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">用车日期</span>
                  <span class="detail-value">{{ detail.application.use_date }}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">使用时段</span>
                  <span class="detail-value">{{ detail.application.start_time }} - {{ detail.application.end_time }}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">乘车人数</span>
                  <span class="detail-value">{{ detail.application.passenger_count || '-' }} 人</span>
                </div>
                <div class="detail-item" style="grid-column: span 2;">
                  <span class="detail-label">出发地 → 目的地</span>
                  <span class="detail-value">{{ detail.application.start_location }} → {{ detail.application.end_location }}</span>
                </div>
                <div class="detail-item" style="grid-column: span 2;">
                  <span class="detail-label">用车事由</span>
                  <span class="detail-value">{{ detail.application.use_reason || '-' }}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">创建人</span>
                  <span class="detail-value">{{ detail.application.created_by_name }}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">创建时间</span>
                  <span class="detail-value">{{ detail.application.created_at?.slice(0, 16) }}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">当前处理人</span>
                  <span class="detail-value">{{ detail.application.current_handler_name || '-' }}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">更新时间</span>
                  <span class="detail-value">{{ detail.application.updated_at?.slice(0, 16) }}</span>
                </div>
              </div>
            </div>
          </div>

          <div v-show="activeTab === 'dispatch'">
            <div class="detail-section">
              <h3 class="section-title">🚙 车辆调度信息</h3>
              <div v-if="!detail.application.vehicle_plate" class="empty-state" style="padding: 40px;">
                <div class="empty-state-icon">⏳</div>
                <div class="empty-state-text">暂未安排车辆</div>
                <div class="empty-state-hint">请等待后勤主管安排车辆调度</div>
              </div>
              <div v-else class="detail-grid">
                <div class="detail-item">
                  <span class="detail-label">车牌号</span>
                  <span class="detail-value">{{ detail.application.vehicle_plate }}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">驾驶员</span>
                  <span class="detail-value">{{ detail.application.driver_name }}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">调度时间</span>
                  <span class="detail-value">{{ detail.application.dispatch_time || '-' }}</span>
                </div>
                <div class="detail-item" style="grid-column: span 2;">
                  <span class="detail-label">调度备注</span>
                  <span class="detail-value">{{ detail.application.dispatch_remark || '-' }}</span>
                </div>
              </div>
            </div>
          </div>

          <div v-show="activeTab === 'mileage'">
            <div class="detail-section">
              <h3 class="section-title">📊 里程回写信息</h3>
              <div v-if="detail.application.start_mileage === null && detail.application.end_mileage === null" class="empty-state" style="padding: 40px;">
                <div class="empty-state-icon">📝</div>
                <div class="empty-state-text">暂无里程回写数据</div>
                <div class="empty-state-hint">用车完成后请及时回写里程信息</div>
              </div>
              <div v-else>
                <div v-if="!detail.application.mileage_evidence" class="alert alert-warning">
                  <strong>⚠️ 缺少里程回写证据</strong>
                  <p style="margin-top: 8px;">请补充油费发票、高速通行记录、行程拍照等证明材料</p>
                </div>
                <div class="detail-grid">
                  <div class="detail-item">
                    <span class="detail-label">起始里程</span>
                    <span class="detail-value">{{ detail.application.start_mileage !== null ? detail.application.start_mileage + ' km' : '-' }}</span>
                  </div>
                  <div class="detail-item">
                    <span class="detail-label">结束里程</span>
                    <span class="detail-value">{{ detail.application.end_mileage !== null ? detail.application.end_mileage + ' km' : '-' }}</span>
                  </div>
                  <div class="detail-item">
                    <span class="detail-label">总里程</span>
                    <span class="detail-value" :style="{ color: detail.application.total_mileage && detail.application.start_mileage && detail.application.end_mileage && Math.abs(detail.application.end_mileage - detail.application.start_mileage - detail.application.total_mileage) > 1 ? '#ef4444' : '' }">
                      {{ detail.application.total_mileage !== null ? detail.application.total_mileage + ' km' : '-' }}
                      <span v-if="detail.application.start_mileage !== null && detail.application.end_mileage !== null" style="font-size: 12px; color: #6b7280;">
                        (计算值: {{ (detail.application.end_mileage - detail.application.start_mileage).toFixed(1) }} km)
                      </span>
                    </span>
                  </div>
                  <div class="detail-item">
                    <span class="detail-label">里程回写证据</span>
                    <span class="detail-value" :style="{ color: detail.application.mileage_evidence ? '' : '#ef4444' }">
                      {{ detail.application.mileage_evidence || '未上传' }}
                    </span>
                  </div>
                  <div class="detail-item">
                    <span class="detail-label">过路费</span>
                    <span class="detail-value">{{ detail.application.toll_fee !== null ? '¥ ' + detail.application.toll_fee : '-' }}</span>
                  </div>
                  <div class="detail-item">
                    <span class="detail-label">停车费</span>
                    <span class="detail-value">{{ detail.application.parking_fee !== null ? '¥ ' + detail.application.parking_fee : '-' }}</span>
                  </div>
                  <div class="detail-item">
                    <span class="detail-label">其他费用</span>
                    <span class="detail-value">{{ detail.application.other_fee !== null ? '¥ ' + detail.application.other_fee : '-' }}</span>
                  </div>
                  <div class="detail-item" style="grid-column: span 2;">
                    <span class="detail-label">里程备注</span>
                    <span class="detail-value">{{ detail.application.mileage_remark || '-' }}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div v-show="activeTab === 'diff'">
            <div class="detail-section">
              <h3 class="section-title">🔄 数据差异对比（导入来源 vs 线上记录）</h3>

              <div v-if="detail.importDiff && detail.importDiff.diffFields && detail.importDiff.diffFields.length > 0">
                <div class="alert alert-info" style="margin-bottom: 16px;">
                  ℹ️ 该申请单来源于批量导入「{{ detail.application.import_batch_no }}」，以下展示导入值与线上值的差异字段
                </div>
                <div class="data-table-container">
                  <table class="table">
                    <thead>
                      <tr>
                        <th>字段名</th>
                        <th>导入值</th>
                        <th>线上值</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr v-for="diff in detail.importDiff.diffFields" :key="diff.field">
                        <td><strong>{{ diff.label || diff.field }}</strong></td>
                        <td style="color: #2563eb;">{{ diff.importValue !== null && diff.importValue !== undefined ? diff.importValue : '(空)' }}</td>
                        <td style="color: #dc2626;">{{ diff.onlineValue !== null && diff.onlineValue !== undefined ? diff.onlineValue : '(空)' }}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <div v-if="detail.importDiff.importData" style="margin-top: 20px;">
                  <h4 style="margin-bottom: 8px; color: #374151;">📦 导入数据完整快照</h4>
                  <div class="detail-grid" style="font-size: 13px;">
                    <div v-for="(val, key) in detail.importDiff.importData" :key="key" class="detail-item">
                      <span class="detail-label">{{ key }}</span>
                      <span class="detail-value">{{ val !== null && val !== undefined ? val : '(空)' }}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div v-else-if="detail.versions.length >= 2">
                <div v-if="detail.application.import_source === '批量导入'" class="alert alert-info" style="margin-bottom: 16px;">
                  ℹ️ 该申请单来源于批量导入，导入数据与线上数据一致，以下展示历次版本的数据变更
                </div>
                <div v-for="(version, index) in detail.versions.slice().reverse().slice(0, 3)" :key="version.id" class="diff-view">
                  <h4 style="margin-bottom: 12px; color: #374151;">
                    v{{ version.version }} ({{ version.created_at?.slice(0, 16) }}) - {{ version.operator_name }}
                  </h4>
                  <div v-if="version.changed_fields && Object.keys(version.changed_fields).length > 0">
                    <div v-for="(values, field) in version.changed_fields" :key="field" class="diff-item">
                      <span class="diff-label">{{ field }}</span>
                      <span class="diff-old">{{ values.old !== null && values.old !== undefined ? values.old : '(空)' }}</span>
                      <span class="diff-new">{{ values.new !== null && values.new !== undefined ? values.new : '(空)' }}</span>
                    </div>
                  </div>
                  <div v-else style="color: #6b7280; font-size: 14px;">
                    仅状态变更：{{ version.status_before }} → {{ version.status_after }}
                  </div>
                  <div v-if="version.operation_remark" style="margin-top: 12px; padding-top: 12px; border-top: 1px solid #e5e7eb; color: #6b7280; font-size: 13px;">
                    💬 {{ version.operation_remark }}
                  </div>
                </div>
              </div>

              <div v-else class="empty-state" style="padding: 40px;">
                <div class="empty-state-icon">✅</div>
                <div class="empty-state-text">暂无数据差异</div>
                <div class="empty-state-hint">该申请单暂无修改记录或导入与线上数据一致</div>
              </div>
            </div>
          </div>

          <div v-show="activeTab === 'versions'">
            <div class="detail-section">
              <h3 class="section-title">📚 版本历史记录</h3>
              <div v-if="detail.versions.length === 0" class="empty-state" style="padding: 40px;">
                <div class="empty-state-icon">📭</div>
                <div class="empty-state-text">暂无版本记录</div>
              </div>
              <div v-else class="data-table-container">
                <table class="table">
                  <thead>
                    <tr>
                      <th>版本号</th>
                      <th>操作人</th>
                      <th>操作时间</th>
                      <th>状态变更</th>
                      <th>变更字段数</th>
                      <th>操作备注</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="version in detail.versions" :key="version.id">
                      <td><strong>v{{ version.version }}</strong></td>
                      <td>{{ version.operator_name }}</td>
                      <td>{{ version.created_at?.slice(0, 16) }}</td>
                      <td>
                        <span v-if="version.status_before && version.status_after">
                          {{ version.status_before }} → {{ version.status_after }}
                        </span>
                        <span v-else-if="version.status_before === version.status_after && version.status_before">
                          {{ version.status_before }}（处理人变更）
                        </span>
                        <span v-else class="status-badge status-draft">创建</span>
                      </td>
                      <td>{{ version.changed_fields ? Object.keys(version.changed_fields).length : 0 }} 个</td>
                      <td>{{ version.operation_remark || '-' }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div v-show="activeTab === 'audit'">
            <div class="detail-section">
              <h3 class="section-title">📝 审计轨迹</h3>
              <div v-if="detail.auditLogs.length === 0" class="empty-state" style="padding: 40px;">
                <div class="empty-state-icon">📭</div>
                <div class="empty-state-text">暂无审计记录</div>
              </div>
              <div v-else>
                <div v-for="(log, index) in detail.auditLogs" :key="log.id" class="audit-item">
                  <div class="audit-timeline">
                    <div class="audit-dot"></div>
                    <div v-if="index < detail.auditLogs.length - 1" class="audit-line"></div>
                  </div>
                  <div class="audit-content">
                    <div class="audit-header">
                      <span class="audit-operator">
                        {{ log.operator_name }}
                        <span style="font-size: 12px; color: #6b7280; font-weight: normal;">({{ log.operator_role }})</span>
                      </span>
                      <span class="audit-time">{{ log.created_at?.slice(0, 16) }}</span>
                    </div>
                    <div class="audit-operation">
                      <strong>{{ log.operation_type }}</strong>
                      <span style="color: #6b7280;"> · </span>
                      <span>{{ log.module }}</span>
                      <span v-if="log.status_before && log.status_after" style="color: #6b7280;">
                        · {{ log.status_before }} → {{ log.status_after }}
                      </span>
                    </div>
                    <div v-if="log.remark" class="audit-remark">
                      💬 {{ log.remark }}
                    </div>
                    <div v-if="log.failure_reason" class="audit-remark" style="background: #fef2f2; color: #b91c1c;">
                      ❌ {{ log.failure_reason }}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div v-if="showForwardModal" class="modal-overlay" @click.self="showForwardModal = false">
      <div class="modal">
        <div class="modal-header">
          <h3>核对通过，送审行政经理</h3>
          <button class="modal-close" @click="showForwardModal = false">&times;</button>
        </div>
        <div class="modal-body">
          <div class="alert alert-info">
            ℹ️ 确认核对完成，将此用车申请单送审给行政经理进行归档确认
          </div>
          <div class="form-group" style="margin-top: 16px;">
            <label>核对备注（选填）</label>
            <textarea v-model="forwardRemark" placeholder="请输入核对备注，如：车辆调度信息已核对、里程数据无误等"></textarea>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-default" @click="showForwardModal = false">取消</button>
          <button class="btn btn-info" @click="handleForward">确认送审</button>
        </div>
      </div>
    </div>

    <div v-if="showReviewModal" class="modal-overlay" @click.self="showReviewModal = false">
      <div class="modal">
        <div class="modal-header">
          <h3>{{ reviewAction === 'archive' ? '确认归档' : '退回修改' }}</h3>
          <button class="modal-close" @click="showReviewModal = false">&times;</button>
        </div>
        <div class="modal-body">
          <div v-if="reviewAction === 'archive'" class="alert alert-success">
            ✅ 确认将此用车申请单归档？归档后将无法修改。
          </div>
          <div v-else class="alert alert-warning">
            ⚠️ 请填写退回原因，以便行政专员修改。
          </div>
          <div class="form-group" style="margin-top: 16px;">
            <label>{{ reviewAction === 'archive' ? '备注（选填）' : '退回原因 <span class="required">*</span>' }}</label>
            <textarea v-model="reviewRemark" :placeholder="reviewAction === 'archive' ? '请输入归档备注' : '请详细说明退回原因...'"></textarea>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-default" @click="showReviewModal = false">取消</button>
          <button :class="['btn', reviewAction === 'archive' ? 'btn-success' : 'btn-danger']" @click="handleReview">
            {{ reviewAction === 'archive' ? '确认归档' : '确认退回' }}
          </button>
        </div>
      </div>
    </div>

    <div v-if="showEditForm" class="modal-overlay" @click.self="showEditForm = false">
      <div class="modal" style="max-width: 900px;">
        <div class="modal-header">
          <h3>✏️ 维护用车申请单数据</h3>
          <button class="modal-close" @click="showEditForm = false">&times;</button>
        </div>
        <div class="modal-body" style="max-height: 70vh; overflow-y: auto;">
          <h4 style="margin-bottom: 12px; color: #374151; border-bottom: 1px solid #e5e7eb; padding-bottom: 8px;">🚗 用车申请信息</h4>
          <div class="form-grid">
            <div class="form-group">
              <label>申请部门 <span class="required">*</span></label>
              <input v-model="editForm.applicant_dept" placeholder="如：市场部" />
            </div>
            <div class="form-group">
              <label>申请人 <span class="required">*</span></label>
              <input v-model="editForm.applicant_name" placeholder="如：刘市场" />
            </div>
            <div class="form-group">
              <label>联系电话</label>
              <input v-model="editForm.applicant_phone" placeholder="如：13800138001" />
            </div>
            <div class="form-group">
              <label>用车日期 <span class="required">*</span></label>
              <input type="date" v-model="editForm.use_date" />
            </div>
            <div class="form-group">
              <label>开始时间 <span class="required">*</span></label>
              <input type="time" v-model="editForm.start_time" />
            </div>
            <div class="form-group">
              <label>结束时间 <span class="required">*</span></label>
              <input type="time" v-model="editForm.end_time" />
            </div>
            <div class="form-group">
              <label>出发地 <span class="required">*</span></label>
              <input v-model="editForm.start_location" placeholder="如：公司总部" />
            </div>
            <div class="form-group">
              <label>目的地 <span class="required">*</span></label>
              <input v-model="editForm.end_location" placeholder="如：会展中心" />
            </div>
            <div class="form-group">
              <label>乘车人数</label>
              <input type="number" v-model="editForm.passenger_count" placeholder="如：4" />
            </div>
            <div class="form-group">
              <label>用车事由</label>
              <input v-model="editForm.use_reason" placeholder="如：参加展会" />
            </div>
          </div>

          <h4 style="margin: 20px 0 12px; color: #374151; border-bottom: 1px solid #e5e7eb; padding-bottom: 8px;">🚙 车辆调度信息</h4>
          <div class="form-grid">
            <div class="form-group">
              <label>车牌号</label>
              <input v-model="editForm.vehicle_plate" placeholder="如：京A12345" />
            </div>
            <div class="form-group">
              <label>驾驶员</label>
              <input v-model="editForm.driver_name" placeholder="如：赵师傅" />
            </div>
            <div class="form-group">
              <label>调度备注</label>
              <input v-model="editForm.dispatch_remark" placeholder="调度说明" />
            </div>
            <div class="form-group">
              <label>调度时间</label>
              <input type="datetime-local" v-model="editForm.dispatch_time" />
            </div>
          </div>

          <h4 style="margin: 20px 0 12px; color: #374151; border-bottom: 1px solid #e5e7eb; padding-bottom: 8px;">📊 里程回写信息</h4>
          <div class="form-grid">
            <div class="form-group">
              <label>起始里程(km)</label>
              <input type="number" v-model="editForm.start_mileage" placeholder="如：12500" />
            </div>
            <div class="form-group">
              <label>结束里程(km)</label>
              <input type="number" v-model="editForm.end_mileage" placeholder="如：12680" />
            </div>
            <div class="form-group">
              <label>总里程(km)</label>
              <input type="number" v-model="editForm.total_mileage" placeholder="如：180" />
            </div>
            <div class="form-group">
              <label>里程回写证据</label>
              <input v-model="editForm.mileage_evidence" placeholder="如：inv_20260610_001" />
            </div>
            <div class="form-group">
              <label>过路费(元)</label>
              <input type="number" v-model="editForm.toll_fee" placeholder="如：45" />
            </div>
            <div class="form-group">
              <label>停车费(元)</label>
              <input type="number" v-model="editForm.parking_fee" placeholder="如：30" />
            </div>
            <div class="form-group">
              <label>其他费用(元)</label>
              <input type="number" v-model="editForm.other_fee" placeholder="如：0" />
            </div>
            <div class="form-group">
              <label>里程备注</label>
              <input v-model="editForm.mileage_remark" placeholder="里程相关说明" />
            </div>
          </div>

          <h4 style="margin: 20px 0 12px; color: #374151; border-bottom: 1px solid #e5e7eb; padding-bottom: 8px;">📋 审计备注</h4>
          <div class="form-group">
            <label>修改说明</label>
            <textarea v-model="editForm.audit_remark" placeholder="请说明本次修改的内容或原因" style="height: 80px;"></textarea>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-default" @click="showEditForm = false">取消</button>
          <button class="btn btn-primary" :disabled="editSaving" @click="handleSaveEdit">
            {{ editSaving ? '保存中...' : '保存修改' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
