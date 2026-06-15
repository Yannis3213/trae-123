<template>
  <div>
    <div class="page-header">
      <div>
        <div class="page-title">
          <button class="btn btn-default" style="margin-right:12px; padding:4px 10px;" @click="$router.back()">← 返回</button>
          住院护理单详情
          <span :class="['tag', 'tag-' + (detail?.status || 'pending').toLowerCase()]" style="margin-left:10px;">
            {{ detail?.statusText }}
          </span>
          <span v-if="detail?.is_overdue" class="tag tag-overdue" style="margin-left:6px;">超时</span>
          <span v-if="detail?.is_material_missing" class="tag tag-missing" style="margin-left:6px;">缺材料</span>
          <span v-if="detail?.version > 1" class="tag" style="background:#e9d5ff;color:#5b21b6;margin-left:6px;">v{{ detail.version }}</span>
        </div>
        <div class="page-subtitle">
          {{ detail?.order_no }} · {{ detail?.pet_name }} · 创建于 {{ detail?.created_at }}
        </div>
      </div>
      <div class="flex gap-2">
        <button v-if="canReject" class="btn btn-warning" @click="showRejectModal = true">↩️ 退回补正</button>
        <button v-if="canAccept" class="btn btn-primary" @click="handleAction('accept')">📌 接单受理</button>
        <button v-if="canVerify" class="btn btn-success" @click="handleAction('verify')">✅ 验收通过</button>
        <button v-if="canArchive" class="btn btn-success" @click="handleAction('archive')">📁 复核归档</button>
      </div>
    </div>

    <div class="grid grid-cols-3 gap-4 mb-4">
      <div class="card" style="grid-column: span 2;">
        <div class="list-section-title">🏥 宠物与入院信息</div>
        <div class="info-grid">
          <div><div class="info-item-label">宠物名称</div><div class="info-item-value">{{ detail?.pet_name }}</div></div>
          <div><div class="info-item-label">类型/品种</div><div class="info-item-value">{{ detail?.pet_type }} · {{ detail?.pet_breed || '-' }}</div></div>
          <div><div class="info-item-label">性别/年龄</div><div class="info-item-value">{{ detail?.pet_gender || '-' }} · {{ detail?.pet_age || '-' }}</div></div>
          <div><div class="info-item-label">体重</div><div class="info-item-value">{{ detail?.pet_weight || '-' }}</div></div>
          <div><div class="info-item-label">主人姓名</div><div class="info-item-value">{{ detail?.owner_name }}</div></div>
          <div><div class="info-item-label">联系电话</div><div class="info-item-value">{{ detail?.owner_phone }}</div></div>
          <div><div class="info-item-label">入院时间</div><div class="info-item-value">{{ detail?.admit_date }}</div></div>
          <div><div class="info-item-label">预计出院</div><div class="info-item-value">{{ detail?.expected_discharge_date || '-' }}</div></div>
          <div><div class="info-item-label">初步诊断</div><div class="info-item-value">{{ detail?.primary_diagnosis }}</div></div>
          <div><div class="info-item-label">主治兽医</div><div class="info-item-value">{{ detail?.attending_vet || '-' }}</div></div>
          <div><div class="info-item-label">护理级别</div><div class="info-item-value">{{ detail?.nursing_level || '-' }}</div></div>
          <div><div class="info-item-label">病区/笼位</div><div class="info-item-value">{{ detail?.ward || '-' }} / {{ detail?.cage_no || '-' }}</div></div>
        </div>
      </div>
      <div class="card">
        <div class="list-section-title">📈 状态与流转</div>
        <div class="timeline">
          <div v-for="p in processRecords" :key="p.id" class="timeline-item">
            <div class="timeline-time">{{ p.created_at }} · v{{ p.version_after }}</div>
            <div class="timeline-action">
              <span :class="'role-tag role-' + p.operator_role" style="font-size:11px;">{{ p.operator_name || p.operator }}</span>
              {{ p.action }}
              <span v-if="p.to_status" :class="['tag', 'tag-' + p.to_status.toLowerCase(), 'mt-2']" style="font-size:11px;">
                → {{ statusText(p.to_status) }}
              </span>
            </div>
            <div v-if="p.remark" class="timeline-remark">{{ p.remark }}</div>
            <div v-if="p.evidence_checked" class="timeline-remark text-primary">
              🔍 证据核对: {{ p.evidence_checked }}
            </div>
          </div>
          <div v-if="!processRecords.length" class="text-gray text-sm">暂无处理记录</div>
        </div>
      </div>
    </div>

    <div class="tabs">
      <button :class="['tab', { 'tab-active': tab === 'evidence' }]" @click="tab = 'evidence'">📎 证据附件 ({{ detail?.attach_count || attachments.length }})</button>
      <button :class="['tab', { 'tab-active': tab === 'nursing' }]" @click="tab = 'nursing'">📝 护理记录 ({{ nursingRecords.length }})</button>
      <button :class="['tab', { 'tab-active': tab === 'medication' }]" @click="tab = 'medication'">💊 用药记录 ({{ medicationRecords.length }})</button>
      <button :class="['tab', { 'tab-active': tab === 'discharge' }]" @click="tab = 'discharge'">🏠 出院确认</button>
      <button :class="['tab', { 'tab-active': tab === 'audit' }]" @click="tab = 'audit'">🔍 审计追溯</button>
    </div>

    <div v-show="tab === 'evidence'" class="card">
      <div class="flex justify-between items-center mb-3">
        <div class="list-section-title" style="margin-bottom:0;">📎 证据附件列表</div>
        <button v-if="detail?.status !== 'ARCHIVED'" class="btn btn-primary" @click="showAttachModal = true">＋ 上传证据</button>
      </div>
      <table>
        <thead>
          <tr><th>文件名称</th><th>证据类型</th><th>大小</th><th>上传人</th><th>上传时间</th></tr>
        </thead>
        <tbody>
          <tr v-for="a in attachments" :key="a.id">
            <td class="font-medium">{{ a.file_name }}</td>
            <td><span class="tag" style="background:#e0e7ff;color:#3730a3;">{{ a.evidence_type }}</span></td>
            <td class="text-sm text-gray">{{ (a.file_size/1024).toFixed(1) }} KB</td>
            <td>{{ a.uploader_name || a.upload_by }}</td>
            <td class="text-sm text-gray">{{ a.uploaded_at }}</td>
          </tr>
          <tr v-if="!attachments.length"><td colspan="5"><div class="empty-state"><div class="empty-icon">📎</div>暂无附件</div></td></tr>
        </tbody>
      </table>
      <div class="mt-3 text-sm text-gray">
        <b>必填证据要求：</b>
        接单 → <span class="text-primary">入院文书</span>；
        验收 → <span class="text-primary">用药记录（过程核对）</span>；
        归档 → <span class="text-primary">入院文书、检验报告、出院文书</span>
      </div>
    </div>

    <div v-show="tab === 'nursing'" class="card">
      <div class="flex justify-between items-center mb-3">
        <div class="list-section-title" style="margin-bottom:0;">📝 住院护理记录</div>
        <button v-if="detail?.status !== 'ARCHIVED'" class="btn btn-primary" @click="showNursingModal = true">＋ 添加护理记录</button>
      </div>
      <table>
        <thead>
          <tr><th>记录时间</th><th>记录类型</th><th>内容</th><th>体征</th><th>记录人</th></tr>
        </thead>
        <tbody>
          <tr v-for="n in nursingRecords" :key="n.id">
            <td class="text-sm">{{ n.record_time }}</td>
            <td>{{ n.record_type }}</td>
            <td style="max-width:360px;">{{ n.content }}</td>
            <td class="text-xs">
              <div v-if="n.temperature">体温: {{ n.temperature }}℃</div>
              <div v-if="n.heart_rate">心率: {{ n.heart_rate }}/分</div>
              <div v-if="n.respiration">呼吸: {{ n.respiration }}/分</div>
              <div v-if="n.mental_status">精神: {{ n.mental_status }}</div>
            </td>
            <td>{{ n.recorder_name || n.recorded_by }}</td>
          </tr>
          <tr v-if="!nursingRecords.length"><td colspan="5"><div class="empty-state"><div class="empty-icon">📝</div>暂无护理记录</div></td></tr>
        </tbody>
      </table>
    </div>

    <div v-show="tab === 'medication'" class="card">
      <div class="flex justify-between items-center mb-3">
        <div class="list-section-title" style="margin-bottom:0;">💊 用药记录（过程核对）</div>
        <button v-if="detail?.status !== 'ARCHIVED'" class="btn btn-primary" @click="showMedModal = true">＋ 添加用药</button>
      </div>
      <div v-if="unverifiedCount > 0" style="padding:10px 14px; background:#fff7ed; border:1px solid #fed7aa; border-radius:6px; margin-bottom:14px;"
        class="text-sm text-warning">
        ⚠️ 还有 <b>{{ unverifiedCount }}</b> 条用药记录未核对，需主管核对后才能验收通过
      </div>
      <table>
        <thead>
          <tr><th>药品名称</th><th>剂量</th><th>给药途径</th><th>给药时间</th><th>执行人</th><th>核对状态</th><th>操作</th></tr>
        </thead>
        <tbody>
          <tr v-for="m in medicationRecords" :key="m.id">
            <td class="font-medium">{{ m.medicine_name }}</td>
            <td>{{ m.dosage }}</td>
            <td>{{ m.administration || '-' }}</td>
            <td class="text-sm">{{ m.admin_time }}</td>
            <td>{{ m.admin_name || m.administered_by }}</td>
            <td>
              <span v-if="m.verification_status === 'VERIFIED'" class="tag" style="background:#d1fae5;color:#065f46;">已核对</span>
              <span v-else class="tag tag-pending">待核对</span>
            </td>
            <td>
              <button v-if="m.verification_status !== 'VERIFIED' && canVerifyMed" class="btn btn-success"
                style="padding:4px 10px; font-size:12px;" @click="verifyMed(m.id)">
                核对
              </button>
            </td>
          </tr>
          <tr v-if="!medicationRecords.length"><td colspan="7"><div class="empty-state"><div class="empty-icon">💊</div>暂无用药记录</div></td></tr>
        </tbody>
      </table>
    </div>

    <div v-show="tab === 'discharge'" class="card">
      <div class="flex justify-between items-center mb-3">
        <div class="list-section-title" style="margin-bottom:0;">🏠 出院确认（最终证据）</div>
        <button v-if="!detail?.discharge && canDischarge" class="btn btn-primary" @click="showDischargeModal = true">＋ 出院确认</button>
      </div>
      <div v-if="detail?.discharge">
        <div class="info-grid">
          <div><div class="info-item-label">出院日期</div><div class="info-item-value">{{ detail.discharge.discharge_date }}</div></div>
          <div><div class="info-item-label">出院诊断</div><div class="info-item-value">{{ detail.discharge.discharge_diagnosis }}</div></div>
          <div style="grid-column: span 2;">
            <div class="info-item-label">治疗总结</div>
            <div class="info-item-value">{{ detail.discharge.treatment_summary || '-' }}</div>
          </div>
          <div style="grid-column: span 2;">
            <div class="info-item-label">出院医嘱</div>
            <div class="info-item-value">{{ detail.discharge.discharge_advice || '-' }}</div>
          </div>
          <div><div class="info-item-label">兽医签字</div><div class="info-item-value">✍️ {{ detail.discharge.vet_signature }}</div></div>
          <div><div class="info-item-label">主人签字</div><div class="info-item-value">{{ detail.discharge.owner_signature || '待确认' }}</div></div>
          <div><div class="info-item-label">确认人</div><div class="info-item-value">{{ detail.discharge.confirmed_by }}</div></div>
          <div><div class="info-item-label">确认时间</div><div class="info-item-value">{{ detail.discharge.confirmed_at }}</div></div>
        </div>
      </div>
      <div v-else class="empty-state">
        <div class="empty-icon">🏠</div>
        <div>尚未完成出院确认</div>
        <div class="text-xs text-gray mt-2">出院确认是归档的前置条件，属于最终证据</div>
      </div>
    </div>

    <div v-show="tab === 'audit'" class="card">
      <div class="list-section-title">🔍 审计追溯（含异常拦截原因）</div>
      <table>
        <thead>
          <tr><th>时间</th><th>操作</th><th>结果</th><th>原因</th><th>详情</th><th>操作人</th></tr>
        </thead>
        <tbody>
          <tr v-for="a in auditLogs" :key="a.id">
            <td class="text-sm">{{ a.created_at }}</td>
            <td>{{ a.action }}</td>
            <td>
              <span v-if="a.result === 'SUCCESS'" class="tag" style="background:#d1fae5;color:#065f46;">成功</span>
              <span v-else-if="a.result === 'WARN'" class="tag tag-missing">警告</span>
              <span v-else-if="a.result === 'PARTIAL'" class="tag tag-pending">部分成功</span>
              <span v-else class="tag tag-overdue">失败</span>
            </td>
            <td class="text-danger" style="max-width:280px;">{{ a.reason || '-' }}</td>
            <td class="text-sm text-gray" style="max-width:280px;">{{ a.details || '-' }}</td>
            <td>
              <span :class="'role-tag role-' + a.operator_role" style="font-size:11px;">{{ a.operator_name || a.operator }}</span>
            </td>
          </tr>
          <tr v-if="!auditLogs.length"><td colspan="6"><div class="empty-state"><div class="empty-icon">🔍</div>暂无审计记录</div></td></tr>
        </tbody>
      </table>
    </div>

    <div v-if="detail?.import_batch_id" class="mt-3 card">
      <div class="list-section-title">📦 导入台账信息</div>
      <div class="grid grid-cols-4 gap-4 text-sm">
        <div><div class="info-item-label">导入批次号</div><div class="info-item-value font-mono">{{ detail.import_batch_id }}</div></div>
        <div><div class="info-item-label">来源</div><div class="info-item-value">{{ detail.import_source }}</div></div>
        <div><div class="info-item-label">是否离线</div><div class="info-item-value">{{ detail.is_offline_import ? '是（离线台账）' : '否（线上登记）' }}</div></div>
        <div><div class="info-item-label">差异校验</div>
          <div class="info-item-value" :class="detail.is_material_missing ? 'text-danger' : 'text-success'">
            {{ detail.is_material_missing ? '⚠️ 已检测到材料差异' : '✅ 校验通过' }}
          </div>
        </div>
      </div>
    </div>

    <div v-if="showAttachModal" class="modal-overlay" @click.self="showAttachModal=false">
      <div class="modal" style="max-width:500px;">
        <div class="modal-header"><div class="modal-title">📎 上传证据附件</div><button class="modal-close" @click="showAttachModal=false">×</button></div>
        <div class="modal-body">
          <div class="form-group">
            <label class="form-label">文件名称 *</label>
            <input v-model="attachForm.file_name" class="form-input" placeholder="如：入院同意书.pdf" />
          </div>
          <div class="form-group">
            <label class="form-label">证据类型 *</label>
            <select v-model="attachForm.evidence_type" class="form-select">
              <option value="">请选择</option>
              <option>入院文书</option><option>检验报告</option><option>影像资料</option>
              <option>手术文书</option><option>监护记录</option><option>出院文书</option><option>其他</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">文件大小 (字节)</label>
            <input v-model.number="attachForm.file_size" type="number" class="form-input" placeholder="245000" />
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-default" @click="showAttachModal=false">取消</button>
          <button class="btn btn-primary" @click="addAttach">上传</button>
        </div>
      </div>
    </div>

    <div v-if="showNursingModal" class="modal-overlay" @click.self="showNursingModal=false">
      <div class="modal" style="max-width:580px;">
        <div class="modal-header"><div class="modal-title">📝 添加护理记录</div><button class="modal-close" @click="showNursingModal=false">×</button></div>
        <div class="modal-body">
          <div class="grid grid-cols-2 gap-3">
            <div class="form-group">
              <label class="form-label">记录时间 *</label>
              <input v-model="nursingForm.record_time" type="datetime-local" class="form-input" />
            </div>
            <div class="form-group">
              <label class="form-label">记录类型 *</label>
              <select v-model="nursingForm.record_type" class="form-select">
                <option value="">请选择</option>
                <option>生命体征</option><option>晨间护理</option><option>喂药记录</option>
                <option>输液记录</option><option>术前准备</option><option>术后观察</option>
                <option>疼痛评估</option><option>重症监护</option><option>其他</option>
              </select>
            </div>
            <div class="form-group"><label class="form-label">体温 (℃)</label><input v-model="nursingForm.temperature" class="form-input" /></div>
            <div class="form-group"><label class="form-label">心率 (次/分)</label><input v-model="nursingForm.heart_rate" class="form-input" /></div>
            <div class="form-group"><label class="form-label">呼吸 (次/分)</label><input v-model="nursingForm.respiration" class="form-input" /></div>
            <div class="form-group"><label class="form-label">精神状态</label>
              <select v-model="nursingForm.mental_status" class="form-select">
                <option value="">请选择</option><option>良好</option><option>一般</option>
                <option>萎靡</option><option>嗜睡</option><option>清醒</option><option>昏迷</option>
              </select>
            </div>
          </div>
          <div class="form-group">
            <label class="form-label">记录内容 *</label>
            <textarea v-model="nursingForm.content" class="form-textarea" rows="3"></textarea>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-default" @click="showNursingModal=false">取消</button>
          <button class="btn btn-primary" @click="addNursing">保存</button>
        </div>
      </div>
    </div>

    <div v-if="showMedModal" class="modal-overlay" @click.self="showMedModal=false">
      <div class="modal" style="max-width:540px;">
        <div class="modal-header"><div class="modal-title">💊 添加用药记录</div><button class="modal-close" @click="showMedModal=false">×</button></div>
        <div class="modal-body">
          <div class="grid grid-cols-2 gap-3">
            <div class="form-group">
              <label class="form-label">药品名称 *</label>
              <input v-model="medForm.medicine_name" class="form-input" />
            </div>
            <div class="form-group">
              <label class="form-label">剂量 *</label>
              <input v-model="medForm.dosage" class="form-input" placeholder="如：500mg / 10ml" />
            </div>
            <div class="form-group">
              <label class="form-label">给药途径</label>
              <select v-model="medForm.administration" class="form-select">
                <option value="">请选择</option><option>口服</option><option>皮下注射</option>
                <option>肌肉注射</option><option>静脉推注</option><option>静脉滴注</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">给药时间 *</label>
              <input v-model="medForm.admin_time" type="datetime-local" class="form-input" />
            </div>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-default" @click="showMedModal=false">取消</button>
          <button class="btn btn-primary" @click="addMed">保存</button>
        </div>
      </div>
    </div>

    <div v-if="showDischargeModal" class="modal-overlay" @click.self="showDischargeModal=false">
      <div class="modal" style="max-width:600px;">
        <div class="modal-header"><div class="modal-title">🏠 出院确认（最终证据）</div><button class="modal-close" @click="showDischargeModal=false">×</button></div>
        <div class="modal-body">
          <div class="grid grid-cols-2 gap-3">
            <div class="form-group">
              <label class="form-label">出院日期 *</label>
              <input v-model="disForm.discharge_date" type="date" class="form-input" />
            </div>
            <div class="form-group">
              <label class="form-label">兽医签字 *</label>
              <input v-model="disForm.vet_signature" class="form-input" placeholder="如：张医师" />
            </div>
          </div>
          <div class="form-group">
            <label class="form-label">出院诊断 *</label>
            <textarea v-model="disForm.discharge_diagnosis" class="form-textarea" rows="2"></textarea>
          </div>
          <div class="form-group">
            <label class="form-label">治疗总结</label>
            <textarea v-model="disForm.treatment_summary" class="form-textarea" rows="2"></textarea>
          </div>
          <div class="form-group">
            <label class="form-label">出院医嘱</label>
            <textarea v-model="disForm.discharge_advice" class="form-textarea" rows="2"></textarea>
          </div>
          <div class="form-group">
            <label class="form-label">主人签字</label>
            <input v-model="disForm.owner_signature" class="form-input" placeholder="主人确认签字" />
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-default" @click="showDischargeModal=false">取消</button>
          <button class="btn btn-primary" @click="addDischarge">确认出院</button>
        </div>
      </div>
    </div>

    <div v-if="showRejectModal" class="modal-overlay" @click.self="showRejectModal=false">
      <div class="modal" style="max-width:500px;">
        <div class="modal-header"><div class="modal-title">↩️ 退回补正（进入审计备注）</div><button class="modal-close" @click="showRejectModal=false">×</button></div>
        <div class="modal-body">
          <div class="form-group">
            <label class="form-label">退回原因 *</label>
            <textarea v-model="rejectForm.reason" class="form-textarea" rows="4" placeholder="请详细描述退回原因，便于登记员补正；该原因会写入审计备注"></textarea>
          </div>
          <div class="form-group">
            <label class="form-label">补充说明</label>
            <textarea v-model="rejectForm.remark" class="form-textarea" rows="2"></textarea>
          </div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-default" @click="showRejectModal=false">取消</button>
          <button class="btn btn-warning" @click="handleAction('reject')">确认退回</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, computed, inject, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { useUserStore } from '../stores/user'
