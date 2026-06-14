import axios from 'axios'
import { ElMessage } from 'element-plus'
import router from '@/router'

const ERROR_MESSAGES = {
  400: '请求参数错误',
  401: '未登录或登录已过期，请重新登录',
  403: '无权限访问',
  404: '请求资源不存在',
  405: '请求方法不允许',
  408: '请求超时',
  409: '数据冲突',
  422: '数据验证失败',
  500: '服务器内部错误',
  502: '网关错误',
  503: '服务不可用',
  504: '网关超时'
}

const request = axios.create({
  baseURL: 'http://localhost:8104',
  timeout: 15000
})

request.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token')
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  (error) => {
    return Promise.reject(error)
  }
)

request.interceptors.response.use(
  (response) => {
    const res = response.data
    if (res.code && res.code !== 0 && res.code !== 200) {
      const message = res.message || res.msg || '请求失败'
      ElMessage.error(message)
      return Promise.reject(new Error(message))
    }
    return res
  },
  (error) => {
    if (error.response) {
      const status = error.response.status
      const data = error.response.data
      let message = ERROR_MESSAGES[status] || '请求失败'
      if (data && (data.message || data.msg)) {
        message = data.message || data.msg
      } else if (data && typeof data === 'string') {
        message = data
      }
      ElMessage.error(message)
      if (status === 401) {
        localStorage.removeItem('token')
        localStorage.removeItem('username')
        localStorage.removeItem('role')
        router.push('/login')
      }
      return Promise.reject(new Error(message))
    } else if (error.request) {
      ElMessage.error('网络连接异常，请检查网络后重试')
      return Promise.reject(new Error('网络连接异常'))
    } else {
      ElMessage.error(error.message || '请求失败')
      return Promise.reject(error)
    }
  }
)

export default request
