import { Handlers, PageProps } from "$fresh/server.ts";
import { type Component } from "preact";

export const handler: Handlers = {
  GET(_req, ctx) {
    return ctx.render({});
  },
};

const BatchImport: Component<PageProps> = () => {
  return (
    <div class="p-6">
      <div class="mb-6">
        <h1 class="text-2xl font-bold text-gray-800">批量导入</h1>
        <p class="text-gray-500 text-sm mt-1">从Excel文件批量导入政策兑现单</p>
      </div>

      <div class="grid grid-cols-2 gap-6">
        <div class="bg-white rounded-xl shadow-sm p-6">
          <h2 class="text-lg font-semibold mb-4">导入文件</h2>
          <div
            id="dropZone"
            class="border-2 border-dashed border-gray-300 rounded-xl p-12 text-center hover:border-blue-500 transition-colors cursor-pointer"
          >
            <div class="text-5xl mb-4">📥</div>
            <p class="text-gray-600 mb-2">拖拽 Excel 文件到此处</p>
            <p class="text-gray-400 text-sm mb-4">或点击选择文件</p>
            <input type="file" id="fileInput" accept=".xlsx,.xls" class="hidden" />
            <button
              type="button"
              onclick="document.getElementById('fileInput').click()"
              class="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium"
            >
              选择文件
            </button>
          </div>

          <div id="selectedFile" class="mt-4 hidden">
            <div class="flex items-center justify-between p-4 bg-blue-50 rounded-lg">
              <div class="flex items-center gap-3">
                <span class="text-2xl">📄</span>
                <div>
                  <p class="font-medium text-gray-800" id="fileName"></p>
                  <p class="text-sm text-gray-500" id="fileSize"></p>
                </div>
              </div>
              <button type="button" onclick="clearFile()" class="text-gray-400 hover:text-gray-600">✕</button>
            </div>
          </div>

          <div class="mt-6 space-y-4">
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">数据来源</label>
              <input
                type="text"
                id="source"
                value="离线台账导入"
                class="w-full px-4 py-2 border border-gray-300 rounded-lg text-sm"
              />
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">离线台账编号</label>
              <input
                type="text"
                id="offlineLedgerNo"
                placeholder="例如: OFFLINE-LEDGER-2024-001"
                class="w-full px-4 py-2 border border-gray-300 rounded-lg text-sm"
              />
            </div>
            <button
              type="button"
              onclick="doImport()"
              id="importBtn"
              disabled
              class="w-full py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed text-white rounded-lg font-medium transition-colors"
            >
              🚀 开始导入
            </button>
          </div>
        </div>

        <div class="space-y-6">
          <div class="bg-white rounded-xl shadow-sm p-6">
            <h2 class="text-lg font-semibold mb-4">导入说明</h2>
            <div class="space-y-3 text-sm text-gray-600">
              <div class="flex items-start gap-2">
                <span class="text-blue-500">1.</span>
                <p>支持 .xlsx 和 .xls 格式的 Excel 文件</p>
              </div>
              <div class="flex items-start gap-2">
                <span class="text-blue-500">2.</span>
                <p>必填列: company_name(企业名称), policy_type(政策类型), claim_amount(兑现金额)</p>
              </div>
              <div class="flex items-start gap-2">
                <span class="text-blue-500">3.</span>
                <p>可选列: claim_no(兑现单号), offline_ledger_no(离线台账号), source(来源), due_date(到期日期)</p>
              </div>
              <div class="flex items-start gap-2">
                <span class="text-blue-500">4.</span>
                <p>系统会自动拦截重复回填、线上线下冲突、覆盖请求</p>
              </div>
              <div class="flex items-start gap-2">
                <span class="text-blue-500">5.</span>
                <p>导入后可追溯离线台账、导入批次号、来源和数据差异</p>
              </div>
            </div>
          </div>

          <div class="bg-white rounded-xl shadow-sm p-6">
            <h2 class="text-lg font-semibold mb-4">历史批次</h2>
            <div id="batchList" class="space-y-3">
              <div class="text-center py-8 text-gray-400">加载中...</div>
            </div>
          </div>
        </div>
      </div>

      {/* 导入结果弹窗 */}
      <div id="importResultModal" class="fixed inset-0 bg-black/50 hidden items-center justify-center z-50">
        <div class="bg-white rounded-xl p-6 w-full max-w-2xl mx-4 max-h-[80vh] overflow-y-auto">
          <h3 class="text-lg font-bold mb-4">导入结果</h3>
          <div id="importResultContent"></div>
          <div class="flex justify-end gap-3 pt-4 mt-4 border-t">
            <button
              type="button"
              onclick="closeImportResultModal()"
              class="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg text-sm"
            >
              关闭
            </button>
            <button
              type="button"
              onclick="goToResults()"
              class="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm"
            >
              查看批次详情
            </button>
          </div>
        </div>
      </div>

      <script
        dangerouslySetInnerHTML={{
          __html: `
            let selectedFile = null;
            let lastBatchNo = null;
            
            document.getElementById('fileInput').addEventListener('change', (e) => {
              if (e.target.files[0]) selectFile(e.target.files[0]);
            });
            
            const dropZone = document.getElementById('dropZone');
            dropZone.addEventListener('dragover', (e) => {
              e.preventDefault();
              dropZone.classList.add('border-blue-500', 'bg-blue-50');
            });
            dropZone.addEventListener('dragleave', () => {
              dropZone.classList.remove('border-blue-500', 'bg-blue-50');
            });
            dropZone.addEventListener('drop', (e) => {
              e.preventDefault();
              dropZone.classList.remove('border-blue-500', 'bg-blue-50');
              if (e.dataTransfer.files[0]) selectFile(e.dataTransfer.files[0]);
            });
            
            function selectFile(file) {
              selectedFile = file;
              document.getElementById('selectedFile').classList.remove('hidden');
              document.getElementById('fileName').textContent = file.name;
              document.getElementById('fileSize').textContent = (file.size / 1024).toFixed(2) + ' KB';
              document.getElementById('importBtn').disabled = false;
            }
            
            window.clearFile = function() {
              selectedFile = null;
              document.getElementById('selectedFile').classList.add('hidden');
              document.getElementById('fileInput').value = '';
              document.getElementById('importBtn').disabled = true;
            };
            
            window.doImport = async function() {
              if (!selectedFile) return;
              
              const btn = document.getElementById('importBtn');
              btn.disabled = true;
              btn.innerHTML = '<span class="animate-spin inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full mr-2"></span>导入中...';
              
              try {
                const formData = new FormData();
                formData.append('file', selectedFile);
                formData.append('source', document.getElementById('source').value);
                formData.append('offline_ledger_no', document.getElementById('offlineLedgerNo').value);
                
                const res = await fetch(API_BASE + '/batch/import', {
                  method: 'POST',
                  headers: { 'Authorization': getAuthHeaders().Authorization },
                  body: formData
                });
                
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || '导入失败');
                
                lastBatchNo = data.batch_no;
                showImportResult(data);
                loadBatches();
              } catch (err) {
                alert(err.message);
              } finally {
                btn.disabled = false;
                btn.textContent = '🚀 开始导入';
              }
            };
            
            function showImportResult(result) {
              const content = document.getElementById('importResultContent');
              var sourceVal = document.getElementById('source').value || '-';
              var ledgerVal = document.getElementById('offlineLedgerNo').value || '-';
              content.innerHTML = 
                '<div class="mb-4 p-4 bg-gray-50 rounded-lg">' +
                  '<div class="grid grid-cols-3 gap-4 text-center">' +
                    '<div><p class="text-2xl font-bold text-gray-800">' + result.total + '</p><p class="text-sm text-gray-500">总计</p></div>' +
                    '<div><p class="text-2xl font-bold text-green-600">' + result.success_count + '</p><p class="text-sm text-gray-500">成功</p></div>' +
                    '<div><p class="text-2xl font-bold text-red-600">' + result.fail_count + '</p><p class="text-sm text-gray-500">失败</p></div>' +
                  '</div>' +
                  '<div class="grid grid-cols-3 gap-4 text-center mt-3 pt-3 border-t">' +
                    '<div><p class="text-sm font-medium text-gray-700">' + result.batch_no + '</p><p class="text-xs text-gray-500">批次号</p></div>' +
                    '<div><p class="text-sm font-medium text-gray-700">' + sourceVal + '</p><p class="text-xs text-gray-500">来源</p></div>' +
                    '<div><p class="text-sm font-medium text-gray-700">' + ledgerVal + '</p><p class="text-xs text-gray-500">离线台账号</p></div>' +
                  '</div>' +
                '</div>' +
                '<div class="space-y-2 max-h-60 overflow-y-auto">' +
                  result.results.map(r => 
                    '<div class="flex items-center justify-between p-3 rounded-lg ' + (r.success ? 'bg-green-50' : 'bg-red-50') + '">' +
                      '<div class="flex items-center gap-3">' +
                        '<span class="text-lg">' + (r.success ? '✅' : '❌') + '</span>' +
                        '<div>' +
                          '<p class="font-medium text-sm">行 ' + r.row + (r.claim_no ? ' - ' + r.claim_no : '') + '</p>' +
                          '<p class="text-xs text-gray-500">' + (r.success ? r.message : r.reason) + '</p>' +
                        '</div>' +
                      '</div>' +
                    '</div>'
                  ).join('') +
                '</div>';
              
              document.getElementById('importResultModal').classList.remove('hidden');
              document.getElementById('importResultModal').classList.add('flex');
            }
            
            window.closeImportResultModal = function() {
              document.getElementById('importResultModal').classList.add('hidden');
              document.getElementById('importResultModal').classList.remove('flex');
            };
            
            window.goToResults = function() {
              if (lastBatchNo) window.location.href = '/batch-results?batch=' + lastBatchNo;
            };
            
            async function loadBatches() {
              try {
                const user = getCurrentUser();
                if (user.role !== '招商专员') {
                  document.getElementById('batchList').innerHTML = '<div class="text-center py-8 text-gray-400">仅招商专员可查看</div>';
                  return;
                }
                
                const res = await fetch(API_BASE + '/batch/batches', { headers: getAuthHeaders() });
                const data = await res.json();
                const batchesList = data.list || [];
                
                const container = document.getElementById('batchList');
                if (batchesList.length === 0) {
                  container.innerHTML = '<div class="text-center py-8 text-gray-400">暂无历史批次</div>';
                  return;
                }
                
                container.innerHTML = batchesList.slice(0, 10).map(batch => 
                  '<div class="p-3 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors cursor-pointer" onclick="window.location.href = \'/batch-results?batch=\' + encodeURIComponent(\'' + batch.batch_no + '\')">' +
                    '<div class="flex items-center justify-between">' +
                      '<div>' +
                        '<p class="font-mono text-sm font-medium text-gray-800">' + batch.batch_no + '</p>' +
                        '<p class="text-xs text-gray-500">' + batch.filename + ' · ' + (batch.imported_by_name || '-') + '</p>' +
                      '</div>' +
                      '<div class="text-right">' +
                        '<p class="text-sm"><span class="text-green-600">' + batch.success_count + '成功</span> / <span class="text-red-600">' + batch.fail_count + '失败</span></p>' +
                        '<p class="text-xs text-gray-400">' + formatDate(batch.created_at) + '</p>' +
                      '</div>' +
                    '</div>' +
                  '</div>'
                ).join('');
              } catch (err) {
                document.getElementById('batchList').innerHTML = '<div class="text-center py-8 text-red-500">加载失败</div>';
              }
            }
            
            loadBatches();
          `,
        }}
      />
    </div>
  );
};

export default BatchImport;
