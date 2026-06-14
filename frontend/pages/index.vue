<template>
  <div>
    <div v-if="canCreate" class="flex justify-end mb-6">
      <button @click="showCreateModal = true" class="btn btn-primary">
        <svg class="w-4 h-4 inline mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
        </svg>
        新增计费变更单
      </button>
    </div>

    <div class="grid grid-cols-4 gap-6 mb-6">
      <div class="stat-card">
        <div class="stat-value text-blue-600">{{ statistics?.total_pending || 0 }}</div>
        <div class="stat-label">待处理</div>
      </div>
      <div class="stat-card">
        <div class="stat-value text-teal-600">{{ statistics?.total_to_review || 0 }}</div>
        <div class="stat-label">待复核</div>
      </div>
      <div class="stat-card">
        <div class="stat-value text-emerald-600">{{ statistics?.total_completed || 0 }}</div>
        <div class="stat-label">已完成</div>
      </div>
      <div class="stat-card">
        <div class="stat-value text-red-600">{{ statistics?.total_exception || 0 }}</div>
        <div class="stat-label">异常待处理</div>
      </div>
    </div>

    <div class="grid grid-cols-3 gap-6 mb-6">
      <div class="stat-card" :class="{ 'border-red-300 bg-red-50': statistics?.expired_count > 0 }">
        <div class="flex items-center justify-between">
          <div>
            <div class="stat-value text-red-600">{{ statistics?.expired_count || 0 }}</div>
            <div class="stat-label">已逾期</div>
          </div>
          <div class="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center">
            <svg class="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
        </div>
      </div>
      <div class="stat-card" :class="{ 'border-orange-300 bg-orange-50': statistics?.soon_count > 0 }">
        <div class="flex items-center justify-between">
          <div>
            <div class="stat-value text-orange-600">{{ statistics?.soon_count || 0 }}</div>
            <div class="stat-label">即将到期</div>
          </div>
          <div class="w-12 h-12 rounded-full bg-orange-100 flex items-center justify-center">
            <svg class="w-6 h-6 text-orange-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
        </div>
      </div>
      <div class="stat-card">
        <div class="flex items-center justify-between">
          <div>
            <div class="stat-value text-gray-600">{{ total }}</div>
            <div class="stat-label">总计</div>
          </div>
          <div class="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center">
            <svg class="w-6 h-6 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
            </svg>
          </div>
        </div>
      </div>
    </div>

    <div class="card mb-6 p-6">
      <div class="grid grid-cols-5 gap-4">
        <div>
          <label class="label">状态筛选</label>
          <select v-model="filters.status" class="select" @change="loadList()">
            <option value="">全部状态</option>
            <option value="to_verify">待核验</option>
            <option value="to_review">待复核</option>
            <option value="verify_fail">核验失败</option>
            <option value="review_fail">复核失败</option>
            <option value="completed">已完成</option>
          </select>
        </div>
        <div>
          <label class="label">站点名称</label>
          <input v-model="filters.station" type="text" class="input" placeholder="输入站点名称" @keyup.enter="loadList()" />
        </div>
        <div>
          <label class="label">紧急程度</label>
          <select v-model="filters.urgency" class="select" @change="loadList()">
            <option value="">全部</option>
            <option value="expired">已逾期</option>
            <option value="soon">临期</option>
            <option value="normal">正常</option>
          </select>
        </div>
        <div class="flex items-end gap-2">
          <button @click="loadList()" class="btn btn-primary flex-1">
            查询
          </button>
          <button @click="resetFilters()" class="btn btn-secondary">
            重置
          </button>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
        <div class="flex items-center gap-4">
          <label class="flex items-center gap-2">
            <input type="checkbox" v-model="selectAll" @change="toggleSelectAll()" class="w-4 h-4 rounded" />
            <span class="text-sm text-gray-600">全选</span>
          </label>
          <span v-if="selectedIds.length > 0" class="text-sm text-gray-500">
            已选择 {{ selectedIds.length }} 项
          </span>
        </div>
        <div v-if="selectedIds.length > 0" class="flex items-center gap-2">
          <button
            v-if="canBatchVerify"
            @click="showBatchVerifyModal = true"
            class="btn btn-success text-sm"
          >
            批量核验通过
          </button>
          <button
            v-if="canBatchVerify"
            @click="showBatchRejectModal = true"
            class="btn btn-danger text-sm"
          >
            批量核验失败
          </button>
          <button
            v-if="canBatchReview"
            @click="showBatchReviewModal = true"
            class="btn btn-success text-sm"
          >
            批量复核通过
          </button>
          <button
            v-if="canBatchReview"
            @click="showBatchReviewRejectModal = true"
            class="btn btn-danger text-sm"
          >
            批量复核失败
          </button>
        </div>
      </div>

      <div class="overflow-x-auto">
        <table class="w-full">
          <thead class="bg-gray-50">
            <tr>
              <th class="table-header w-12"></th>
              <th class="table-header">单据编号</th>
              <th class="table-header">站点名称</th>
              <th class="table-header">充电桩号</th>
              <th class="table-header">变更类型</th>
              <th class="table-header">电价调整</th>
              <th class="table-header">状态</th>
              <th class="table-header">当前处理人</th>
              <th class="table-header">截止日期</th>
              <th class="table-header">创建时间</th>
              <th class="table-header">操作</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-200">
            <tr v-for="item in items" :key="item.id" class="hover:bg-gray-50">
              <td class="table-cell">
                <input
                  type="checkbox"
                  :value="item.id"
                  v-model="selectedIds"
                  :disabled="!canSelectItem(item)"
                  class="w-4 h-4 rounded"
                />
              </td>
              <td class="table-cell font-medium text-blue-600">
                <a @click="navigateTo(`/billing/${item.id}`)" class="cursor-pointer hover:underline">
                  {{ item.order_no }}
                </a>
              </td>
              <td class="table-cell">{{ item.station_name }}</td>
              <td class="table-cell">{{ item.charger_no }}</td>
              <td class="table-cell">{{ ChangeTypeMap[item.change_type] || item.change_type }}</td>
              <td class="table-cell">
                <span class="text-red-500">{{ item.old_rate }}</span>
                <span class="mx-1">→</span>
                <span class="text-green-500">{{ item.new_rate }}</span>
              </td>
              <td class="table-cell">
                <div class="flex flex-col gap-1">
                  <span :class="['status-badge', StatusMap[item.status].color]">
                    {{ StatusMap[item.status].label }}
                  </span>
                  <span
                    v-if="item.expiration_warning"
                    class="text-xs"
                    :class="{
                      'text-red-600': item.is_overdue,
                      'text-orange-600': !item.is_overdue && item.expiration_warning
                    }"
                  >
                    {{ item.expiration_warning }}
                  </span>
                </div>
              </td>
              <td class="table-cell">
                <div class="flex items-center gap-2">
                  <div class="w-6 h-6 rounded-full bg-gray-200 flex items-center justify-center text-xs">
                    {{ item.current_handler_name?.charAt(0) }}
                  </div>
                  <span>{{ item.current_handler_name }}</span>
                </div>
              </td>
              <td class="table-cell">
                <div class="flex flex-col">
                  <span :class="{ 'text-red-600 font-medium': item.is_overdue }">
                    {{ formatDeadline(item) }}
                  </span>
                  <span v-if="item.exception_code" class="text-xs text-gray-500">
                    {{ item.exception_code }}
                  </span>
                </div>
              </td>
              <td class="table-cell text-gray-500">
                {{ formatDate(item.created_at) }}
              </td>
              <td class="table-cell">
                <div class="flex items-center gap-2">
                  <button
                    @click="navigateTo(`/billing/${item.id}`)"
                    class="text-blue-600 hover:text-blue-800 text-sm"
                  >
                    详情
                  </button>
                  <button
                    v-if="canHandle(item)"
                    @click="handleItem(item)"
                    class="text-green-600 hover:text-green-800 text-sm"
                  >
                    办理
                  </button>
                </div>
              </td>
            </tr>
            <tr v-if="items.length === 0 && !loading">
              <td colspan="11" class="table-cell text-center text-gray-500 py-12">
                暂无数据
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div v-if="loading" class="p-8 text-center">
        <div class="inline-block animate-spin rounded-full h-8 w-8 border-4 border-blue-600 border-t-transparent"></div>
        <p class="text-gray-500 mt-2">加载中...</p>
      </div>

      <div class="px-6 py-4 border-t border-gray-200 flex items-center justify-between">
        <div class="text-sm text-gray-500">
          共 {{ total }} 条记录
        </div>
        <div class="flex items-center gap-2">
          <button
            @click="page > 1 && (page--, loadList())"
            :disabled="page <= 1"
            class="btn btn-secondary text-sm"
          >
            上一页
          </button>
          <span class="text-sm text-gray-600">第 {{ page }} 页</span>
          <button
            @click="page < Math.ceil(total / pageSize) && (page++, loadList())"
            :disabled="page >= Math.ceil(total / pageSize)"
            class="btn btn-secondary text-sm"
          >
            下一页
          </button>
        </div>
      </div>
    </div>

    <div v-if="showCreateModal" class="modal-overlay" @click.self="showCreateModal = false">
      <div class="modal-content max-w-xl">
        <div class="p-6 border-b border-gray-200">
          <h3 class="text-lg font-semibold">新增计费变更单</h3>
        </div>
        <div class="p-6 space-y-4">
          <div class="grid grid-cols-2 gap-4">
            <div>
              <label class="label">站点名称</label>
              <input v-model="createForm.station_name" type="text" class="input" placeholder="请输入站点名称" />
            </div>
            <div>
              <label class="label">充电桩号</label>
              <input v-model="createForm.charger_no" type="text" class="input" placeholder="请输入充电桩号" />
            </div>
          </div>
          <div>
            <label class="label">变更类型</label>
            <select v-model="createForm.change_type" class="select">
              <option value="peak_rate_adjust">尖峰电价调整</option>
              <option value="flat_rate_adjust">平时电价调整</option>
              <option value="valley_rate_adjust">低谷电价调整</option>
              <option value="service_fee_adjust">服务费调整</option>
            </select>
          </div>
          <div class="grid grid-cols-2 gap-4">
            <div>
              <label class="label">原电价 (元/度)</label>
              <input v-model.number="createForm.old_rate" type="number" step="0.01" class="input" />
            </div>
            <div>
              <label class="label">新电价 (元/度)</label>
              <input v-model.number="createForm.new_rate" type="number" step="0.01" class="input" />
            </div>
          </div>
          <div>
            <label class="label">生效日期</label>
            <input v-model="createForm.effective_date" type="date" class="input" />
          </div>
          <div>
            <label class="label">变更原因</label>
            <textarea v-model="createForm.reason" class="input" rows="3" placeholder="请输入变更原因"></textarea>
          </div>
          <div class="grid grid-cols-2 gap-4">
            <div>
              <label class="label">核验期限 (天)</label>
              <input v-model.number="createForm.verify_days" type="number" min="1" class="input" />
            </div>
            <div>
              <label class="label">复核期限 (天)</label>
              <input v-model.number="createForm.review_days" type="number" min="1" class="input" />
            </div>
          </div>
          <div class="pt-2 border-t border-gray-100">
            <label class="label mb-3">附件证据 <span class="text-red-500 text-xs">(核验前需上传三类必填)</span></label>
            <div class="grid grid-cols-3 gap-3">
              <div class="border rounded-lg p-3 bg-gray-50 hover:bg-blue-50 transition">
                <div class="flex items-center gap-2 mb-2">
                  <input type="checkbox" v-model="createForm.attach_flags.application_form" id="att-1" class="w-4 h-4" />
                  <label for="att-1" class="font-medium text-sm">调价申请单</label>
                </div>
                <div class="space-y-2" v-if="createForm.attach_flags.application_form">
                  <input v-model="createForm.attach_files.application_form.file_name" type="text" class="input text-xs py-1.5" placeholder="文件名" />
                  <input v-model="createForm.attach_files.application_form.description" type="text" class="input text-xs py-1.5" placeholder="备注(选填)" />
                  <div class="text-xs text-green-600 flex items-center gap-1">
                    <svg class="w-3 h-3" fill="currentColor" viewBox="0 0 20 20"><path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clip-rule="evenodd" /></svg>
                    已上传
                  </div>
                </div>
              </div>
              <div class="border rounded-lg p-3 bg-gray-50 hover:bg-blue-50 transition">
                <div class="flex items-center gap-2 mb-2">
                  <input type="checkbox" v-model="createForm.attach_flags.operation_log" id="att-2" class="w-4 h-4" />
                  <label for="att-2" class="font-medium text-sm">设备运行日志</label>
                </div>
                <div class="space-y-2" v-if="createForm.attach_flags.operation_log">
                  <input v-model="createForm.attach_files.operation_log.file_name" type="text" class="input text-xs py-1.5" placeholder="文件名" />
                  <input v-model="createForm.attach_files.operation_log.description" type="text" class="input text-xs py-1.5" placeholder="备注(选填)" />
                  <div class="text-xs text-green-600 flex items-center gap-1">
                    <svg class="w-3 h-3" fill="currentColor" viewBox="0 0 20 20"><path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clip-rule="evenodd" /></svg>
                    已上传
                  </div>
                </div>
              </div>
              <div class="border rounded-lg p-3 bg-gray-50 hover:bg-blue-50 transition">
                <div class="flex items-center gap-2 mb-2">
                  <input type="checkbox" v-model="createForm.attach_flags.official_document" id="att-3" class="w-4 h-4" />
                  <label for="att-3" class="font-medium text-sm">官方调价文件</label>
                </div>
                <div class="space-y-2" v-if="createForm.attach_flags.official_document">
                  <input v-model="createForm.attach_files.official_document.file_name" type="text" class="input text-xs py-1.5" placeholder="文件名" />
                  <input v-model="createForm.attach_files.official_document.description" type="text" class="input text-xs py-1.5" placeholder="备注(选填)" />
                  <div class="text-xs text-green-600 flex items-center gap-1">
                    <svg class="w-3 h-3" fill="currentColor" viewBox="0 0 20 20"><path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clip-rule="evenodd" /></svg>
                    已上传
                  </div>
                </div>
              </div>
            </div>
            <div class="mt-2 flex gap-3 text-xs text-gray-500">
              <span v-if="createForm.attach_flags.application_form && createForm.attach_flags.operation_log && createForm.attach_flags.official_document" class="text-green-600 font-medium">
                ✅ 三类证据已齐全，可通过核验
              </span>
              <span v-else class="text-orange-600">
                ⚠️ 还需上传: {{ [
                  !createForm.attach_flags.application_form && '调价申请单',
                  !createForm.attach_flags.operation_log && '设备运行日志',
                  !createForm.attach_flags.official_document && '官方调价文件'
                ].filter(Boolean).join('、')}}
              </span>
            </div>
          </div>
        </div>
        <div class="p-6 border-t border-gray-200 bg-gray-50 flex justify-end gap-3">
          <button @click="showCreateModal = false" class="btn btn-secondary">取消</button>
          <button @click="submitCreate" class="btn btn-primary" :disabled="loading">
            {{ loading ? '提交中...' : '提交' }}
          </button>
        </div>
      </div>
    </div>

    <div v-if="showBatchVerifyModal || showBatchRejectModal" class="modal-overlay" @click.self="closeBatchModal()">
      <div class="modal-content max-w-lg">
        <div class="p-6 border-b border-gray-200">
          <h3 class="text-lg font-semibold">{{ showBatchVerifyModal ? '批量核验通过' : '批量核验失败' }}</h3>
          <p class="text-sm text-gray-500 mt-1">已选择 {{ selectedIds.length }} 条单据</p>
        </div>
        <div class="p-6">
          <div>
            <label class="label">处理意见</label>
            <textarea v-model="batchComments" class="input" rows="3" :placeholder="showBatchVerifyModal ? '请输入核验通过意见（选填）' : '请输入核验失败原因（必填）'"></textarea>
          </div>
        </div>
        <div class="p-6 border-t border-gray-200 bg-gray-50 flex justify-end gap-3">
          <button @click="closeBatchModal()" class="btn btn-secondary">取消</button>
          <button @click="submitBatchVerify" class="btn" :class="showBatchVerifyModal ? 'btn-success' : 'btn-danger'" :disabled="loading">
            {{ loading ? '处理中...' : '确认提交' }}
          </button>
        </div>
      </div>
    </div>

    <div v-if="showBatchReviewModal || showBatchReviewRejectModal" class="modal-overlay" @click.self="closeBatchReviewModal()">
      <div class="modal-content max-w-lg">
        <div class="p-6 border-b border-gray-200">
          <h3 class="text-lg font-semibold">{{ showBatchReviewModal ? '批量复核通过' : '批量复核失败' }}</h3>
          <p class="text-sm text-gray-500 mt-1">已选择 {{ selectedIds.length }} 条单据</p>
        </div>
        <div class="p-6">
          <div>
            <label class="label">处理意见</label>
            <textarea v-model="batchComments" class="input" rows="3" :placeholder="showBatchReviewModal ? '请输入复核通过意见（选填）' : '请输入复核失败原因（必填）'"></textarea>
          </div>
        </div>
        <div class="p-6 border-t border-gray-200 bg-gray-50 flex justify-end gap-3">
          <button @click="closeBatchReviewModal()" class="btn btn-secondary">取消</button>
          <button @click="submitBatchReview" class="btn" :class="showBatchReviewModal ? 'btn-success' : 'btn-danger'" :disabled="loading">
            {{ loading ? '处理中...' : '确认提交' }}
          </button>
        </div>
      </div>
    </div>

    <div v-if="showBatchResult" class="modal-overlay" @click.self="showBatchResult = false">
      <div class="modal-content max-w-2xl">
        <div class="p-6 border-b border-gray-200 flex items-center justify-between">
          <div>
            <h3 class="text-lg font-semibold">批量处理结果</h3>
            <p class="text-sm text-gray-500 mt-1">成功 {{ batchSuccessCount }} / 失败 {{ batchResults.length - batchSuccessCount }}</p>
          </div>
          <button @click="showBatchResult = false" class="text-gray-400 hover:text-gray-600">
            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div class="p-6 max-h-96 overflow-y-auto">
          <div class="space-y-3">
            <div
              v-for="result in batchResults"
              :key="result.id"
              class="p-4 rounded-lg border"
              :class="result.success ? 'border-green-200 bg-green-50' : 'border-red-200 bg-red-50'"
            >
              <div class="flex items-start justify-between">
                <div class="flex items-center gap-3">
                  <div
                    class="w-8 h-8 rounded-full flex items-center justify-center"
                    :class="result.success ? 'bg-green-100 text-green-600' : 'bg-red-100 text-red-600'"
                  >
                    <svg v-if="result.success" class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                    </svg>
                    <svg v-else class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </div>
                  <div>
                    <p class="font-medium">{{ result.order_no }}</p>
                    <p class="text-sm" :class="result.success ? 'text-green-700' : 'text-red-700'">
                      {{ result.message }}
                    </p>
                  </div>
                </div>
                <span v-if="result.error_code" class="text-xs text-gray-500 font-mono">
                  {{ result.error_code }}
                </span>
              </div>
            </div>
          </div>
        </div>
        <div class="p-6 border-t border-gray-200 bg-gray-50 flex justify-end gap-3">
          <button @click="navigateTo('/batch-results')" class="btn btn-secondary">查看完整结果</button>
          <button @click="showBatchResult = false; loadList()" class="btn btn-primary">确认并刷新</button>
        </div>
      </div>
    </div>

    <div v-if="error" class="fixed bottom-4 right-4 max-w-md alert alert-error">
      <div class="flex items-center justify-between">
        <span>{{ error }}</span>
        <button @click="error = ''" class="text-red-600 hover:text-red-800">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { StatusMap, RoleMap, ChangeTypeMap, type BillingChange, type BillingStatus, type BatchResultDetail } from '~/types'

