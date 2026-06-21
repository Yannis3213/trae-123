import axios, { AxiosInstance } from 'axios'
import type {
  User,
  ImmunizationRecord,
  RecordDetail,
  ImmunizationPlan,
  LoginRequest,
  LoginResponse,
  CreateRecordRequest,
  UpdateRecordRequest,
  RegistrationRequest,
  ReviewRequest,
  ApiResponse,
  OperationLog,
} from './types'

const TOKEN_KEY = 'immune_token'
const USER_KEY = 'immune_user'

const api: AxiosInstance = axios.create({
  baseURL: '/api',
  timeout: 10000,
})

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem(TOKEN_KEY)
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  (error) => {
    return Promise.reject(error)
  }
)

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem(TOKEN_KEY)
      localStorage.removeItem(USER_KEY)
      window.location.href = '/'
    }
    return Promise.reject(error)
  }
)

export const authApi = {
  login: async (data: LoginRequest): Promise<LoginResponse> => {
    const response = await api.post<ApiResponse<LoginResponse>>('/auth/login', data)
    const result = response.data
    if (result.code === 200 && result.data) {
      localStorage.setItem(TOKEN_KEY, result.data.token)
      localStorage.setItem(USER_KEY, JSON.stringify(result.data.user))
      return result.data
    }
    throw new Error(result.message || '登录失败')
  },

  logout: (): void => {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
  },

  getCurrentUser: (): User | null => {
    const userStr = localStorage.getItem(USER_KEY)
    if (userStr) {
      try {
        return JSON.parse(userStr)
      } catch {
        return null
      }
    }
    return null
  },

  isAuthenticated: (): boolean => {
    return !!localStorage.getItem(TOKEN_KEY)
  },
}

