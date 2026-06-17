import { component$, useSignal, useTask$ } from '@builder.io/qwik';
import { useNavigate, useLocation } from '@builder.io/qwik-city';
import { api } from '@/utils/api';
import { getUser } from '@/utils/auth';
import { showToast } from '@/components/Toast';
import { Modal } from '@/components/Modal';
import type { 
  ReviewDetailResponse, UserInfo, ReviewStatus, 
  AccountMaterialsInfo, ImageMaterialsInfo, ArchiveInfo,
  SaveMaterialsRequest, SaveImagesRequest, SaveArchiveRequest
} from '@/types';
import { StatusMap, PriorityMap, RoleMap, ErrorCodeMap } from '@/types';

export default component$(() => {
  const nav = useNavigate();
  const loc = useLocation();
  const user = useSignal<UserInfo | null>(null);
  const loading = useSignal(true);
  const detail = useSignal<ReviewDetailResponse | null>(null);
  
  const activeTab = useSignal<'materials' | 'images' | 'archive'>('materials');
  
  const showRejectModal = useSignal(false);
  const showCloseModal = useSignal(false);
  const processing = useSignal(false);
  
  const rejectReason = useSignal('');
  const rejectRemark = useSignal('');
  
  const materialsForm = useSignal<AccountMaterialsInfo>({
    idCardFront: false,
    idCardBack: false,
    bankCard: false,
    riskAssessment: false,
    accountApplication: false,
  });
  
  const imagesForm = useSignal<ImageMaterialsInfo>({
    signaturePhoto: false,
    scenePhoto: false,
    idCardHoldPhoto: false,
    bankCardHoldPhoto: false,
  });
  
  const archiveForm = useSignal<ArchiveInfo>({
    reviewOpinion: '',
    archiveStatus: 'pending',
    reviewer: '',
    reviewTime: '',
    archiveNumber: '',
    archiveLocation: '',
  });

  const reviewId = parseInt(loc.params.id || '0');

  useTask$(async () => {
    user.value = getUser();
    if (!user.value) {
      nav('/login');
      return;
    }
    await fetchDetail();
  });

  const fetchDetail = async () => {
    loading.value = true;
    try {
      const res = await api.getReviewDetail(reviewId) as { code: number; message: string; data?: ReviewDetailResponse };
      if (res.code === 0 && res.data) {
        detail.value = res.data;
        materialsForm.value = { ...res.data.accountMaterials };
        imagesForm.value = { ...res.data.imageMaterials };
        archiveForm.value = { ...res.data.archive };
      } else {
        showToast('error', res.message);
      }
    } catch (e) {
      showToast('error', '获取详情失败');
    } finally {
      loading.value = false;
    }
  };

  const handleStartProcess = async () => {
    if (!detail.value) return;
    
    processing.value = true;
    try {
      const res = await api.updateStatus(reviewId, {
        targetStatus: 'processing' as ReviewStatus,
        version: detail.value.basicInfo.version,
      });
      
      if (res.code === 0) {
        showToast('success', '已开始处理');
        fetchDetail();
      } else {
        const msg = ErrorCodeMap[res.code] || res.message;
        showToast('error', msg);
      }
    } catch (e) {
      showToast('error', '操作失败');
    } finally {
      processing.value = false;
    }
  };

  const handleReject = async () => {
    if (!detail.value || !rejectReason.value.trim()) {
      showToast('warning', '请填写退回原因');
      return;
    }
    
    processing.value = true;
    try {
      const res = await api.updateStatus(reviewId, {
        targetStatus: 'rejected' as ReviewStatus,
        version: detail.value.basicInfo.version,
        rejectReason: rejectReason.value,
        remark: rejectRemark.value,
      });
      
      if (res.code === 0) {
        showToast('success', '已退回补正');
        showRejectModal.value = false;
        rejectReason.value = '';
        rejectRemark.value = '';
        fetchDetail();
      } else {
        const msg = ErrorCodeMap[res.code] || res.message;
        showToast('error', msg);
      }
    } catch (e) {
      showToast('error', '操作失败');
    } finally {
      processing.value = false;
    }
  };

  const handleClose = async () => {
    if (!detail.value) return;
    
    processing.value = true;
    try {
      const res = await api.updateStatus(reviewId, {
        targetStatus: 'closed' as ReviewStatus,
        version: detail.value.basicInfo.version,
      });
      
      if (res.code === 0) {
        showToast('success', '已复核通过，顺利办结');
        showCloseModal.value = false;
        fetchDetail();
      } else {
        const msg = ErrorCodeMap[res.code] || res.message;
        showToast('error', msg);
        showCloseModal.value = false;
      }
    } catch (e) {
      showToast('error', '操作失败');
    } finally {
      processing.value = false;
    }
  };

  const handleSaveMaterials = async () => {
    if (!detail.value) return;
    
    processing.value = true;
    try {
      const req: SaveMaterialsRequest = { ...materialsForm.value };
      const res = await api.saveMaterials(reviewId, req);
      
      if (res.code === 0) {
        showToast('success', '开户资料已保存');
        fetchDetail();
      } else {
        const msg = ErrorCodeMap[res.code] || res.message;
        showToast('error', msg);
      }
    } catch (e) {
      showToast('error', '保存失败');
    } finally {
      processing.value = false;
    }
  };

  const handleSaveImages = async () => {
    if (!detail.value) return;
    
    processing.value = true;
    try {
      const req: SaveImagesRequest = { ...imagesForm.value };
      const res = await api.saveImages(reviewId, req);
      
      if (res.code === 0) {
        showToast('success', '影像资料已保存');
        fetchDetail();
      } else {
        const msg = ErrorCodeMap[res.code] || res.message;
        showToast('error', msg);
      }
    } catch (e) {
      showToast('error', '保存失败');
    } finally {
      processing.value = false;
    }
  };

  const handleSaveArchive = async () => {
    if (!detail.value) return;
    
    processing.value = true;
    try {
      const req: SaveArchiveRequest = { 
        reviewOpinion: archiveForm.value.reviewOpinion,
        archiveStatus: archiveForm.value.archiveStatus,
        archiveNumber: archiveForm.value.archiveNumber,
        archiveLocation: archiveForm.value.archiveLocation,
      };
      const res = await api.saveArchive(reviewId, req);
      
      if (res.code === 0) {
        showToast('success', '复核归档已保存');
        fetchDetail();
      } else {
        const msg = ErrorCodeMap[res.code] || res.message;
        showToast('error', msg);
      }
    } catch (e) {
      showToast('error', '保存失败');
    } finally {
      processing.value = false;
    }
  };

  const canStartProcess = () => {
    if (!detail.value || !user.value) return false;
    return user.value.role === 'specialist' && 
           (detail.value.basicInfo.status === 'pending' || detail.value.basicInfo.status === 'rejected');
  };

  const canReject = () => {
    if (!detail.value || !user.value) return false;
    return (user.value.role === 'specialist' || user.value.role === 'manager') && 
           detail.value.basicInfo.status === 'processing';
  };

  const canClose = () => {
    if (!detail.value || !user.value) return false;
    return user.value.role === 'manager' && 
           detail.value.basicInfo.status === 'processing';
  };

  const canEditMaterials = () => {
    if (!user.value) return false;
    return user.value.role === 'specialist' || user.value.role === 'manager';
  };

  const canEditArchive = () => {
    if (!user.value) return false;
    return user.value.role === 'manager';
  };

  const isMaterialsComplete = () => {
    const m = materialsForm.value;
    return m.idCardFront && m.idCardBack && m.bankCard && m.riskAssessment && m.accountApplication;
  };

  const isImagesComplete = () => {
    const i = imagesForm.value;
    return i.signaturePhoto && i.scenePhoto && i.idCardHoldPhoto && i.bankCardHoldPhoto;
  };

  const isArchiveComplete = () => {
    const a = archiveForm.value;
    return a.reviewOpinion.trim() !== '' && a.archiveStatus === 'completed';
  };

  if (loading.value) {
    return (
      <div class="flex items-center justify-center h-64">
        <div class="flex items-center gap-2 text-neutral-500">
          <svg class="animate-spin w-5 h-5" fill="none" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth={4}></circle>
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
          加载中...
        </div>
      </div>
    );
  }

  if (!detail.value) {
    return (
      <div class="text-center py-12">
        <p class="text-neutral-500 mb-4">未找到该开户复核单</p>
        <button class="btn-primary" onClick$={() => nav('/')}>返回列表</button>
      </div>
    );
  }

  const basicInfo = detail.value.basicInfo;

  return (
    <div class="space-y-6">
      <div class="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div class="flex items-center gap-4">
          <button 
            class="btn-secondary !p-2"
            onClick$={() => nav('/')}
          >
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <div>
            <div class="flex items-center gap-3">
              <h1 class="text-xl font-semibold text-neutral-700">开户复核单详情</h1>
              <span class={`status-tag ${StatusMap[basicInfo.status].color}`}>
                {StatusMap[basicInfo.status].label}
              </span>
              {basicInfo.isTimeout && (
                <span class="exception-tag">超时</span>
              )}
            </div>
            <p class="text-sm text-neutral-500 mt-1">
              单据编号：<span class="font-mono text-primary-600">{basicInfo.orderNo}</span>
            </p>
          </div>
        </div>

        <div class="flex items-center gap-2">
          {canStartProcess() && (
            <button 
              class="btn-primary"
              disabled={processing.value || basicInfo.isTimeout}
              onClick$={handleStartProcess}
            >
              {basicInfo.isTimeout ? '已超时' : '开始处理'}
            </button>
          )}
          {canReject() && (
            <button 
              class="btn-secondary"
              disabled={processing.value}
              onClick$={() => showRejectModal.value = true}
            >
              退回补正
            </button>
          )}
          {canClose() && (
            <button 
              class="btn-primary"
              disabled={processing.value}
              onClick$={() => showCloseModal.value = true}
            >
              复核通过
            </button>
          )}
        </div>
      </div>

      <div class="card p-6">
        <h2 class="text-lg font-semibold text-neutral-700 mb-4">基本信息</h2>
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <div>
            <p class="text-sm text-neutral-500 mb-1">客户姓名</p>
            <p class="text-base font-medium text-neutral-700">{basicInfo.customerName}</p>
          </div>
          <div>
            <p class="text-sm text-neutral-500 mb-1">身份证号</p>
            <p class="text-base font-mono text-neutral-700">{basicInfo.idCard}</p>
          </div>
          <div>
            <p class="text-sm text-neutral-500 mb-1">优先级</p>
            <div class="flex items-center gap-2">
              <span class={`w-2 h-2 rounded-full ${PriorityMap[basicInfo.priority].dotColor}`}></span>
              <span class={`text-base ${PriorityMap[basicInfo.priority].color}`}>
                {PriorityMap[basicInfo.priority].label}
              </span>
            </div>
          </div>
          <div>
            <p class="text-sm text-neutral-500 mb-1">责任人</p>
            <p class="text-base text-neutral-700">{basicInfo.responsiblePerson}</p>
          </div>
          <div>
            <p class="text-sm text-neutral-500 mb-1">创建人</p>
            <p class="text-base text-neutral-700">{RoleMap[basicInfo.creator] || basicInfo.creator}</p>
          </div>
          <div>
            <p class="text-sm text-neutral-500 mb-1">当前处理人</p>
            <p class="text-base text-neutral-700">{RoleMap[basicInfo.currentHandler] || basicInfo.currentHandler}</p>
          </div>
          <div>
            <p class="text-sm text-neutral-500 mb-1">截止时间</p>
            <p class={`text-base ${basicInfo.isTimeout ? 'text-danger-600 font-medium' : 'text-neutral-700'}`}>
              {basicInfo.deadline}
            </p>
          </div>
          <div>
            <p class="text-sm text-neutral-500 mb-1">异常标签</p>
            <div class="flex flex-wrap gap-1">
              {basicInfo.exceptionTags.length > 0 ? (
                basicInfo.exceptionTags.map((tag, idx) => (
                  <span key={idx} class="exception-tag">{tag}</span>
                ))
              ) : (
                <span class="text-neutral-400">无</span>
              )}
            </div>
          </div>
          <div class="md:col-span-2">
            <p class="text-sm text-neutral-500 mb-1">审计备注</p>
            <p class="text-base text-neutral-700">{basicInfo.auditRemark || '无'}</p>
          </div>
          <div class="md:col-span-2">
            <p class="text-sm text-neutral-500 mb-1">退回原因</p>
            <p class="text-base text-danger-600">{basicInfo.rejectReason || '无'}</p>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="flex border-b border-neutral-200">
          <button 
            class={`px-6 py-4 text-sm font-medium border-b-2 transition-colors ${
              activeTab.value === 'materials' 
                ? 'border-primary-500 text-primary-600' 
                : 'border-transparent text-neutral-500 hover:text-neutral-700'
            }`}
            onClick$={() => activeTab.value = 'materials'}
          >
            <div class="flex items-center gap-2">
              <span>开户资料</span>
              {isMaterialsComplete() ? (
                <span class="w-2 h-2 rounded-full bg-success-500"></span>
              ) : (
                <span class="w-2 h-2 rounded-full bg-warning-500"></span>
              )}
            </div>
          </button>
          <button 
            class={`px-6 py-4 text-sm font-medium border-b-2 transition-colors ${
              activeTab.value === 'images' 
                ? 'border-primary-500 text-primary-600' 
                : 'border-transparent text-neutral-500 hover:text-neutral-700'
            }`}
            onClick$={() => activeTab.value = 'images'}
          >
            <div class="flex items-center gap-2">
              <span>影像补正</span>
              {isImagesComplete() ? (
                <span class="w-2 h-2 rounded-full bg-success-500"></span>
              ) : (
                <span class="w-2 h-2 rounded-full bg-warning-500"></span>
              )}
            </div>
          </button>
          <button 
            class={`px-6 py-4 text-sm font-medium border-b-2 transition-colors ${
              activeTab.value === 'archive' 
                ? 'border-primary-500 text-primary-600' 
                : 'border-transparent text-neutral-500 hover:text-neutral-700'
            }`}
            onClick$={() => activeTab.value = 'archive'}
          >
            <div class="flex items-center gap-2">
              <span>复核归档</span>
              {isArchiveComplete() ? (
                <span class="w-2 h-2 rounded-full bg-success-500"></span>
              ) : (
                <span class="w-2 h-2 rounded-full bg-warning-500"></span>
              )}
            </div>
          </button>
        </div>

        <div class="p-6">
          {activeTab.value === 'materials' && (
            <div class="space-y-6">
              <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {[
                  { key: 'idCardFront', label: '身份证正面' },
                  { key: 'idCardBack', label: '身份证反面' },
                  { key: 'bankCard', label: '银行卡' },
                  { key: 'riskAssessment', label: '风险测评报告' },
                  { key: 'accountApplication', label: '开户申请书' },
                ].map(item => (
                  <div key={item.key} class="flex items-center gap-3 p-4 bg-neutral-50 rounded-lg">
                    <input 
                      type="checkbox" 
                      id={item.key}
                      checked={materialsForm.value[item.key as keyof AccountMaterialsInfo]}
                      disabled={!canEditMaterials()}
                      onChange$={(e) => {
                        materialsForm.value = {
                          ...materialsForm.value,
                          [item.key]: (e.target as HTMLInputElement).checked
                        };
                      }}
                      class="w-5 h-5 text-primary-500 rounded border-neutral-300 focus:ring-primary-500"
                    />
                    <label for={item.key} class={`flex-1 ${
                      materialsForm.value[item.key as keyof AccountMaterialsInfo] 
                        ? 'text-success-700' 
                        : 'text-neutral-600'
                    } ${!canEditMaterials() ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}>
                      {item.label}
                    </label>
                    {materialsForm.value[item.key as keyof AccountMaterialsInfo] && (
                      <svg class="w-5 h-5 text-success-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                    )}
                  </div>
                ))}
              </div>

              {canEditMaterials() && (
                <div class="flex justify-end pt-4 border-t border-neutral-100">
                  <button 
                    class="btn-primary"
                    disabled={processing.value}
                    onClick$={handleSaveMaterials}
                  >
                    保存资料
                  </button>
                </div>
              )}
            </div>
          )}

          {activeTab.value === 'images' && (
            <div class="space-y-6">
              <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[
                  { key: 'signaturePhoto', label: '客户签名照' },
                  { key: 'scenePhoto', label: '开户场景照' },
                  { key: 'idCardHoldPhoto', label: '手持身份证照' },
                  { key: 'bankCardHoldPhoto', label: '手持银行卡照' },
                ].map(item => (
                  <div key={item.key} class="flex items-center gap-3 p-4 bg-neutral-50 rounded-lg">
                    <input 
                      type="checkbox" 
                      id={item.key}
                      checked={imagesForm.value[item.key as keyof ImageMaterialsInfo]}
                      disabled={!canEditMaterials()}
                      onChange$={(e) => {
                        imagesForm.value = {
                          ...imagesForm.value,
                          [item.key]: (e.target as HTMLInputElement).checked
                        };
                      }}
                      class="w-5 h-5 text-primary-500 rounded border-neutral-300 focus:ring-primary-500"
                    />
                    <label for={item.key} class={`flex-1 ${
                      imagesForm.value[item.key as keyof ImageMaterialsInfo] 
                        ? 'text-success-700' 
                        : 'text-neutral-600'
                    } ${!canEditMaterials() ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}>
                      {item.label}
                    </label>
                    {imagesForm.value[item.key as keyof ImageMaterialsInfo] && (
                      <svg class="w-5 h-5 text-success-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                    )}
                  </div>
                ))}
              </div>

              {canEditMaterials() && (
                <div class="flex justify-end pt-4 border-t border-neutral-100">
                  <button 
                    class="btn-primary"
                    disabled={processing.value}
                    onClick$={handleSaveImages}
                  >
                    保存影像
                  </button>
                </div>
              )}
            </div>
          )}

          {activeTab.value === 'archive' && (
            <div class="space-y-6">
              <div class="grid grid-cols-1 gap-4">
                <div>
                  <label class="label">复核意见</label>
                  <textarea 
                    class="input min-h-[120px]"
                    placeholder="请输入复核意见..."
                    value={archiveForm.value.reviewOpinion}
                    disabled={!canEditArchive()}
                    onInput$={(e) => {
                      archiveForm.value = {
                        ...archiveForm.value,
                        reviewOpinion: (e.target as HTMLTextAreaElement).value
                      };
                    }}
                  />
                </div>
                <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label class="label">归档状态</label>
                    <select 
                      class="input"
                      value={archiveForm.value.archiveStatus}
                      disabled={!canEditArchive()}
                      onChange$={(e) => {
                        archiveForm.value = {
                          ...archiveForm.value,
                          archiveStatus: (e.target as HTMLSelectElement).value as 'pending' | 'completed'
                        };
                      }}
                    >
                      <option value="pending">待归档</option>
                      <option value="completed">已归档</option>
                    </select>
                  </div>
                  <div>
                    <label class="label">归档编号</label>
                    <input 
                      type="text" 
                      class="input"
                      placeholder="如：ARC202506180001"
                      value={archiveForm.value.archiveNumber || ''}
                      disabled={!canEditArchive()}
                      onInput$={(e) => {
                        archiveForm.value = {
                          ...archiveForm.value,
                          archiveNumber: (e.target as HTMLInputElement).value
                        };
                      }}
                    />
                  </div>
                </div>
                <div>
                  <label class="label">归档位置</label>
                  <input 
                    type="text" 
                    class="input"
                    placeholder="如：A区-3号柜-第5层"
                    value={archiveForm.value.archiveLocation || ''}
                    disabled={!canEditArchive()}
                    onInput$={(e) => {
                      archiveForm.value = {
                        ...archiveForm.value,
                        archiveLocation: (e.target as HTMLInputElement).value
                      };
                    }}
                  />
                </div>
                {archiveForm.value.reviewer && (
                  <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <p class="text-sm text-neutral-500 mb-1">复核人</p>
                      <p class="text-base text-neutral-700">{RoleMap[archiveForm.value.reviewer] || archiveForm.value.reviewer}</p>
                    </div>
                    <div>
                      <p class="text-sm text-neutral-500 mb-1">复核时间</p>
                      <p class="text-base text-neutral-700">{archiveForm.value.reviewTime || '-'}</p>
                    </div>
                  </div>
                )}
              </div>

              {canEditArchive() && (
                <div class="flex justify-end pt-4 border-t border-neutral-100">
                  <button 
                    class="btn-primary"
                    disabled={processing.value}
                    onClick$={handleSaveArchive}
                  >
                    保存归档
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div class="card p-6">
        <h2 class="text-lg font-semibold text-neutral-700 mb-4">处理结果</h2>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div class={`p-4 rounded-lg border ${
            isMaterialsComplete() ? 'bg-success-50 border-success-200' : 'bg-warning-50 border-warning-200'
          }`}>
            <div class="flex items-center gap-2 mb-2">
              {isMaterialsComplete() ? (
                <svg class="w-5 h-5 text-success-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                </svg>
              ) : (
                <svg class="w-5 h-5 text-warning-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              )}
              <span class={`font-medium ${
                isMaterialsComplete() ? 'text-success-700' : 'text-warning-700'
              }`}>开户资料</span>
            </div>
            <p class={`text-sm ${
              isMaterialsComplete() ? 'text-success-600' : 'text-warning-600'
            }`}>
              {isMaterialsComplete() ? '已齐全' : '待补正'}
            </p>
          </div>
          <div class={`p-4 rounded-lg border ${
            isImagesComplete() ? 'bg-success-50 border-success-200' : 'bg-warning-50 border-warning-200'
          }`}>
            <div class="flex items-center gap-2 mb-2">
              {isImagesComplete() ? (
                <svg class="w-5 h-5 text-success-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                </svg>
              ) : (
                <svg class="w-5 h-5 text-warning-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              )}
              <span class={`font-medium ${
                isImagesComplete() ? 'text-success-700' : 'text-warning-700'
              }`}>影像资料</span>
            </div>
            <p class={`text-sm ${
              isImagesComplete() ? 'text-success-600' : 'text-warning-600'
            }`}>
              {isImagesComplete() ? '已齐全' : '待补正'}
            </p>
          </div>
          <div class={`p-4 rounded-lg border ${
            isArchiveComplete() ? 'bg-success-50 border-success-200' : 'bg-warning-50 border-warning-200'
          }`}>
            <div class="flex items-center gap-2 mb-2">
              {isArchiveComplete() ? (
                <svg class="w-5 h-5 text-success-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                </svg>
              ) : (
                <svg class="w-5 h-5 text-warning-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              )}
              <span class={`font-medium ${
                isArchiveComplete() ? 'text-success-700' : 'text-warning-700'
              }`}>复核归档</span>
            </div>
            <p class={`text-sm ${
              isArchiveComplete() ? 'text-success-600' : 'text-warning-600'
            }`}>
              {isArchiveComplete() ? '已完成' : '待处理'}
            </p>
          </div>
        </div>
      </div>

      <div class="card p-6">
        <h2 class="text-lg font-semibold text-neutral-700 mb-4">审计备注</h2>
        <div class="space-y-4">
          {detail.value.auditLogs.length === 0 ? (
            <p class="text-neutral-500 text-center py-4">暂无审计记录</p>
          ) : (
            <div class="relative">
              <div class="absolute left-4 top-0 bottom-0 w-0.5 bg-neutral-200"></div>
              <div class="space-y-6">
                {detail.value.auditLogs.map((log, idx) => (
                  <div key={log.id} class="relative pl-10">
                    <div class={`absolute left-2 w-5 h-5 rounded-full border-2 ${
                      log.newStatus === 'closed' ? 'bg-success-500 border-success-500' :
                      log.newStatus === 'rejected' ? 'bg-danger-500 border-danger-500' :
                      log.newStatus === 'processing' ? 'bg-primary-500 border-primary-500' :
                      'bg-white border-neutral-300'
                    }`}></div>
                    <div class="bg-neutral-50 rounded-lg p-4">
                      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
                        <div class="flex items-center gap-2">
                          <span class="font-medium text-neutral-700">{log.operator}</span>
                          <span class="text-sm text-neutral-500">{log.operation}</span>
                          {log.oldStatus && log.newStatus && (
                            <div class="flex items-center gap-1">
                              <span class="text-xs px-2 py-0.5 rounded bg-neutral-200 text-neutral-600">
                                {StatusMap[log.oldStatus as ReviewStatus]?.label || log.oldStatus}
                              </span>
                              <svg class="w-4 h-4 text-neutral-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" />
                              </svg>
                              <span class="text-xs px-2 py-0.5 rounded bg-primary-100 text-primary-700">
                                {StatusMap[log.newStatus as ReviewStatus]?.label || log.newStatus}
                              </span>
                            </div>
                          )}
                        </div>
                        <span class="text-xs text-neutral-400">{log.createdAt}</span>
                      </div>
                      {log.remark && (
                        <p class="text-sm text-neutral-600">{log.remark}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <Modal 
        show={showRejectModal.value} 
        onClose$={() => { showRejectModal.value = false; rejectReason.value = ''; rejectRemark.value = ''; }}
        title="退回补正"
      >
        <div class="space-y-4">
          <div>
            <label class="label">退回原因 <span class="text-danger-500">*</span></label>
            <textarea 
              class="input min-h-[100px]" 
              placeholder="请详细说明需要补正的内容..."
              value={rejectReason.value}
              onInput$={(e) => rejectReason.value = (e.target as HTMLTextAreaElement).value}
            />
          </div>
          <div>
            <label class="label">备注说明</label>
            <textarea 
              class="input min-h-[80px]" 
              placeholder="可选，补充说明..."
              value={rejectRemark.value}
              onInput$={(e) => rejectRemark.value = (e.target as HTMLTextAreaElement).value}
            />
          </div>
          <div class="flex justify-end gap-3 pt-4 border-t border-neutral-100">
            <button 
              class="btn-secondary"
              onClick$={() => { showRejectModal.value = false; rejectReason.value = ''; rejectRemark.value = ''; }}
            >
              取消
            </button>
            <button 
              class="btn-primary !bg-danger-500 !hover:bg-danger-600"
              disabled={processing.value || !rejectReason.value.trim()}
              onClick$={handleReject}
            >
              {processing.value ? '处理中...' : '确认退回'}
            </button>
          </div>
        </div>
      </Modal>

      <Modal 
        show={showCloseModal.value} 
        onClose$={() => showCloseModal.value = false}
        title="复核通过"
      >
        <div class="space-y-4">
          <div class="p-4 bg-primary-50 rounded-lg border border-primary-200">
            <p class="text-sm text-primary-700 mb-2 font-medium">复核确认</p>
            <ul class="text-sm text-primary-600 space-y-1">
              <li class="flex items-center gap-2">
                {isMaterialsComplete() ? (
                  <svg class="w-4 h-4 text-success-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                  </svg>
                ) : (
                  <svg class="w-4 h-4 text-danger-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                )}
                开户资料{isMaterialsComplete() ? '已齐全' : '不齐全'}
              </li>
              <li class="flex items-center gap-2">
                {isImagesComplete() ? (
                  <svg class="w-4 h-4 text-success-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                  </svg>
                ) : (
                  <svg class="w-4 h-4 text-danger-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                )}
                影像资料{isImagesComplete() ? '已齐全' : '不齐全'}
              </li>
              <li class="flex items-center gap-2">
                {isArchiveComplete() ? (
                  <svg class="w-4 h-4 text-success-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                  </svg>
                ) : (
                  <svg class="w-4 h-4 text-danger-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                )}
                复核归档{isArchiveComplete() ? '已完成' : '未完成'}
              </li>
            </ul>
          </div>
          <p class="text-sm text-neutral-600">
            确认复核通过后，单据状态将变为「已关闭」，流程顺利办结。
          </p>
          <div class="flex justify-end gap-3 pt-4 border-t border-neutral-100">
            <button 
              class="btn-secondary"
              onClick$={() => showCloseModal.value = false}
            >
              取消
            </button>
            <button 
              class="btn-primary"
              disabled={processing.value}
              onClick$={handleClose}
            >
              {processing.value ? '处理中...' : '确认通过'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
});