const auth = useAuthStore()
const billing = useBillingStore()

const items = computed(() => billing.items)
const total = computed(() => billing.total)
const loading = computed(() => billing.loading)
const statistics = computed(() => billing.statistics)
const batchResults = computed(() => billing.batchResults)
const refreshTrigger = computed(() => billing.refreshTrigger)

const page = ref(1)
const pageSize = ref(10)
const error = ref('')
const selectedIds = ref<string[]>([])
const selectAll = ref(false)

const filters = ref({
  status: '',
  station: '',
  urgency: ''
})

const showCreateModal = ref(false)
const showBatchVerifyModal = ref(false)
const showBatchRejectModal = ref(false)
const showBatchReviewModal = ref(false)
const showBatchReviewRejectModal = ref(false)
const showBatchResult = ref(false)
const batchComments = ref('')
const batchSuccessCount = ref(0)

const createForm = ref({
  station_name: '',
  charger_no: '',
  change_type: 'peak_rate_adjust',
  old_rate: 0,
  new_rate: 0,
  effective_date: '',
  reason: '',
  verify_days: 3,
  review_days: 7,
  attach_flags: {
    application_form: false,
    operation_log: false,
    official_document: false
  },
  attach_files: {
    application_form: { file_name: '调价申请单.pdf', description: '' },
    operation_log: { file_name: '设备运行日志.xlsx', description: '' },
    official_document: { file_name: '发改委调价文件.pdf', description: '' }
  }
})

