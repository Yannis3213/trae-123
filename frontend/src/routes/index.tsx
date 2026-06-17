import { component$, useSignal, useTask$ } from '@builder.io/qwik';
import { useNavigate } from '@builder.io/qwik-city';
import { api } from '@/utils/api';
import { getUser } from '@/utils/auth';
import { showToast } from '@/components/Toast';
import { Modal } from '@/components/Modal';
import type { ReviewItem, ReviewListResponse, UserInfo, Priority, ReviewStatus } from '@/types';
import { StatusMap, PriorityMap, RoleMap } from '@/types';

export default component$(() => {
  const nav = useNavigate();
  const user = useSignal<UserInfo | null>(null);
  const reviews = useSignal<ReviewItem[]>([]);
  const total = useSignal(0);
  const loading = useSignal(false);
  
  const filterStatus = useSignal<ReviewStatus | ''>('');
  const filterPriority = useSignal<Priority | ''>('');
  const filterException = useSignal('');
  const page = useSignal(1);
  const pageSize = useSignal(10);

  const showCreateModal = useSignal(false);
  const creating = useSignal(false);

  const newCustomerName = useSignal('');
  const newIdCard = useSignal('');
  const newPriority = useSignal<Priority>('medium');
  const newDeadline = useSignal('');
  const newResponsiblePerson = useSignal('');
  const newAuditRemark = useSignal('');

  useTask$(() => {
    user.value = getUser();
    if (user.value) {
      newResponsiblePerson.value = user.value.name;
    }
    fetchReviews();
  });

  const fetchReviews = async () => {
    loading.value = true;
    try {
      const params = {
        status: filterStatus.value,
        priority: filterPriority.value,
        exceptionTag: filterException.value,
        page: page.value,
        pageSize: pageSize.value,
      };
      const res = await api.getReviews(params) as { code: number; message: string; data?: ReviewListResponse };
      if (res.code === 0 && res.data) {
        reviews.value = res.data.list;
        total.value = res.data.total;
      } else {
        showToast('error', res.message);
      }
    } catch (e) {
      showToast('error', '获取列表失败');
    } finally {
      loading.value = false;
    }
  };

  const handleFilter = () => {
    page.value = 1;
    fetchReviews();
  };

  const handleReset = () => {
    filterStatus.value = '';
    filterPriority.value = '';
    filterException.value = '';
    page.value = 1;
    fetchReviews();
  };

  const handleCreate = async () => {
    if (!newCustomerName.value || !newIdCard.value || !newDeadline.value) {
      showToast('warning', '请填写必填项');
      return;
    }

    creating.value = true;
    try {
      const res = await api.createReview({
        customerName: newCustomerName.value,
        idCard: newIdCard.value,
        priority: newPriority.value,
        deadline: newDeadline.value,
        responsiblePerson: newResponsiblePerson.value,
        auditRemark: newAuditRemark.value,
      });

      if (res.code === 0) {
        showToast('success', '创建成功');
        showCreateModal.value = false;
        resetForm();
        fetchReviews();
      } else {
        showToast('error', res.message);
      }
    } catch (e) {
      showToast('error', '创建失败');
    } finally {
      creating.value = false;
    }
  };

  const resetForm = () => {
    newCustomerName.value = '';
    newIdCard.value = '';
    newPriority.value = 'medium';
    newDeadline.value = '';
    newResponsiblePerson.value = user.value?.name || '';
    newAuditRemark.value = '';
  };

  const totalPages = Math.ceil(total.value / pageSize.value);

  return (
    <div class="space-y-6">
      <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 class="text-xl font-semibold text-neutral-700">开户复核单列表</h1>
          <p class="text-sm text-neutral-500 mt-1">共 {total.value} 条记录</p>
        </div>
        
        <div class="flex items-center gap-3">
          {(user.value?.role === 'advisor' || user.value?.role === 'manager') && (
            <button 
              class="btn-secondary"
              onClick$={() => nav('/import')}
            >
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
              </svg>
              批量导入
            </button>
          )}
          {(user.value?.role === 'advisor' || user.value?.role === 'manager') && (
            <button 
              class="btn-primary"
              onClick$={() => showCreateModal.value = true}
            >
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
              </svg>
              新建复核单
            </button>
          )}
        </div>
      </div>

      <div class="card p-4">
        <div class="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label class="label">状态</label>
            <select 
              class="input"
              value={filterStatus.value}
              onChange$={(e) => filterStatus.value = (e.target as HTMLSelectElement).value as ReviewStatus | ''}
            >
              <option value="">全部</option>
              <option value="pending">待派发</option>
              <option value="processing">处理中</option>
              <option value="closed">已关闭</option>
              <option value="rejected">退回补正</option>
            </select>
          </div>
          <div>
            <label class="label">优先级</label>
            <select 
              class="input"
              value={filterPriority.value}
              onChange$={(e) => filterPriority.value = (e.target as HTMLSelectElement).value as Priority | ''}
            >
              <option value="">全部</option>
              <option value="high">高</option>
              <option value="medium">中</option>
              <option value="low">低</option>
            </select>
          </div>
          <div>
            <label class="label">异常标签</label>
            <select 
              class="input"
              value={filterException.value}
              onChange$={(e) => filterException.value = (e.target as HTMLSelectElement).value}
            >
              <option value="">全部</option>
              <option value="缺料">缺料</option>
              <option value="超时">超时</option>
            </select>
          </div>
          <div class="flex items-end gap-2">
            <button class="btn-primary flex-1" onClick$={handleFilter}>
              查询
            </button>
            <button class="btn-secondary flex-1" onClick$={handleReset}>
              重置
            </button>
          </div>
        </div>
      </div>

      <div class="card overflow-hidden">
        <div class="overflow-x-auto">
          <table class="w-full">
            <thead>
              <tr class="table-header">
                <th class="px-6 py-3 text-left">单据编号</th>
                <th class="px-6 py-3 text-left">客户名称</th>
                <th class="px-6 py-3 text-left">责任人</th>
                <th class="px-6 py-3 text-left">优先级</th>
                <th class="px-6 py-3 text-left">截止时间</th>
                <th class="px-6 py-3 text-left">当前处理人</th>
                <th class="px-6 py-3 text-left">状态</th>
                <th class="px-6 py-3 text-left">异常标签</th>
                <th class="px-6 py-3 text-left">操作</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-neutral-200">
              {loading.value ? (
                <tr>
                  <td colspan="9" class="px-6 py-12 text-center text-neutral-500">
                    <div class="flex items-center justify-center gap-2">
                      <svg class="animate-spin w-5 h-5" fill="none" viewBox="0 0 24 24">
                        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                        <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                      </svg>
                      加载中...
                    </div>
                  </td>
                </tr>
              ) : reviews.value.length === 0 ? (
                <tr>
                  <td colspan="9" class="px-6 py-12 text-center text-neutral-500">
                    暂无数据
                  </td>
                </tr>
              ) : (
                reviews.value.map(review => (
                  <tr 
                    key={review.id} 
                    class="hover:bg-neutral-50 transition-colors cursor-pointer"
                    onClick$={() => nav(`/review/${review.id}`)}
                  >
                    <td class="px-6 py-4">
                      <span class="font-mono text-sm text-primary-600">{review.orderNo}</span>
                    </td>
                    <td class="px-6 py-4">
                      <span class="font-medium text-neutral-700">{review.customerName}</span>
                    </td>
                    <td class="px-6 py-4 text-sm text-neutral-600">
                      {review.responsiblePerson}
                    </td>
                    <td class="px-6 py-4">
                      <div class="flex items-center gap-2">
                        <span class={`w-2 h-2 rounded-full ${PriorityMap[review.priority].dotColor}`}></span>
                        <span class={`text-sm ${PriorityMap[review.priority].color}`}>
                          {PriorityMap[review.priority].label}
                        </span>
                      </div>
                    </td>
                    <td class="px-6 py-4 text-sm text-neutral-600">
                      {review.deadline}
                    </td>
                    <td class="px-6 py-4 text-sm text-neutral-600">
                      {RoleMap[review.currentHandler] || review.currentHandler}
                    </td>
                    <td class="px-6 py-4">
                      <span class={`status-tag ${StatusMap[review.status].color}`}>
                        {StatusMap[review.status].label}
                      </span>
                    </td>
                    <td class="px-6 py-4">
                      <div class="flex flex-wrap gap-1">
                        {review.exceptionTags.map((tag, idx) => (
                          <span key={idx} class="exception-tag">
                            {tag}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td class="px-6 py-4">
                      <button 
                        class="text-primary-600 hover:text-primary-700 text-sm font-medium"
                        onClick$={(e) => {
                          e.stopPropagation();
                          nav(`/review/${review.id}`);
                        }}
                      >
                        查看详情
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div class="flex items-center justify-between px-6 py-4 border-t border-neutral-200">
            <div class="text-sm text-neutral-500">
              显示 {(page.value - 1) * pageSize.value + 1} - {Math.min(page.value * pageSize.value, total.value)} 条，共 {total.value} 条
            </div>
            <div class="flex items-center gap-2">
              <button 
                class="btn-secondary px-3 py-1.5 text-sm"
                disabled={page.value === 1}
                onClick$={() => { page.value--; fetchReviews(); }}
              >
                上一页
              </button>
              <span class="text-sm text-neutral-600">
                {page.value} / {totalPages}
              </span>
              <button 
                class="btn-secondary px-3 py-1.5 text-sm"
                disabled={page.value === totalPages}
                onClick$={() => { page.value++; fetchReviews(); }}
              >
                下一页
              </button>
            </div>
          </div>
        )}
      </div>

      <Modal 
        show={showCreateModal.value} 
        onClose$={() => { showCreateModal.value = false; resetForm(); }}
        title="新建开户复核单"
      >
        <div class="space-y-4">
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label class="label">客户姓名 <span class="text-danger-500">*</span></label>
              <input 
                type="text" 
                class="input" 
                placeholder="请输入客户姓名"
                value={newCustomerName.value}
                onInput$={(e) => newCustomerName.value = (e.target as HTMLInputElement).value}
              />
            </div>
            <div>
              <label class="label">身份证号 <span class="text-danger-500">*</span></label>
              <input 
                type="text" 
                class="input" 
                placeholder="请输入身份证号"
                value={newIdCard.value}
                onInput$={(e) => newIdCard.value = (e.target as HTMLInputElement).value}
              />
            </div>
            <div>
              <label class="label">优先级 <span class="text-danger-500">*</span></label>
              <select 
                class="input"
                value={newPriority.value}
                onChange$={(e) => newPriority.value = (e.target as HTMLSelectElement).value as Priority}
              >
                <option value="high">高</option>
                <option value="medium">中</option>
                <option value="low">低</option>
              </select>
            </div>
            <div>
              <label class="label">截止日期 <span class="text-danger-500">*</span></label>
              <input 
                type="date" 
                class="input"
                value={newDeadline.value}
                onInput$={(e) => newDeadline.value = (e.target as HTMLInputElement).value}
              />
            </div>
            <div>
              <label class="label">责任人</label>
              <input 
                type="text" 
                class="input" 
                placeholder="请输入责任人"
                value={newResponsiblePerson.value}
                onInput$={(e) => newResponsiblePerson.value = (e.target as HTMLInputElement).value}
              />
            </div>
            <div class="md:col-span-2">
              <label class="label">审计备注</label>
              <textarea 
                class="input min-h-[80px]" 
                placeholder="请输入备注信息"
                value={newAuditRemark.value}
                onInput$={(e) => newAuditRemark.value = (e.target as HTMLTextAreaElement).value}
              />
            </div>
          </div>

          <div class="flex justify-end gap-3 pt-4 border-t border-neutral-100">
            <button 
              class="btn-secondary"
              onClick$={() => { showCreateModal.value = false; resetForm(); }}
            >
              取消
            </button>
            <button 
              class="btn-primary"
              disabled={creating.value}
              onClick$={handleCreate}
            >
              {creating.value ? '创建中...' : '创建'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
});
