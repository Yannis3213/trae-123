import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { ConfirmationForm, FormEvidence, AuditTrail, FormStatus } from '@/types'
import {
  getConfirmationForms,
  getConfirmationForm,
  rectifyForm,
  processForm,
  reviewForm,
  uploadEvidence,
  getEvidenceList,
  getFormAuditTrails,
} from '@/api/confirmation'
import type { ConfirmationListParams } from '@/api/confirmation'

export const useConfirmationStore = defineStore('confirmation', () => {
  const forms = ref<ConfirmationForm[]>([])
  const total = ref(0)
  const currentForm = ref<ConfirmationForm | null>(null)
  const evidenceList = ref<FormEvidence[]>([])
  const auditTrails = ref<AuditTrail[]>([])
  const loading = ref(false)

  async function fetchForms(params?: ConfirmationListParams) {
    loading.value = true
    try {
      const { data } = await getConfirmationForms(params || {})
      forms.value = data.items
      total.value = data.total
    } finally {
      loading.value = false
    }
  }

  async function fetchForm(id: number) {
    loading.value = true
    try {
      const { data } = await getConfirmationForm(id)
      currentForm.value = data
    } finally {
      loading.value = false
    }
  }

  async function fetchEvidence(id: number) {
    const { data } = await getEvidenceList(id)
    evidenceList.value = data.items || []
  }

  async function fetchAuditTrails(id: number) {
    const { data } = await getFormAuditTrails(id)
    auditTrails.value = data.items || []
  }

  async function doRectify(id: number, payload: { evidence_ids?: string; exception_reason?: string }) {
    const { data } = await rectifyForm(id, payload)
    return data
  }

  async function doProcess(id: number, payload: { reject?: boolean; evidence_ids?: string; exception_reason?: string }) {
    const { data } = await processForm(id, payload)
    return data
  }

  async function doReview(id: number, payload: { reject?: boolean; evidence_ids?: string; exception_reason?: string }) {
    const { data } = await reviewForm(id, payload)
    return data
  }

  async function doUploadEvidence(id: number, file: File) {
    const { data } = await uploadEvidence(id, {
      file_name: file.name,
      file_path: `/uploads/${Date.now()}_${file.name}`,
    })
    return data
  }

  function canRectify(status: FormStatus, userRole: string) {
    return userRole === 'registrar' && ['draft', 'pending_rectify', 'rectifying', 'rejected'].includes(status)
  }

  function canProcess(status: FormStatus, userRole: string) {
    return userRole === 'supervisor' && ['pending_process', 'processing'].includes(status)
  }

  function canReview(status: FormStatus, userRole: string) {
    return userRole === 'reviewer' && ['pending_review', 'reviewing'].includes(status)
  }

  return {
    forms,
    total,
    currentForm,
    evidenceList,
    auditTrails,
    loading,
    fetchForms,
    fetchForm,
    fetchEvidence,
    fetchAuditTrails,
    doRectify,
    doProcess,
    doReview,
    doUploadEvidence,
    canRectify,
    canProcess,
    canReview,
  }
})