const canCreate = computed(() => auth.user?.role === 'station_attendant')
const canBatchVerify = computed(() => {
  if (auth.user?.role !== 'maintenance_engineer') return false
  return selectedIds.value.length > 0 && selectedIds.value.every(id => {
    const item = items.value.find(i => i.id === id)
    return item?.status === 'to_verify'
  })
})
const canBatchReview = computed(() => {
  if (auth.user?.role !== 'operation_manager') return false
  return selectedIds.value.length > 0 && selectedIds.value.every(id => {
    const item = items.value.find(i => i.id === id)
    return item?.status === 'to_review'
  })
})

function canSelectItem(item: BillingChange): boolean {
  if (auth.user?.role === 'maintenance_engineer') {
    return item.status === 'to_verify' && item.current_handler === auth.user.id
  }
  if (auth.user?.role === 'operation_manager') {
    return item.status === 'to_review' && item.current_handler === auth.user.id
  }
  return false
}

function canHandle(item: BillingChange): boolean {
  if (item.current_handler !== auth.user?.id) return false
  if (!['to_verify', 'to_review', 'verify_fail', 'review_fail'].includes(item.status)) return false
  if (item.status === 'to_verify' && auth.user?.role !== 'maintenance_engineer') return false
  if (item.status === 'to_review' && auth.user?.role !== 'operation_manager') return false
  if (item.status === 'verify_fail' && auth.user?.role !== 'station_attendant') return false
  if (item.status === 'review_fail' && auth.user?.role !== 'maintenance_engineer') return false
  return true
}

