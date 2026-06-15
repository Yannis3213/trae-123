import { Handlers, PageProps } from "$fresh/server.ts";
import { type Component } from "preact";

export const handler: Handlers = {
  GET(_req, ctx) {
    return ctx.render({});
  },
};

const Index: Component<PageProps> = () => {
  return (
    <div class="p-6">
      <div class="mb-6">
        <div class="flex items-center justify-between mb-4">
          <div>
            <h1 class="text-2xl font-bold text-gray-800">政策兑现单列表</h1>
            <p class="text-gray-500 text-sm mt-1">管理和处理政策兑现单</p>
          </div>
          <div class="flex gap-3">
            <button
              type="button"
              onclick="openCreateModal()"
              class="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors text-sm font-medium"
            >
              ➕ 新建兑现单
            </button>
            <button
              type="button"
              onclick="openBatchProcessModal()"
              id="batchProcessBtn"
              disabled
              class="px-4 py-2 bg-purple-600 hover:bg-purple-700 disabled:bg-gray-300 disabled:cursor-not-allowed text-white rounded-lg transition-colors text-sm font-medium"
            >
              🔄 批量处理
            </button>
          </div>
        </div>

        <div id="statsCards" class="grid grid-cols-4 gap-4 mb-6">
          <div class="text-center py-8 text-gray-400">加载中...</div>
        </div>

        <div class="bg-white rounded-xl shadow-sm p-4 mb-6">
          <div class="flex flex-wrap items-center gap-4">
            <div class="flex-1 min-w-[200px]">
              <input
                type="text"
                id="keyword"
                placeholder="搜索企业名称/兑现单号..."
                class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
              />
            </div>
            <select
              id="statusFilter"
              class="px-4 py-2 border border-gray-300 rounded-lg text-sm"
            >
              <option value="">全部状态</option>
              <option value="待分派">待分派</option>
              <option value="已转办">已转办</option>
              <option value="已回访">已回访</option>
              <option value="退回补正">退回补正</option>
            </select>
            <select
              id="moduleFilter"
              class="px-4 py-2 border border-gray-300 rounded-lg text-sm"
            >
              <option value="">全部模块</option>
              <option value="政策兑现">政策兑现</option>
              <option value="材料核验">材料核验</option>
              <option value="政策兑现单登记">政策兑现单登记</option>
            </select>
            <button
              type="button"
              onclick="loadClaims()"
              class="px-4 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg text-sm transition-colors"
            >
              🔍 搜索
            </button>
            <button
              type="button"
              onclick="resetFilters()"
              class="px-4 py-2 text-gray-500 hover:text-gray-700 text-sm"
            >
              重置
            </button>
          </div>
        </div>
      </div>

      <div class="bg-white rounded-xl shadow-sm overflow-hidden">
        <div class="overflow-x-auto">
          <table class="w-full">
            <thead class="bg-gray-50">
              <tr>
                <th class="px-4 py-3 text-left">
                  <input
                    type="checkbox"
                    id="selectAll"
                    onchange="toggleSelectAll(this)"
                    class="rounded"
                  />
                </th>
                <th class="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">兑现单号</th>
                <th class="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">企业名称</th>
                <th class="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">政策类型</th>
                <th class="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">兑现金额</th>
                <th class="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">当前模块</th>
                <th class="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">状态</th>
                <th class="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">处理人</th>
                <th class="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">异常</th>
                <th class="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">创建时间</th>
                <th class="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">操作</th>
              </tr>
            </thead>
            <tbody id="claimsTableBody" class="divide-y divide-gray-100">
              <tr>
                <td colspan="11" class="px-4 py-12 text-center text-gray-400">加载中...</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div id="pagination" class="px-4 py-3 border-t flex items-center justify-between bg-gray-50">
        </div>
      </div>

      {/* 新建兑现单弹窗 */}
      <div id="createModal" class="fixed inset-0 bg-black/50 hidden items-center justify-center z-50">
        <div class="bg-white rounded-xl p-6 w-full max-w-lg mx-4">
          <h3 class="text-lg font-bold mb-4">新建政策兑现单</h3>
          <form id="createForm" class="space-y-4">
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">企业名称 *</label>
              <input
                type="text"
                name="company_name"
                required
                class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
              />
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">政策类型 *</label>
              <select name="policy_type" required class="w-full px-4 py-2 border border-gray-300 rounded-lg text-sm">
                <option value="高新技术企业补贴">高新技术企业补贴</option>
                <option value="研发费用加计扣除">研发费用加计扣除</option>
                <option value="稳岗返还补贴">稳岗返还补贴</option>
                <option value="产业扶持资金">产业扶持资金</option>
              </select>
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">兑现金额 (元) *</label>
              <input
                type="number"
                name="claim_amount"
                required
                step="0.01"
                min="0"
                class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
              />
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">离线台账号</label>
              <input
                type="text"
                name="offline_ledger_no"
                class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
              />
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">备注</label>
              <textarea
                name="remark"
                rows={2}
                class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
              />
            </div>
            <div class="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onclick="closeCreateModal()"
                class="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg text-sm"
              >
                取消
              </button>
              <button
                type="submit"
                class="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm"
              >
                创建
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* 批量处理弹窗 */}
      <div id="batchProcessModal" class="fixed inset-0 bg-black/50 hidden items-center justify-center z-50">
        <div class="bg-white rounded-xl p-6 w-full max-w-lg mx-4">
          <h3 class="text-lg font-bold mb-4">批量处理</h3>
          <p id="selectedCount" class="text-sm text-gray-500 mb-4"></p>
          <form id="batchProcessForm" class="space-y-4">
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">操作类型 *</label>
              <select
                name="action"
                required
                id="batchAction"
                onchange="onBatchActionChange()"
                class="w-full px-4 py-2 border border-gray-300 rounded-lg text-sm"
              >
                <option value="process">办理</option>
                <option value="return">退回补正</option>
              </select>
            </div>
            <div id="batchToStatusField">
              <label class="block text-sm font-medium text-gray-700 mb-1">目标状态</label>
              <select name="toStatus" class="w-full px-4 py-2 border border-gray-300 rounded-lg text-sm">
                <option value="">自动流转</option>
                <option value="已转办">已转办</option>
                <option value="已回访">已回访</option>
                <option value="退回补正">退回补正</option>
              </select>
            </div>
            <div id="batchReturnReasonField" class="hidden">
              <label class="block text-sm font-medium text-gray-700 mb-1">退回意见 *</label>
              <textarea
                name="return_reason"
                rows={2}
                id="batchReturnReason"
                class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
              />
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">意见</label>
              <textarea
                name="opinion"
                rows={2}
                class="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
              />
            </div>
            <div class="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onclick="closeBatchProcessModal()"
                class="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg text-sm"
              >
                取消
              </button>
              <button
                type="submit"
                class="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-sm"
              >
                确认批量处理
              </button>
            </div>
          </form>
        </div>
      </div>

      <script
        dangerouslySetInnerHTML={{
          __html: `
            let currentPage = 1;
            let pageSize = 10;
            let selectedClaims = new Map();
            
            async function loadStats() {
              try {
                const res = await fetch(API_BASE + '/policy-claims/statistics', {
                  headers: getAuthHeaders()
                });
                const data = await res.json();
                renderStats(data.stats);
              } catch (err) {
                console.error('加载统计失败:', err);
              }
            }
            
            function renderStats(stats) {
              const cards = [
                { label: '全部', value: stats?.total || 0, color: 'bg-gray-500' },
                { label: '待分派', value: stats?.待分派 || 0, color: 'bg-yellow-500' },
                { label: '已转办', value: stats?.已转办 || 0, color: 'bg-blue-500' },
                { label: '已回访', value: stats?.已回访 || 0, color: 'bg-green-500' },
                { label: '退回补正', value: stats?.退回补正 || 0, color: 'bg-red-500' },
                { label: '异常单据', value: stats?.异常 || 0, color: 'bg-orange-500' },
              ];
              
              const container = document.getElementById('statsCards');
              container.innerHTML = cards.map(card => \`
                <div class="bg-white rounded-xl p-4 shadow-sm">
                  <div class="flex items-center justify-between">
                    <div>
                      <p class="text-sm text-gray-500">\${card.label}</p>
                      <p class="text-2xl font-bold text-gray-800 mt-1">\${card.value}</p>
                    </div>
                    <div class="w-10 h-10 \${card.color} rounded-full flex items-center justify-center">
                      <span class="text-white text-lg">📊</span>
                    </div>
                  </div>
                </div>
              \`).join('');
            }
            
            async function loadClaims() {
              const keyword = document.getElementById('keyword').value;
              const status = document.getElementById('statusFilter').value;
              const module = document.getElementById('moduleFilter').value;
              
              const params = new URLSearchParams({
                page: currentPage,
                pageSize,
                keyword,
                status,
                module
              });
              
              try {
                const res = await fetch(API_BASE + '/policy-claims?' + params.toString(), {
                  headers: getAuthHeaders()
                });
                const data = await res.json();
                renderClaims(data.list);
                renderPagination(data.total, data.page, data.pageSize);
              } catch (err) {
                console.error('加载列表失败:', err);
              }
            }
            
            function renderClaims(claims) {
              const tbody = document.getElementById('claimsTableBody');
              if (!claims || claims.length === 0) {
                tbody.innerHTML = \`
                  <tr>
                    <td colspan="11" class="px-4 py-12 text-center text-gray-400">暂无数据</td>
                  </tr>
                \`;
                return;
              }
              
              tbody.innerHTML = claims.map(claim => {
                const isSelected = selectedClaims.has(claim.id);
                return \`
                  <tr class="hover:bg-gray-50 transition-colors">
                    <td class="px-4 py-3">
                      <input type="checkbox" \${isSelected ? 'checked' : ''} 
                        data-version="\${claim.version}"
                        onchange="toggleSelect(\${claim.id}, this.checked, parseInt(this.dataset.version))" class="rounded">
                    </td>
                    <td class="px-4 py-3 font-mono text-sm text-blue-600">\${claim.claim_no}</td>
                    <td class="px-4 py-3 text-sm text-gray-800">\${claim.company_name}</td>
                    <td class="px-4 py-3 text-sm text-gray-600">\${claim.policy_type}</td>
                    <td class="px-4 py-3 text-sm font-medium text-gray-800">\${formatCurrency(claim.claim_amount)}</td>
                    <td class="px-4 py-3">
                      <span class="px-2 py-1 rounded-full text-xs font-medium \${moduleColors[claim.current_module]}">\${claim.current_module}</span>
                    </td>
                    <td class="px-4 py-3">
                      <span class="px-2 py-1 rounded-full text-xs font-medium \${statusColors[claim.status]}">\${claim.status}</span>
                    </td>
                    <td class="px-4 py-3 text-sm text-gray-600">\${claim.handler_name || '-'}</td>
                    <td class="px-4 py-3">
                      \${claim.exception_reason ? '<span class="text-red-500 text-sm">⚠️ ' + (claim.exception_type || '异常') + '</span>' : '<span class="text-green-500 text-sm">✓ 正常</span>'}
                    </td>
                    <td class="px-4 py-3 text-sm text-gray-500">\${formatDate(claim.created_at)}</td>
                    <td class="px-4 py-3">
                      <a href="/claim/\${claim.id}" class="text-blue-600 hover:text-blue-800 text-sm font-medium">查看详情 →</a>
                    </td>
                  </tr>
                \`;
              }).join('');
            }
            
            function renderPagination(total, page, pageSize) {
              const totalPages = Math.ceil(total / pageSize);
              document.getElementById('pagination').innerHTML = \`
                <div class="text-sm text-gray-500">
                  共 \${total} 条，第 \${page} / \${totalPages || 1} 页
                </div>
                <div class="flex gap-1">
                  <button onclick="changePage(\${page - 1})" \${page <= 1 ? 'disabled' : ''}
                    class="px-3 py-1 rounded border text-sm \${page <= 1 ? 'text-gray-300 cursor-not-allowed' : 'hover:bg-gray-100'}">上一页</button>
                  <button onclick="changePage(1)" class="px-3 py-1 rounded border text-sm hover:bg-gray-100">1</button>
                  <button onclick="changePage(\${page + 1})" \${page >= totalPages ? 'disabled' : ''}
                    class="px-3 py-1 rounded border text-sm \${page >= totalPages ? 'text-gray-300 cursor-not-allowed' : 'hover:bg-gray-100'}">下一页</button>
                </div>
              \`;
            }
            
            function changePage(page) {
              if (page < 1) return;
              currentPage = page;
              loadClaims();
            }
            
            function toggleSelect(id, checked, version) {
              if (checked) selectedClaims.set(id, version);
              else selectedClaims.delete(id);
              updateBatchButton();
            }
            
            function toggleSelectAll(checkbox) {
              const rows = document.querySelectorAll('#claimsTableBody input[type="checkbox"]');
              rows.forEach(cb => {
                cb.checked = checkbox.checked;
                const id = parseInt(cb.closest('tr').querySelector('a').href.split('/').pop());
                const version = parseInt(cb.dataset.version);
                if (checkbox.checked) selectedClaims.set(id, version);
                else selectedClaims.delete(id);
              });
              updateBatchButton();
            }
            
            function updateBatchButton() {
              const btn = document.getElementById('batchProcessBtn');
              if (selectedClaims.size > 0) {
                btn.disabled = false;
                btn.textContent = '🔄 批量处理 (' + selectedClaims.size + ')';
              } else {
                btn.disabled = true;
                btn.textContent = '🔄 批量处理';
              }
            }
            
            window.openCreateModal = function() {
              document.getElementById('createModal').classList.remove('hidden');
              document.getElementById('createModal').classList.add('flex');
            };
            
            window.closeCreateModal = function() {
              document.getElementById('createModal').classList.add('hidden');
              document.getElementById('createModal').classList.remove('flex');
            };
            
            window.openBatchProcessModal = function() {
              document.getElementById('selectedCount').textContent = '已选择 ' + selectedClaims.size + ' 条政策兑现单';
              document.getElementById('batchProcessModal').classList.remove('hidden');
              document.getElementById('batchProcessModal').classList.add('flex');
            };
            
            window.closeBatchProcessModal = function() {
              document.getElementById('batchProcessModal').classList.add('hidden');
              document.getElementById('batchProcessModal').classList.remove('flex');
            };
            
            window.onBatchActionChange = function() {
              const action = document.getElementById('batchAction').value;
              const returnField = document.getElementById('batchReturnReasonField');
              const toStatusField = document.getElementById('batchToStatusField');
              const returnReason = document.getElementById('batchReturnReason');
              
              if (action === 'return') {
                returnField.classList.remove('hidden');
                toStatusField.classList.add('hidden');
                returnReason.required = true;
              } else {
                returnField.classList.add('hidden');
                toStatusField.classList.remove('hidden');
                returnReason.required = false;
              }
            };
            
            window.resetFilters = function() {
              document.getElementById('keyword').value = '';
              document.getElementById('statusFilter').value = '';
              document.getElementById('moduleFilter').value = '';
              currentPage = 1;
              loadClaims();
            };
            
            document.getElementById('createForm').addEventListener('submit', async (e) => {
              e.preventDefault();
              const formData = new FormData(e.target);
              const data = Object.fromEntries(formData.entries());
              
              try {
                const res = await fetch(API_BASE + '/policy-claims', {
                  method: 'POST',
                  headers: getAuthHeaders(),
                  body: JSON.stringify(data)
                });
                
                if (!res.ok) {
                  const err = await res.json();
                  throw new Error(err.error || '创建失败');
                }
                
                alert('创建成功!');
                closeCreateModal();
                e.target.reset();
                loadClaims();
                loadStats();
              } catch (err) {
                alert(err.message);
              }
            });
            
            document.getElementById('batchProcessForm').addEventListener('submit', async (e) => {
              e.preventDefault();
              const formData = new FormData(e.target);
              const data = Object.fromEntries(formData.entries());
              data.claim_ids = Array.from(selectedClaims.keys());
              data.claim_versions = Object.fromEntries(selectedClaims);
              
              try {
                const res = await fetch(API_BASE + '/batch/process', {
                  method: 'POST',
                  headers: getAuthHeaders(),
                  body: JSON.stringify(data)
                });
                
                const result = await res.json();
                if (!res.ok) throw new Error(result.error || '批量处理失败');
                
                alert('批量处理完成!\\n成功: ' + result.success_count + '\\n失败: ' + result.fail_count);
                
                if (result.batch_operation_id) {
                  window.location.href = '/batch-results?id=' + result.batch_operation_id;
                } else {
                  closeBatchProcessModal();
                  selectedClaims.clear();
                  loadClaims();
                  loadStats();
                }
              } catch (err) {
                alert(err.message);
              }
            });
            
            // 初始化
            loadStats();
            loadClaims();
          `,
        }}
      />
    </div>
  );
};

export default Index;