import request from '../utils/request'

const route = useRoute()
const userStore = useUserStore()
const toast = inject('toast')

const id = route.params.id
const detail = ref(null)
const attachments = ref([])
const nursingRecords = ref([])
const medicationRecords = ref([])
const processRecords = ref([])
const auditLogs = ref([])
const tab = ref('evidence')

const canAccept = computed(() => userStore.role === 'VET' && detail.value?.status === 'PENDING')
const canReject = computed(() =>
  (userStore.role === 'VET' && ['PENDING', 'ACCEPTED'].includes(detail.value?.status || '')) ||
  (userStore.role === 'SUPERVISOR' && ['ACCEPTED', 'VERIFIED'].includes(detail.value?.status || '')) ||
  (userStore.role === 'DIRECTOR' && detail.value?.status === 'VERIFIED')
)
const canVerify = computed(() => userStore.role === 'SUPERVISOR' && detail.value?.status === 'ACCEPTED')
const canArchive = computed(() => userStore.role === 'DIRECTOR' && detail.value?.status === 'VERIFIED')
const canVerifyMed = computed(() => ['SUPERVISOR', 'VET'].includes(userStore.role))
const canDischarge = computed(() => userStore.role === 'VET' && detail.value?.status !== 'ARCHIVED')

const unverifiedCount = computed(() => medicationRecords.value.filter(m => m.verification_status !== 'VERIFIED').length)

