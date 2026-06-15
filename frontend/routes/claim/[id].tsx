import { Handlers, PageProps } from "$fresh/server.ts";
import { type Component } from "preact";

export const handler: Handlers = {
  GET(_req, ctx) {
    return ctx.render({});
  },
};

const ClaimDetail: Component<PageProps> = (props) => {
  const claimId = props.params.id;

  return (
    <div class="p-6">
      <div id="claimDetail">
        <div class="flex items-center justify-center h-64">
          <div class="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
        </div>
      </div>

      <script
        dangerouslySetInnerHTML={{
          __html: `
            const claimId = ${claimId};
            let currentClaim = null;
            
            async function loadClaimDetail() {
              try {
                const res = await fetch(API_BASE + '/policy-claims/' + claimId, {
                  headers: getAuthHeaders()
                });
                currentClaim = await res.json();
                renderDetail(currentClaim);
              } catch (err) {
                document.getElementById('claimDetail').innerHTML = 
                  '<div class="p-6 text-center text-red-600">' +
                  '<p>加载失败: ' + err.message + '</p>' +
                  '<a href="/" class="text-blue-600 hover:underline mt-4 inline-block">← 返回列表</a>' +
                  '</div>';
              }
            }
            
            function renderDetail(claim) {
              const currency = formatCurrency(claim.claim_amount);
              const canProcess = checkCanProcess(claim);
              const canCorrect = checkCanCorrect(claim);
              const canReturn = checkCanReturn(claim);
              const canUpload = checkCanUpload(claim);
              
              const requiredEvidenceLabels = {
                'policy_document': '政策文件',
                'approval_letter': '审批函',
                'material_checklist': '材料清单',
                'verification_report': '核验报告',
                'registration_form': '登记表',
                'id_proof': '资质证明'
              };
              
              const missingHtml = claim.currentMissingEvidence && claim.currentMissingEvidence.length > 0
                ? '<div class="mb-4 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">' +
                    '<p class="text-yellow-700 text-sm">⚠️ 当前模块缺少必填证据: ' + claim.currentMissingEvidence.join(', ') + '</p>' +
                    '<p class="text-yellow-600 text-xs mt-1">需要: ' + (claim.requiredEvidence?.join(', ') || '') + '</p>' +
                  '</div>'
                : '';
              
              const attachmentsHtml = claim.attachments && claim.attachments.length > 0
                ? '<div class="space-y-2">' +
                    claim.attachments.map(att => 
                      '<div class="flex items-center justify-between p-3 bg-gray-50 rounded-lg">' +
                        '<div class="flex items-center gap-3">' +
                          '<span class="text-2xl">📄</span>' +
                          '<div>' +
                            '<p class="font-medium text-gray-800">' + att.filename + '</p>' +
                            '<p class="text-xs text-gray-500">类型: ' + att.evidence_type + ' · 上传: ' + (att.uploaded_by_name || '系统') + ' · ' + formatDate(att.uploaded_at) + '</p>' +
                          '</div>' +
                        '</div>' +
                        '<a href="' + att.file_path + '" class="text-blue-600 hover:underline text-sm">下载</a>' +
                      '</div>'
                    ).join('') +
                  '</div>'
                : '<p class="text-gray-400 text-center py-8">暂无附件</p>';
              
              const recordsHtml = claim.processingRecords.map((record, i) => 
                '<div class="relative pl-6 pb-4 border-l-2 border-gray-200 last:border-l-0">' +
                  '<div class="absolute left-0 top-0 w-3 h-3 -ml-1.5 rounded-full bg-blue-500"></div>' +
                  '<div class="flex items-center gap-2 mb-1">' +
                    '<span class="font-medium text-gray-800">' + record.handler_name + '</span>' +
                    '<span class="text-xs px-2 py-0.5 bg-gray-100 rounded-full">' + record.handler_role + '</span>' +
                    '<span class="text-xs text-gray-500">' + formatDate(record.created_at) + '</span>' +
                  '</div>' +
                  '<p class="text-sm font-medium text-blue-600">' + record.action + '</p>' +
                  '<p class="text-sm text-gray-600 mt-1">' + record.from_status + ' → ' + (record.to_status || '-') + '</p>' +
                  (record.opinion ? '<p class="text-sm text-gray-700 mt-1">意见: ' + record.opinion + '</p>' : '') +
                  (record.remark ? '<p class="text-sm text-gray-500 mt-1">备注: ' + record.remark + '</p>' : '') +
                  (record.return_reason ? '<p class="text-sm text-red-600 mt-1">退回原因: ' + record.return_reason + '</p>' : '') +
                  (record.correction_reason ? '<p class="text-sm text-orange-600 mt-1">补正原因: ' + record.correction_reason + '</p>' : '') +
                '</div>'
              ).join('');
              
              const auditHtml = claim.auditLogs.map(log =>
                '<div class="p-3 bg-gray-50 rounded-lg">' +
                  '<div class="flex items-center justify-between">' +
                    '<span class="font-medium text-gray-800 text-sm">' + (log.user_name || '系统') + '</span>' +
                    '<span class="text-xs text-gray-500">' + formatDate(log.created_at) + '</span>' +
                  '</div>' +
                  '<p class="text-sm text-blue-600 mt-1">' + log.action + '</p>' +
                  (log.module ? '<p class="text-xs text-gray-500">模块: ' + log.module + '</p>' : '') +
                  (log.batch_no ? '<p class="text-xs text-purple-600">批次: ' + log.batch_no + '</p>' : '') +
                '</div>'
              ).join('');
              
              const exceptionsHtml = claim.exceptions && claim.exceptions.length > 0
                ? '<div class="space-y-3">' +
                    claim.exceptions.map(exc =>
                      '<div class="p-3 border rounded-lg ' + (exc.resolved ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200') + '">' +
                        '<div class="flex items-center justify-between">' +
                          '<span class="text-sm font-medium ' + (exc.resolved ? 'text-green-700' : 'text-red-700') + '">' + exc.exception_type + '</span>' +
                          '<span class="text-xs px-2 py-0.5 rounded-full ' + (exc.resolved ? 'bg-green-200 text-green-800' : 'bg-red-200 text-red-800') + '">' + (exc.resolved ? '已解决' : '未解决') + '</span>' +
                        '</div>' +
                        '<p class="text-sm text-gray-700 mt-1">' + exc.exception_reason + '</p>' +
                        '<p class="text-xs text-gray-500 mt-2">检测人: ' + (exc.detected_by_name || '系统') + ' · ' + formatDate(exc.detected_at) + '</p>' +
                      '</div>'
                    ).join('') +
                  '</div>'
                : '<p class="text-gray-400 text-center py-8">暂无异常</p>';
              
              const previousOpinionHtml = claim.previous_opinion || claim.previous_remark
                ? '<div class="bg-white rounded-xl shadow-sm p-6">' +
                    '<h2 class="text-lg font-semibold mb-4">上一处理人意见</h2>' +
                    '<div class="p-4 bg-gray-50 rounded-lg">' +
                      (claim.previous_opinion ? '<p class="text-gray-800 mb-2"><span class="font-medium">意见：</span>' + claim.previous_opinion + '</p>' : '') +
                      (claim.previous_remark ? '<p class="text-gray-600 text-sm"><span class="font-medium">备注：</span>' + claim.previous_remark + '</p>' : '') +
                    '</div>' +
                  '</div>'
                : '';
              
              document.getElementById('claimDetail').innerHTML = 
                '<div class="mb-6">' +
                  '<a href="/" class="text-blue-600 hover:underline text-sm">← 返回列表</a>' +
                '</div>' +
                
                '<div class="mb-6 bg-white rounded-xl shadow-sm p-6">' +
                  '<div class="flex items-start justify-between">' +
                    '<div>' +
                      '<div class="flex items-center gap-3 mb-2">' +
                        '<h1 class="text-2xl font-bold text-gray-800">' + claim.claim_no + '</h1>' +
                        '<span class="px-3 py-1 rounded-full text-sm font-medium ' + statusColors[claim.status] + '">' + claim.status + '</span>' +
                        '<span class="px-3 py-1 rounded-full text-sm font-medium ' + moduleColors[claim.current_module] + '">' + claim.current_module + '</span>' +
                      '</div>' +
                      '<p class="text-gray-600">' + claim.company_name + ' - ' + claim.policy_type + '</p>' +
                      (claim.exception_reason ? '<div class="mt-3 p-3 bg-red-50 border border-red-200 rounded-lg"><p class="text-red-700 text-sm">⚠️ 异常: ' + claim.exception_reason + '</p></div>' : '') +
                    '</div>' +
                    '<div class="flex gap-2">' +
                      (canProcess ? '<button onclick="openProcessModal()" class="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm">✅ 办理</button>' : '') +
                      (canCorrect ? '<button onclick="openCorrectionModal()" class="px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-lg text-sm">📝 补正</button>' : '') +
                      (canReturn ? '<button onclick="openReturnModal()" class="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-sm">↩️ 退回</button>' : '') +
                      (canUpload ? '<button onclick="openUploadModal()" class="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-sm">📎 上传材料</button>' : '') +
                    '</div>' +
                  '</div>' +
                '</div>' +
                
                '<div class="grid grid-cols-3 gap-6">' +
                  '<div class="col-span-2 space-y-6">' +
                    '<div class="bg-white rounded-xl shadow-sm p-6">' +
                      '<h2 class="text-lg font-semibold mb-4">基本信息</h2>' +
                      '<div class="grid grid-cols-2 gap-4">' +
                        '<div><p class="text-sm text-gray-500">兑现金额</p><p class="text-xl font-bold text-gray-800">' + currency + '</p></div>' +
                        '<div><p class="text-sm text-gray-500">当前处理人</p><p class="text-lg font-medium text-gray-800">' + (claim.handler_name || '-') + '</p></div>' +
                        '<div><p class="text-sm text-gray-500">上一处理人</p><p class="text-lg font-medium text-gray-800">' + (claim.previous_handler_name || '-') + '</p></div>' +
                        '<div><p class="text-sm text-gray-500">到期日期</p><p class="text-lg font-medium ' + (claim.is_overdue ? 'text-red-600' : 'text-gray-800') + '">' + (claim.due_date || '-') + '</p></div>' +
                        '<div><p class="text-sm text-gray-500">导入批次</p><p class="text-lg font-medium text-gray-800">' + (claim.batch_no || '手动创建') + '</p></div>' +
                        '<div><p class="text-sm text-gray-500">来源</p><p class="text-lg font-medium text-gray-800">' + (claim.source || '-') + '</p></div>' +
                        '<div><p class="text-sm text-gray-500">离线台账</p><p class="text-lg font-medium text-gray-800">' + (claim.offline_ledger_no || '-') + '</p></div>' +
                        '<div><p class="text-sm text-gray-500">版本号</p><p class="text-lg font-medium text-gray-800">v' + claim.version + '</p></div>' +
                      '</div>' +
                    '</div>' +
                    
                    previousOpinionHtml +
                    
                    '<div class="bg-white rounded-xl shadow-sm p-6">' +
                      '<h2 class="text-lg font-semibold mb-4">附件材料</h2>' +
                      missingHtml +
                      attachmentsHtml +
                    '</div>' +
                    
                    '<div class="bg-white rounded-xl shadow-sm p-6">' +
                      '<h2 class="text-lg font-semibold mb-4">处理记录</h2>' +
                      '<div class="space-y-4">' + recordsHtml + '</div>' +
                    '</div>' +
                  '</div>' +
                  
                  '<div class="space-y-6">' +
                    '<div class="bg-white rounded-xl shadow-sm p-6">' +
                      '<h2 class="text-lg font-semibold mb-4">审计轨迹</h2>' +
                      '<div class="space-y-3 max-h-96 overflow-y-auto">' + auditHtml + '</div>' +
                    '</div>' +
                    
                    '<div class="bg-white rounded-xl shadow-sm p-6">' +
                      '<h2 class="text-lg font-semibold mb-4">异常记录</h2>' +
                      exceptionsHtml +
                    '</div>' +
                    
                    '<div class="bg-white rounded-xl shadow-sm p-6">' +
                      '<h2 class="text-lg font-semibold mb-4">导入追溯</h2>' +
                      '<div class="space-y-2 text-sm">' +
                        '<div class="flex justify-between"><span class="text-gray-500">来源</span><span class="text-gray-800">' + (claim.source || '-') + '</span></div>' +
                        '<div class="flex justify-between"><span class="text-gray-500">导入批次</span><span class="text-gray-800 font-mono">' + (claim.batch_no || '-') + '</span></div>' +
                        '<div class="flex justify-between"><span class="text-gray-500">离线台账</span><span class="text-gray-800">' + (claim.offline_ledger_no || '-') + '</span></div>' +
                        (claim.data_diff ? '<div class="mt-2 p-2 bg-yellow-50 rounded"><p class="text-xs text-yellow-700">数据差异: ' + (typeof claim.data_diff === 'string' ? claim.data_diff : JSON.stringify(claim.data_diff)) + '</p></div>' : '') +
                      '</div>' +
                    '</div>' +
                  '</div>' +
                '</div>' +
                
                getModalsHtml(claim);
              
              // 绑定表单事件
              bindFormEvents();
            }
            
            function checkCanProcess(claim) {
              const user = getCurrentUser();
              if (!user) return false;
              if (claim.status === '已回访') return false;
              if (claim.exception_reason) return false;
              
              if (user.role === '招商专员') return claim.status === '待分派';
              if (user.role === '招商主管') return claim.status === '已转办' && claim.current_module === '材料核验';
              if (user.role === '园区负责人') return claim.status === '已转办' && claim.current_module === '政策兑现';
              return false;
            }
            
            function checkCanCorrect(claim) {
              const user = getCurrentUser();
              if (!user) return false;
              return user.role === '招商专员' && (claim.status === '退回补正' || claim.exception_reason !== null);
            }
            
            function checkCanReturn(claim) {
              const user = getCurrentUser();
              if (!user) return false;
              if (claim.status === '已回访' || claim.status === '退回补正') return false;
              if (user.role === '招商专员') return false;
              return true;
            }
            
            function checkCanUpload(claim) {
              const user = getCurrentUser();
              if (!user) return false;
              return user.role === '招商专员';
            }
            
            function getModalsHtml(claim) {
              const evidenceOptions = (claim.requiredEvidence || []).map(e => 
                '<option value="' + e + '">' + e + '</option>'
              ).join('') + '<option value="other">其他材料</option>';
              
              const flows = {
                '待分派': ['已转办', '退回补正'],
                '已转办': ['已回访', '退回补正'],
                '退回补正': ['待分派']
              };
              const statusOptions = (flows[claim.status] || []).map(s => 
                '<option value="' + s + '">' + s + '</option>'
              ).join('');
              
              return \`
                <div id="processModal" class="fixed inset-0 bg-black/50 hidden items-center justify-center z-50">
                  <div class="bg-white rounded-xl p-6 w-full max-w-lg mx-4">
                    <h3 class="text-lg font-bold mb-4">办理兑现单</h3>
                    <form id="processForm" class="space-y-4">
                      <input type="hidden" name="version" value="\${claim.version}">
                      <div>
                        <label class="block text-sm font-medium text-gray-700 mb-1">操作</label>
                        <select name="action" id="processAction" onchange="onProcessActionChange()" class="w-full px-4 py-2 border border-gray-300 rounded-lg text-sm">
                          <option value="process">办理</option>
                          <option value="return">退回补正</option>
                          <option value="correction">补正</option>
                        </select>
                      </div>
                      <div id="processToStatus">
                        <label class="block text-sm font-medium text-gray-700 mb-1">目标状态</label>
                        <select name="toStatus" class="w-full px-4 py-2 border border-gray-300 rounded-lg text-sm">
                          <option value="">自动流转</option>
                          \${statusOptions}
                        </select>
                      </div>
                      <div id="processCorrectionReason" class="hidden">
                        <label class="block text-sm font-medium text-gray-700 mb-1">补正原因 *</label>
                        <textarea name="correction_reason" id="correctionReasonInput" rows="2" class="w-full px-4 py-2 border border-gray-300 rounded-lg text-sm"></textarea>
                      </div>
                      <div id="processReturnReason" class="hidden">
                        <label class="block text-sm font-medium text-gray-700 mb-1">退回意见 *</label>
                        <textarea name="return_reason" id="returnReasonInput" rows="2" class="w-full px-4 py-2 border border-gray-300 rounded-lg text-sm"></textarea>
                      </div>
                      <div>
                        <label class="block text-sm font-medium text-gray-700 mb-1">意见</label>
                        <textarea name="opinion" rows="2" class="w-full px-4 py-2 border border-gray-300 rounded-lg text-sm"></textarea>
                      </div>
                      <div>
                        <label class="block text-sm font-medium text-gray-700 mb-1">备注</label>
                        <textarea name="remark" rows="2" class="w-full px-4 py-2 border border-gray-300 rounded-lg text-sm"></textarea>
                      </div>
                      <div class="flex justify-end gap-3 pt-2">
                        <button type="button" onclick="closeProcessModal()" class="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg text-sm">取消</button>
                        <button type="submit" class="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm">确认办理</button>
                      </div>
                    </form>
                  </div>
                </div>
                
                <div id="correctionModal" class="fixed inset-0 bg-black/50 hidden items-center justify-center z-50">
                  <div class="bg-white rounded-xl p-6 w-full max-w-lg mx-4">
                    <h3 class="text-lg font-bold mb-4">补正材料</h3>
                    <form id="correctionForm" class="space-y-4">
                      <input type="hidden" name="version" value="\${claim.version}">
                      <input type="hidden" name="action" value="correction">
                      <div>
                        <label class="block text-sm font-medium text-gray-700 mb-1">补正原因 *</label>
                        <textarea name="correction_reason" required rows="2" class="w-full px-4 py-2 border border-gray-300 rounded-lg text-sm"
                          placeholder="请填写补正原因..."></textarea>
                      </div>
                      <div>
                        <label class="block text-sm font-medium text-gray-700 mb-1">意见</label>
                        <textarea name="opinion" rows="2" class="w-full px-4 py-2 border border-gray-300 rounded-lg text-sm"></textarea>
                      </div>
                      <div class="flex justify-end gap-3 pt-2">
                        <button type="button" onclick="closeCorrectionModal()" class="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg text-sm">取消</button>
                        <button type="submit" class="px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-lg text-sm">确认补正</button>
                      </div>
                    </form>
                  </div>
                </div>
                
                <div id="returnModal" class="fixed inset-0 bg-black/50 hidden items-center justify-center z-50">
                  <div class="bg-white rounded-xl p-6 w-full max-w-lg mx-4">
                    <h3 class="text-lg font-bold mb-4">退回补正</h3>
                    <form id="returnForm" class="space-y-4">
                      <input type="hidden" name="version" value="\${claim.version}">
                      <input type="hidden" name="toStatus" value="退回补正">
                      <div>
                        <label class="block text-sm font-medium text-gray-700 mb-1">退回意见 *</label>
                        <textarea name="return_reason" required rows="3" class="w-full px-4 py-2 border border-gray-300 rounded-lg text-sm"
                          placeholder="请详细说明退回原因和需要补正的内容..."></textarea>
                      </div>
                      <div>
                        <label class="block text-sm font-medium text-gray-700 mb-1">意见</label>
                        <textarea name="opinion" rows="2" class="w-full px-4 py-2 border border-gray-300 rounded-lg text-sm"></textarea>
                      </div>
                      <div class="flex justify-end gap-3 pt-2">
                        <button type="button" onclick="closeReturnModal()" class="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg text-sm">取消</button>
                        <button type="submit" class="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-sm">确认退回</button>
                      </div>
                    </form>
                  </div>
                </div>
                
                <div id="uploadModal" class="fixed inset-0 bg-black/50 hidden items-center justify-center z-50">
                  <div class="bg-white rounded-xl p-6 w-full max-w-lg mx-4">
                    <h3 class="text-lg font-bold mb-4">上传材料</h3>
                    <form id="uploadForm" class="space-y-4">
                      <div>
                        <label class="block text-sm font-medium text-gray-700 mb-1">证据类型 *</label>
                        <select name="evidence_type" required class="w-full px-4 py-2 border border-gray-300 rounded-lg text-sm">
                          \${evidenceOptions}
                        </select>
                      </div>
                      <div>
                        <label class="block text-sm font-medium text-gray-700 mb-1">文件名称 *</label>
                        <input type="text" name="filename" required class="w-full px-4 py-2 border border-gray-300 rounded-lg text-sm"
                          placeholder="请输入文件名称">
                      </div>
                      <div class="flex justify-end gap-3 pt-2">
                        <button type="button" onclick="closeUploadModal()" class="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg text-sm">取消</button>
                        <button type="submit" class="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-sm">上传</button>
                      </div>
                    </form>
                  </div>
                </div>
              \`;
            }
            
            window.onProcessActionChange = function() {
              const action = document.getElementById('processAction').value;
              const toStatusDiv = document.getElementById('processToStatus');
              const correctionDiv = document.getElementById('processCorrectionReason');
              const returnDiv = document.getElementById('processReturnReason');
              const correctionInput = document.getElementById('correctionReasonInput');
              const returnInput = document.getElementById('returnReasonInput');
              
              toStatusDiv.classList.toggle('hidden', action === 'correction');
              correctionDiv.classList.toggle('hidden', action !== 'correction');
              returnDiv.classList.toggle('hidden', action !== 'return');
              correctionInput.required = action === 'correction';
              returnInput.required = action === 'return';
            };
            
            window.openProcessModal = function() {
              document.getElementById('processModal').classList.remove('hidden');
              document.getElementById('processModal').classList.add('flex');
            };
            
            window.closeProcessModal = function() {
              document.getElementById('processModal').classList.add('hidden');
              document.getElementById('processModal').classList.remove('flex');
            };
            
            window.openCorrectionModal = function() {
              document.getElementById('correctionModal').classList.remove('hidden');
              document.getElementById('correctionModal').classList.add('flex');
            };
            
            window.closeCorrectionModal = function() {
              document.getElementById('correctionModal').classList.add('hidden');
              document.getElementById('correctionModal').classList.remove('flex');
            };
            
            window.openReturnModal = function() {
              document.getElementById('returnModal').classList.remove('hidden');
              document.getElementById('returnModal').classList.add('flex');
            };
            
            window.closeReturnModal = function() {
              document.getElementById('returnModal').classList.add('hidden');
              document.getElementById('returnModal').classList.remove('flex');
            };
            
            window.openUploadModal = function() {
              document.getElementById('uploadModal').classList.remove('hidden');
              document.getElementById('uploadModal').classList.add('flex');
            };
            
            window.closeUploadModal = function() {
              document.getElementById('uploadModal').classList.add('hidden');
              document.getElementById('uploadModal').classList.remove('flex');
            };
            
            function bindFormEvents() {
              ['processForm', 'correctionForm', 'returnForm'].forEach(formId => {
                const form = document.getElementById(formId);
                if (form) {
                  form.addEventListener('submit', async (e) => {
                    e.preventDefault();
                    const formData = new FormData(e.target);
                    const data = Object.fromEntries(formData.entries());
                    
                    try {
                      const res = await fetch(API_BASE + '/policy-claims/' + claimId + '/process', {
                        method: 'POST',
                        headers: getAuthHeaders(),
                        body: JSON.stringify(data)
                      });
                      
                      const result = await res.json();
                      if (!res.ok) throw new Error(result.error || '操作失败');
                      
                      alert(result.message || '操作成功!');
                      closeProcessModal();
                      closeCorrectionModal();
                      closeReturnModal();
                      loadClaimDetail();
                    } catch (err) {
                      alert(err.message);
                    }
                  });
                }
              });
              
              const uploadForm = document.getElementById('uploadForm');
              if (uploadForm) {
                uploadForm.addEventListener('submit', async (e) => {
                  e.preventDefault();
                  const formData = new FormData(e.target);
                  const data = Object.fromEntries(formData.entries());
                  
                  try {
                    const res = await fetch(API_BASE + '/policy-claims/' + claimId + '/attachment', {
                      method: 'POST',
                      headers: getAuthHeaders(),
                      body: JSON.stringify(data)
                    });
                    
                    const result = await res.json();
                    if (!res.ok) throw new Error(result.error || '上传失败');
                    
                    alert('上传成功!');
                    closeUploadModal();
                    e.target.reset();
                    loadClaimDetail();
                  } catch (err) {
                    alert(err.message);
                  }
                });
              }
            }
            
            loadClaimDetail();
          `,
        }}
      />
    </div>
  );
};

export default ClaimDetail;