export const recordApi = {
  getList: async (params?: {
    status?: string
    role?: string
    page?: number
    page_size?: number
  }): Promise<{ list: ImmunizationRecord[]; total: number }> => {
    const response = await api.get<
      ApiResponse<{ list: any[]; total: number }>
    >('/records', { params })
    if (response.data.code === 200 && response.data.data) {
      const list = response.data.data.list.map((item: any) => ({
        ...item.record,
        plan_name: item.plan_name,
        registrar_name: item.registrar_name,
        auditor_name: item.auditor_name,
        reviewer_name: item.reviewer_name,
        allowed_operations: item.allowed_operations,
      }))
      return { list, total: response.data.data.total }
    }
    throw new Error(response.data.message || '获取记录列表失败')
  },

  getDetail: async (id: number): Promise<RecordDetail> => {
    const response = await api.get<ApiResponse<any>>(`/records/${id}`)
    if (response.data.code === 200 && response.data.data) {
      return {
        ...response.data.data.record,
        plan: null,
        registration: response.data.data.inoculation,
        review: response.data.data.abnormal_review,
        logs: response.data.data.operation_logs,
        allowed_operations: response.data.data.allowed_operations,
        registrar_name: response.data.data.registrar_name,
        auditor_name: response.data.data.auditor_name,
        reviewer_name: response.data.data.reviewer_name,
      }
    }
    throw new Error(response.data.message || '获取记录详情失败')
  },

  create: async (data: CreateRecordRequest & { record_no: string }): Promise<ImmunizationRecord> => {
    const response = await api.post<ApiResponse<ImmunizationRecord>>(
      '/records',
      data
    )
    if (response.data.code === 200 && response.data.data) {
      return response.data.data
    }
    throw new Error(response.data.message || '创建记录失败')
  },

  update: async (
    id: number,
    data: UpdateRecordRequest
  ): Promise<ImmunizationRecord> => {
    const response = await api.put<ApiResponse<ImmunizationRecord>>(
      `/records/${id}`,
      data
    )
    if (response.data.code === 200 && response.data.data) {
      return response.data.data
    }
    throw new Error(response.data.message || '更新记录失败')
  },

  submit: async (id: number): Promise<ImmunizationRecord> => {
    const response = await api.post<ApiResponse<ImmunizationRecord>>(
      `/records/${id}/submit`
    )
    if (response.data.code === 200 && response.data.data) {
      return response.data.data
    }
    throw new Error(response.data.message || '提交记录失败')
  },

  correct: async (
    id: number,
    data: UpdateRecordRequest
  ): Promise<ImmunizationRecord> => {
    const response = await api.put<ApiResponse<ImmunizationRecord>>(
      `/records/${id}`,
      data
    )
    if (response.data.code === 200 && response.data.data) {
      return response.data.data
    }
    throw new Error(response.data.message || '补正记录失败')
  },

  audit: async (
    id: number,
    data: { result: 'pass' | 'reject'; remark?: string; correction_reason?: string }
  ): Promise<ImmunizationRecord> => {
    const response = await api.post<ApiResponse<ImmunizationRecord>>(
      `/records/${id}/audit`,
      data
    )
    if (response.data.code === 200 && response.data.data) {
      return response.data.data
    }
    throw new Error(response.data.message || '审核记录失败')
  },

  review: async (
    id: number,
    data: { result: 'pass' | 'reject'; remark?: string; correction_reason?: string }
  ): Promise<ImmunizationRecord> => {
    const response = await api.post<ApiResponse<ImmunizationRecord>>(
      `/records/${id}/review`,
      data
    )
    if (response.data.code === 200 && response.data.data) {
      return response.data.data
    }
    throw new Error(response.data.message || '复核记录失败')
  },

  archive: async (id: number): Promise<ImmunizationRecord> => {
    const response = await api.post<ApiResponse<ImmunizationRecord>>(
      `/records/${id}/review`,
      { result: 'pass', remark: '归档' }
    )
    if (response.data.code === 200 && response.data.data) {
      return response.data.data
    }
    throw new Error(response.data.message || '归档记录失败')
  },

  getLogs: async (id: number): Promise<OperationLog[]> => {
    const response = await api.get<ApiResponse<OperationLog[]>>(
      `/records/${id}/logs`
    )
    if (response.data.code === 200 && response.data.data) {
      return response.data.data
    }
    throw new Error(response.data.message || '获取操作日志失败')
  },

  getAbnormalList: async (): Promise<ImmunizationRecord[]> => {
    const response = await api.get<
      ApiResponse<{ list: ImmunizationRecord[]; total: number }>
    >('/records')
    if (response.data.code === 200 && response.data.data) {
      return response.data.data.list.filter(r => r.is_abnormal)
    }
    throw new Error(response.data.message || '获取异常记录失败')
  },

  saveRegistration: async (
    id: number,
    data: RegistrationRequest
  ): Promise<ImmunizationRecord> => {
    const response = await api.post<ApiResponse<ImmunizationRecord>>(
      `/records/${id}/inoculate`,
      data
    )
    if (response.data.code === 200 && response.data.data) {
      return response.data.data
    }
    throw new Error(response.data.message || '保存接种登记失败')
  },

  saveReview: async (
    id: number,
    data: ReviewRequest
  ): Promise<ImmunizationRecord> => {
    const response = await api.post<ApiResponse<ImmunizationRecord>>(
      `/records/${id}/abnormal-review`,
      data
    )
    if (response.data.code === 200 && response.data.data) {
      return response.data.data
    }
    throw new Error(response.data.message || '保存复查数据失败')
  },
}

export const planApi = {
  getList: async (): Promise<ImmunizationPlan[]> => {
    const response = await api.get<ApiResponse<ImmunizationPlan[]>>('/plans')
    if (response.data.code === 200 && response.data.data) {
      return response.data.data
    }
    throw new Error(response.data.message || '获取计划列表失败')
  },
}

export const validateRecord = (data: {
  animal_count: number
  vaccine_batch: string
  inoculation_date: string
  is_abnormal?: boolean
  abnormal_reason?: string | null
}): string | null => {
  if (data.animal_count <= 0) {
    return '接种数量不能为0或负数'
  }
  if (data.vaccine_batch.trim() === '') {
    return '疫苗批次不能为空'
  }
  const inocDate = new Date(data.inoculation_date)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  if (inocDate > today) {
    return '接种日期不能晚于当前日期'
  }
  if (data.is_abnormal && !data.abnormal_reason?.trim()) {
    return '异常记录必须填写异常原因'
  }
  return null
}

export default api
