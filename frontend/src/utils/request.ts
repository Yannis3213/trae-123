import axios, { AxiosError, InternalAxiosRequestConfig, AxiosResponse } from 'axios'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useUserStore } from '@/stores/user'
import router from '@/router'

export interface ApiResponse<T = any> {
  code: number
  message: string
  data: T
  version?: number
}

const service = axios.create({
  baseURL: 'http://localhost:8007/api',
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json'
  }
})

service.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const userStore = useUserStore()
    if (userStore.token) {
      config.headers.Authorization = `Bearer ${userStore.token}`
    }
    return config
  },
  (error: AxiosError) => {
    return Promise.reject(error)
  }
)

service.interceptors.response.use(
  (response: AxiosResponse) => {
    const res = response.data
    
    if (res && typeof res === 'object' && 'code' in res) {
      if (res.code === 0 || res.code === 200) {
        return res
      }
      
      if (res.code === 409) {
        ElMessageBox.confirm(
          '数据已被他人修改，请刷新后重试。是否查看最新数据？',
          '版本冲突提示',
          {
            confirmButtonText: '刷新数据',
            cancelButtonText: '取消',
            type: 'warning'
          }
        ).then(() => {
          window.location.reload()
        }).catch(() => {})
        return Promise.reject(new Error(res.message || '版本冲突'))
      }
      
      ElMessage.error(res.message || '请求失败')
      return Promise.reject(new Error(res.message || '请求失败'))
    }
    
    return {
      code: 200,
      message: 'success',
      data: res
    }
  },
  (error: AxiosError) => {
    const userStore = useUserStore()
    
    const errorData = (error.response?.data as any) || {}
    const statusCode = errorData.statusCode || error.response?.status
    const errorMessage = errorData.message || error.message || '网络错误'
    
    if (statusCode === 401) {
      const msg = Array.isArray(errorMessage) ? errorMessage.join(', ') : (errorMessage || '登录已过期，请重新登录')
      ElMessage.error(msg)
      userStore.logout()
      router.push('/login')
      return Promise.reject(error)
    }
    
    if (statusCode === 403) {
      const msg = Array.isArray(errorMessage) ? errorMessage.join(', ') : (errorMessage || '无权限访问')
      ElMessage.error(msg)
      return Promise.reject(error)
    }
    
    if (statusCode === 409) {
      ElMessageBox.confirm(
        typeof errorMessage === 'string' ? errorMessage : '数据已被他人修改，请刷新后重试。是否查看最新数据？',
        '版本冲突提示',
        {
          confirmButtonText: '刷新数据',
          cancelButtonText: '取消',
          type: 'warning'
        }
      ).then(() => {
        window.location.reload()
      }).catch(() => {})
      return Promise.reject(new Error(typeof errorMessage === 'string' ? errorMessage : '版本冲突'))
    }
    
    if (statusCode === 404) {
      ElMessage.error(Array.isArray(errorMessage) ? errorMessage.join(', ') : (errorMessage || '请求资源不存在'))
      return Promise.reject(error)
    }
    
    if (statusCode === 400) {
      ElMessage.error(Array.isArray(errorMessage) ? errorMessage.join(', ') : (errorMessage || '请求参数错误'))
      return Promise.reject(error)
    }
    
    if (statusCode === 500) {
      ElMessage.error(Array.isArray(errorMessage) ? errorMessage.join(', ') : (errorMessage || '服务器内部错误'))
      return Promise.reject(error)
    }
    
    ElMessage.error(Array.isArray(errorMessage) ? errorMessage.join(', ') : errorMessage)
    return Promise.reject(error)
  }
)

export default service