const showAttachModal = ref(false)
const showNursingModal = ref(false)
const showMedModal = ref(false)
const showDischargeModal = ref(false)
const showRejectModal = ref(false)

const attachForm = reactive({ file_name: '', evidence_type: '', file_size: 0 })
const nursingForm = reactive({ record_time: '', record_type: '', content: '', temperature: '', heart_rate: '', respiration: '', mental_status: '' })
const medForm = reactive({ medicine_name: '', dosage: '', administration: '', admin_time: '' })
const disForm = reactive({ discharge_date: '', discharge_diagnosis: '', treatment_summary: '', discharge_advice: '', vet_signature: '', owner_signature: '' })
const rejectForm = reactive({ reason: '', remark: '' })

function statusText(s) {
  const m = { PENDING: '待接单', ACCEPTED: '已接单', VERIFIED: '验收通过', ARCHIVED: '已归档' }
  return m[s] || s
}

async function loadDetail() {
  try {
    const res = await request.get(`/orders/${id}`)
    if (res.code === 200) {
      detail.value = res.data
      attachments.value = res.data.attachments || []
      nursingRecords.value = res.data.nursingRecords || []
      medicationRecords.value = res.data.medicationRecords || []
      processRecords.value = res.data.processRecords || []
      auditLogs.value = res.data.auditLogs || []
    }
  } catch (e) {
    toast.error(e.message || '加载失败')
  }
}

