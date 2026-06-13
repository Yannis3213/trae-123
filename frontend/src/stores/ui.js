import { defineStore } from 'pinia'
import { ref, computed } from 'vue'

export const useUiStore = defineStore('ui', () => {
  const sidebarCollapsed = ref(false)
  const loading = ref(false)
  const drawerVisible = ref(false)
  const drawerTitle = ref('')
  const dialogVisible = ref(false)
  const dialogTitle = ref('')
  const dialogData = ref(null)
  const notifications = ref([])
  const globalSearchVisible = ref(false)

  const loadingCount = ref(0)
  const isLoading = computed(() => loadingCount.value > 0)

  const showLoading = () => {
    loadingCount.value++
    loading.value = true
  }

  const hideLoading = () => {
    loadingCount.value = Math.max(0, loadingCount.value - 1)
    if (loadingCount.value === 0) {
      loading.value = false
    }
  }

  const toggleSidebar = () => {
    sidebarCollapsed.value = !sidebarCollapsed.value
  }

  const openDrawer = (title) => {
    drawerTitle.value = title || ''
    drawerVisible.value = true
  }

  const closeDrawer = () => {
    drawerVisible.value = false
    drawerTitle.value = ''
  }

  const openDialog = (title, data = null) => {
    dialogTitle.value = title || ''
    dialogData.value = data
    dialogVisible.value = true
  }

  const closeDialog = () => {
    dialogVisible.value = false
    dialogTitle.value = ''
    dialogData.value = null
  }

  const addNotification = (notification) => {
    const id = Date.now()
    notifications.value.unshift({
      id,
      type: 'info',
      read: false,
      time: new Date().toLocaleString('zh-CN'),
      ...notification
    })
    if (notifications.value.length > 50) {
      notifications.value.pop()
    }
  }

  const markNotificationRead = (id) => {
    const item = notifications.value.find(n => n.id === id)
    if (item) item.read = true
  }

  const markAllRead = () => {
    notifications.value.forEach(n => (n.read = true))
  }

  const clearNotifications = () => {
    notifications.value = []
  }

  const unreadCount = computed(() =>
    notifications.value.filter(n => !n.read).length
  )

  return {
    sidebarCollapsed,
    loading,
    drawerVisible,
    drawerTitle,
    dialogVisible,
    dialogTitle,
    dialogData,
    notifications,
    globalSearchVisible,
    isLoading,
    loadingCount,
    unreadCount,
    showLoading,
    hideLoading,
    toggleSidebar,
    openDrawer,
    closeDrawer,
    openDialog,
    closeDialog,
    addNotification,
    markNotificationRead,
    markAllRead,
    clearNotifications
  }
})