function handleItem(item: BillingChange) {
  navigateTo(`/billing/${item.id}`)
}

function toggleSelectAll() {
  if (selectAll.value) {
    selectedIds.value = items.value.filter(canSelectItem).map(i => i.id)
  } else {
    selectedIds.value = []
  }
}

function formatDate(date: string): string {
  return new Date(date).toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}

function formatDeadline(item: BillingChange): string {
  const deadline = item.status === 'to_verify' ? item.verify_deadline :
                   item.status === 'to_review' ? item.review_deadline : null
  if (!deadline) return '-'
  return new Date(deadline).toLocaleDateString('zh-CN')
}

async function loadList() {
  page.value = 1
  await fetchData()
}

async function fetchData() {
  try {
    const params: Record<string, any> = {
      page: page.value,
      page_size: pageSize.value
    }
    if (filters.value.status) params.status = filters.value.status
    if (filters.value.station) params.station = filters.value.station
    if (filters.value.urgency) params.urgency = filters.value.urgency

    await Promise.all([
      billing.fetchList(params),
      billing.fetchStatistics()
    ])
  } catch (e: any) {
    error.value = e.data?.error || '加载数据失败'
  }
}

function resetFilters() {
  filters.value = { status: '', station: '', urgency: '' }
  page.value = 1
  loadList()
}