async function handleAction(action) {
  let body = { version: detail.value.version }
  if (action === 'reject') {
    if (!rejectForm.reason) { toast.warning('请填写退回原因'); return }
    body.reason = rejectForm.reason
    body.remark = rejectForm.remark
  }
  try {
    await request.post(`/orders/${id}/action/${action}`, body)
    const tips = { accept: '接单成功', reject: '退回补正成功', verify: '验收通过', archive: '复核归档成功' }
    toast.success(tips[action])
    showRejectModal.value = false
    Object.assign(rejectForm, { reason: '', remark: '' })
    loadDetail()
  } catch (e) {
    toast.error(e.message || '操作失败')
  }
}

async function addAttach() {
  if (!attachForm.file_name || !attachForm.evidence_type) { toast.warning('请填写必填项'); return }
  try {
    await request.post(`/orders/${id}/attachment`, attachForm)
    toast.success('附件上传成功')
    showAttachModal.value = false
    Object.assign(attachForm, { file_name: '', evidence_type: '', file_size: 0 })
    loadDetail()
  } catch (e) { toast.error(e.message || '上传失败') }
}

async function addNursing() {
  if (!nursingForm.record_time || !nursingForm.record_type || !nursingForm.content) {
    toast.warning('请填写必填项'); return
  }
  try {
    await request.post(`/orders/${id}/nursing`, nursingForm)
    toast.success('护理记录已添加')
    showNursingModal.value = false
    Object.assign(nursingForm, { record_time: '', record_type: '', content: '', temperature: '', heart_rate: '', respiration: '', mental_status: '' })
    loadDetail()
  } catch (e) { toast.error(e.message) }
}

