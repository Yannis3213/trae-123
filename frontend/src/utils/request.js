import axios from 'axios'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useUserStore } from '@/stores/user'
import { useUiStore } from '@/stores/ui'
import router from '@/router'

const service = axios.create({
  baseURL: '/api',
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json'
  }
})

service.interceptors.request.use(
  (config) => {
    const userStore = useUserStore()
    const uiStore = useUiStore()

    if (userStore.token) {
      config.headers['Authorization'] = `Bearer ${userStore.token}`
    }

    if (config.loading !== false) {
      uiStore.showLoading()
    }

    return config
  },
  (error) => {
    const uiStore = useUiStore()
    uiStore.hideLoading()
    return Promise.reject(error)
  }
)

service.interceptors.response.use(
  (response) => {
    const uiStore = useUiStore()
    uiStore.hideLoading()

    const res = response.data

    if (res && (typeof res.code === 'number') && res.code !== 200 && res.code !== 0) {
      ElMessage({
        message: res.message || '请求失败',
        type: 'error',
        duration: 3000
      })

      if (res.code === 401 || res.code === 403) {
        ElMessageBox.confirm('登录状态已过期，请重新登录', '提示', {
          confirmButtonText: '重新登录',
          cancelButtonText: '取消',
          type: 'warning'
        }).then(() => {
          const userStore = useUserStore()
          userStore.logout()
          router.push('/dashboard')
        })
      }

      return Promise.reject(new Error(res.message || '请求失败'))
    }

    return res
  },
  (error) => {
    const uiStore = useUiStore()
    uiStore.hideLoading()

    let message = error.message
    if (error.response) {
      switch (error.response.status) {
        case 400:
          message = '请求参数错误'
          break
        case 401:
          message = '未授权，请重新登录'
          break
        case 403:
          message = '拒绝访问'
          break
        case 404:
          message = '请求资源不存在'
          break
        case 500:
          message = '服务器内部错误'
          break
        default:
          message = `连接错误 ${error.response.status}`
      }
    }

    ElMessage({
      message,
      type: 'error',
      duration: 3000
    })

    return Promise.reject(error)
  }
)

export const get = (url, params = {}, config = {}) => {
  return service({
    url,
    method: 'get',
    params,
    ...config
  })
}

export const post = (url, data = {}, config = {}) => {
  return service({
    url,
    method: 'post',
    data,
    ...config
  })
}

export const put = (url, data = {}, config = {}) => {
  return service({
    url,
    method: 'put',
    data,
    ...config
  })
}

export const patch = (url, data = {}, config = {}) => {
  return service({
    url,
    method: 'patch',
    data,
    ...config
  })
}

export const del = (url, params = {}, config = {}) => {
  return service({
    url,
    method: 'delete',
    params,
    ...config
  })
}

export const upload = (url, file, config = {}) => {
  const formData = new FormData()
  formData.append('file', file)
  return service({
    url,
    method: 'post',
    data: formData,
    headers: {
      'Content-Type': 'multipart/form-data'
    },
    ...config
  })
}

export default service