async function submitCreate() {
  try {
    const formData = { ...createForm.value }
    delete (formData as any).attach_flags
    delete (formData as any).attach_files
    const attachments: any[] = []
    const evidenceTypes: Record<string, { file_type: string; file_size: number }> = {
      application_form: { file_type: 'application/pdf', file_size: 102400 },
      operation_log: { file_type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', file_size: 204800 },
      official_document: { file_type: 'application/pdf', file_size: 153600 }
    }
    for (const [et, checked] of Object.entries(createForm.value.attach_flags)) {
      if (checked) {
        const af = (createForm.value.attach_files as any)[et]
        const meta = evidenceTypes[et]
        attachments.push({
          evidence_type: et,
          file_name: af?.file_name || `${et}.pdf`,
          file_type: meta.file_type,
          file_size: meta.file_size,
          description: af?.description || ''
        })
      }
    }
    ;(formData as any).attachments = attachments

    await billing.create(formData)
    showCreateModal.value = false
    createForm.value = {
      station_name: '',
      charger_no: '',
      change_type: 'peak_rate_adjust',
      old_rate: 0,
      new_rate: 0,
      effective_date: '',
      reason: '',
      verify_days: 3,
      review_days: 7,
      attach_flags: {
        application_form: false,
        operation_log: false,
        official_document: false
      },
      attach_files: {
        application_form: { file_name: '调价申请单.pdf', description: '' },
        operation_log: { file_name: '设备运行日志.xlsx', description: '' },
        official_document: { file_name: '发改委调价文件.pdf', description: '' }
      }
    }
    error.value = ''
    await loadList()
  } catch (e: any) {
    error.value = e.data?.error || '创建失败'
  }
}

function closeBatchModal() {
  showBatchVerifyModal.value = false
  showBatchRejectModal.value = false
  batchComments.value = ''
}

function closeBatchReviewModal() {
  showBatchReviewModal.value = false
  showBatchReviewRejectModal.value = false
  batchComments.value = ''
}

async function submitBatchVerify() {
  if (showBatchRejectModal.value && !batchComments.value.trim()) {
    error.value = '请输入核验失败原因'
    return
  }

  try {
    const pass = showBatchVerifyModal.value
    const versionMap: Record<string, number> = {}
    for (const id of selectedIds.value) {
      const item = items.value.find(i => i.id === id)
      if (item) versionMap[id] = item.version
    }
    const result = await billing.batchVerify([...selectedIds.value], pass, batchComments.value, versionMap)
    batchSuccessCount.value = result.success
    showBatchResult.value = true
    const conflicts = result.results?.filter((r: any) => r.error_code === 'VERSION_CONFLICT') || []
    if (conflicts.length > 0) {
      error.value = `${conflicts.length} 条单据版本冲突，已被他人修改，请刷新后重试`
    }
    closeBatchModal()
    selectedIds.value = []
    selectAll.value = false
  } catch (e: any) {
    error.value = e.data?.error || '批量处理失败'
  }
}

async function submitBatchReview() {
  if (showBatchReviewRejectModal.value && !batchComments.value.trim()) {
    error.value = '请输入复核失败原因'
    return
  }

  try {
    const pass = showBatchReviewModal.value
    const versionMap: Record<string, number> = {}
    for (const id of selectedIds.value) {
      const item = items.value.find(i => i.id === id)
      if (item) versionMap[id] = item.version
    }
    const result = await billing.batchReview([...selectedIds.value], pass, batchComments.value, versionMap)
    batchSuccessCount.value = result.success
    showBatchResult.value = true
    const conflicts = result.results?.filter((r: any) => r.error_code === 'VERSION_CONFLICT') || []
    if (conflicts.length > 0) {
      error.value = `${conflicts.length} 条单据版本冲突，已被他人修改，请刷新后重试`
    }
    closeBatchReviewModal()
    selectedIds.value = []
    selectAll.value = false
  } catch (e: any) {
    error.value = e.data?.error || '批量处理失败'
  }
}

watch(refreshTrigger, () => {
  loadList()
})

onMounted(() => {
  loadList()
})
</script>