async function addMed() {
  if (!medForm.medicine_name || !medForm.dosage || !medForm.admin_time) {
    toast.warning('请填写必填项'); return
  }
  try {
    await request.post(`/orders/${id}/medication`, medForm)
    toast.success('用药记录已添加')
    showMedModal.value = false
    Object.assign(medForm, { medicine_name: '', dosage: '', administration: '', admin_time: '' })
    loadDetail()
  } catch (e) { toast.error(e.message) }
}

async function verifyMed(medId) {
  try {
    await request.post(`/orders/${id}/medication/${medId}/verify`)
    toast.success('用药已核对')
    loadDetail()
  } catch (e) { toast.error(e.message) }
}

async function addDischarge() {
  if (!disForm.discharge_date || !disForm.discharge_diagnosis || !disForm.vet_signature) {
    toast.warning('请填写必填项'); return
  }
  try {
    await request.post(`/orders/${id}/discharge`, disForm)
    toast.success('出院确认已完成')
    showDischargeModal.value = false
    Object.assign(disForm, { discharge_date: '', discharge_diagnosis: '', treatment_summary: '', discharge_advice: '', vet_signature: '', owner_signature: '' })
    loadDetail()
  } catch (e) { toast.error(e.message) }
}

onMounted(() => {
  loadDetail()
  nursingForm.record_time = new Date().toISOString().slice(0, 16)
  medForm.admin_time = new Date().toISOString().slice(0, 16)
  disForm.discharge_date = new Date().toISOString().slice(0, 10)
})
</script>
