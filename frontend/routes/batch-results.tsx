import { Handlers, PageProps } from "$fresh/server.ts";
import { type Component } from "preact";

export const handler: Handlers = {
  GET(_req, ctx) {
    return ctx.render({});
  },
};

const BatchResults: Component<PageProps> = () => {
  return (
    <div class="p-6">
      <div class="mb-6">
        <h1 class="text-2xl font-bold text-gray-800">批量结果</h1>
        <p class="text-gray-500 text-sm mt-1">查看批量处理和导入的结果</p>
      </div>

      <div id="resultContent">
        <div class="text-center py-12 text-gray-400">加载中...</div>
      </div>

      <script
        dangerouslySetInnerHTML={{
          __html: `
            const urlParams = new URLSearchParams(window.location.search);
            const batchId = urlParams.get('id');
            const batchNo = urlParams.get('batch');
            let currentResults = [];
            
            function getStatusClass(status) {
              return statusColors[status] || 'bg-gray-100 text-gray-800';
            }
            
            async function loadResults() {
              const container = document.getElementById('resultContent');
              
              try {
                if (batchId) {
                  const res = await fetch(API_BASE + '/batch/results/' + batchId, { headers: getAuthHeaders() });
                  const data = await res.json();
                  if (!res.ok) throw new Error(data.error || '加载失败');
                  renderOperationResult(data);
                } else if (batchNo) {
                  const batchesRes = await fetch(API_BASE + '/batch/batches', { headers: getAuthHeaders() });
                  const batchesData = await batchesRes.json();
                  const batch = (batchesData.list || []).find(b => b.batch_no === batchNo);
                  
                  if (batch) {
                    const claimsData = await fetch(API_BASE + '/batch/batches/' + batch.id + '/claims', { headers: getAuthHeaders() }).then(r => r.json());
                    renderImportBatch(claimsData.batch || batch, claimsData.claims);
                  } else {
                    container.innerHTML = '<div class="text-center py-12 text-red-500">批次不存在</div>';
                  }
                } else {
                  const batchesRes = await fetch(API_BASE + '/batch/batches', { headers: getAuthHeaders() });
                  const batchesData = await batchesRes.json();
                  renderBatchList(batchesData.list || []);
                }
              } catch (err) {
                container.innerHTML = '<div class="text-center py-12 text-red-500">加载失败: ' + err.message + '</div>';
              }
            }
            
            function renderBatchList(batchesList) {
              const container = document.getElementById('resultContent');
              container.innerHTML = 
                '<div class="grid grid-cols-2 gap-6">' +
                  '<div class="bg-white rounded-xl shadow-sm p-6">' +
                    '<h2 class="text-lg font-semibold mb-4">导入批次</h2>' +
                    '<div class="space-y-3">' +
                      batchesList.map(batch => 
                        '<div class="p-4 border rounded-lg hover:shadow-md transition-shadow cursor-pointer" onclick="window.location.search = \'?batch=\' + encodeURIComponent(\'' + batch.batch_no + '\')">' +
                          '<div class="flex items-center justify-between mb-2">' +
                            '<span class="font-mono text-sm font-medium text-blue-600">' + batch.batch_no + '</span>' +
                            '<span class="text-xs text-gray-500">' + formatDate(batch.created_at) + '</span>' +
                          '</div>' +
                          '<p class="text-sm text-gray-600">' + batch.filename + '</p>' +
                          '<div class="flex gap-4 mt-2 text-sm">' +
                            '<span class="text-gray-500">总计: ' + batch.total_count + '</span>' +
                            '<span class="text-green-600">成功: ' + batch.success_count + '</span>' +
                            '<span class="text-red-600">失败: ' + batch.fail_count + '</span>' +
                          '</div>' +
                        '</div>'
                      ).join('') +
                    '</div>' +
                  '</div>' +
                  '<div class="bg-white rounded-xl shadow-sm p-6">' +
                    '<h2 class="text-lg font-semibold mb-4">操作说明</h2>' +
                    '<div class="space-y-3 text-sm text-gray-600">' +
                      '<div class="p-3 bg-blue-50 rounded-lg"><p class="font-medium text-blue-700">批量处理结果</p><p class="text-xs mt-1">从列表页进行批量处理后，会自动跳转到此处显示逐条结果</p></div>' +
                      '<div class="p-3 bg-green-50 rounded-lg"><p class="font-medium text-green-700">失败重试</p><p class="text-xs mt-1">对于处理失败的单据，可以点击重试按钮重新处理</p></div>' +
                      '<div class="p-3 bg-purple-50 rounded-lg"><p class="font-medium text-purple-700">批量审计</p><p class="text-xs mt-1">所有批量操作都会记录完整的审计轨迹，可在审计轨迹页面查看</p></div>' +
                    '</div>' +
                  '</div>' +
                '</div>';
            }
            
            function renderOperationResult(data) {
              currentResults = data.results;
              const container = document.getElementById('resultContent');
              const hasFailures = data.results.some(r => !r.success);
              
              container.innerHTML = 
                '<div class="mb-6"><button onclick="window.location.search = \'\'" class="text-blue-600 hover:underline text-sm">← 返回列表</button></div>' +
                '<div class="bg-white rounded-xl shadow-sm p-6 mb-6">' +
                  '<div class="flex items-center justify-between mb-4">' +
                    '<div><h2 class="text-lg font-semibold">批量操作结果</h2><p class="text-sm text-gray-500">操作批次: ' + data.batch_operation_id + '</p></div>' +
                    (hasFailures ? '<button onclick="retryFailed()" class="px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-lg text-sm">🔄 重试失败项</button>' : '') +
                  '</div>' +
                  '<div class="grid grid-cols-4 gap-4 mb-6">' +
                    '<div class="p-4 bg-gray-50 rounded-lg text-center"><p class="text-3xl font-bold text-gray-800">' + (data.summary?.total || data.results.length) + '</p><p class="text-sm text-gray-500">总计</p></div>' +
                    '<div class="p-4 bg-green-50 rounded-lg text-center"><p class="text-3xl font-bold text-green-600">' + (data.summary?.success_count || data.results.filter(r=>r.success).length) + '</p><p class="text-sm text-gray-500">成功</p></div>' +
                    '<div class="p-4 bg-red-50 rounded-lg text-center"><p class="text-3xl font-bold text-red-600">' + (data.summary?.fail_count || data.results.filter(r=>!r.success).length) + '</p><p class="text-sm text-gray-500">失败</p></div>' +
                    '<div class="p-4 bg-blue-50 rounded-lg text-center"><p class="text-3xl font-bold text-blue-600">' + (data.summary?.operation_type || '-') + '</p><p class="text-sm text-gray-500">操作类型</p></div>' +
                  '</div>' +
                '</div>' +
                '<div class="bg-white rounded-xl shadow-sm overflow-hidden">' +
                  '<table class="w-full"><thead class="bg-gray-50"><tr>' +
                    '<th class="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">状态</th>' +
                    '<th class="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">兑现单号</th>' +
                    '<th class="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">企业名称</th>' +
                    '<th class="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">当前状态</th>' +
                    '<th class="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">结果说明</th>' +
                    '<th class="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">重试次数</th>' +
                    '<th class="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">操作</th>' +
                  '</tr></thead><tbody class="divide-y divide-gray-100">' +
                    data.results.map(r => 
                      '<tr class="hover:bg-gray-50">' +
                        '<td class="px-4 py-3"><span class="inline-flex items-center justify-center w-6 h-6 rounded-full ' + (r.success ? 'bg-green-100' : 'bg-red-100') + '">' + (r.success ? '✅' : '❌') + '</span></td>' +
                        '<td class="px-4 py-3 font-mono text-sm text-blue-600">' + r.claim_no + '</td>' +
                        '<td class="px-4 py-3 text-sm text-gray-800">' + (r.company_name || '-') + '</td>' +
                        '<td class="px-4 py-3"><span class="px-2 py-1 rounded-full text-xs font-medium ' + getStatusClass(r.status) + '">' + (r.status || '-') + '</span></td>' +
                        '<td class="px-4 py-3 text-sm ' + (r.success ? 'text-gray-600' : 'text-red-600') + '">' + (r.success ? '操作成功' : r.reason) + '</td>' +
                        '<td class="px-4 py-3 text-sm text-gray-500">' + (r.retry_count || 0) + '</td>' +
                        '<td class="px-4 py-3">' + (!r.success ? '<button onclick="retrySingle(' + r.claim_id + ')" class="text-orange-600 hover:underline text-sm">重试</button>' : '<a href="/claim/' + r.claim_id + '" class="text-blue-600 hover:underline text-sm">查看</a>') + '</td>' +
                      '</tr>'
                    ).join('') +
                  '</tbody></table>' +
                '</div>';
            }
            
            function renderImportBatch(batch, claims) {
              const container = document.getElementById('resultContent');
              container.innerHTML = 
                '<div class="mb-6"><button onclick="window.location.search = \'\'" class="text-blue-600 hover:underline text-sm">← 返回列表</button></div>' +
                '<div class="bg-white rounded-xl shadow-sm p-6 mb-6">' +
                  '<h2 class="text-lg font-semibold mb-4">导入批次详情</h2>' +
                  '<div class="grid grid-cols-5 gap-4">' +
                    '<div class="p-4 bg-gray-50 rounded-lg"><p class="text-sm text-gray-500">批次号</p><p class="text-lg font-mono font-medium text-gray-800">' + batch.batch_no + '</p></div>' +
                    '<div class="p-4 bg-gray-50 rounded-lg"><p class="text-sm text-gray-500">文件</p><p class="text-lg font-medium text-gray-800">' + batch.filename + '</p></div>' +
                    '<div class="p-4 bg-gray-50 rounded-lg"><p class="text-sm text-gray-500">导入人</p><p class="text-lg font-medium text-gray-800">' + (batch.imported_by_name || '-') + '</p></div>' +
                    '<div class="p-4 bg-gray-50 rounded-lg"><p class="text-sm text-gray-500">来源</p><p class="text-lg font-medium text-gray-800">' + (batch.source || '-') + '</p></div>' +
                    '<div class="p-4 bg-gray-50 rounded-lg"><p class="text-sm text-gray-500">离线台账号</p><p class="text-lg font-medium text-gray-800">' + (batch.offline_ledger_no || '-') + '</p></div>' +
                  '</div>' +
                  '<div class="grid grid-cols-3 gap-4 mt-4">' +
                    '<div class="p-4 bg-blue-50 rounded-lg text-center"><p class="text-2xl font-bold text-blue-600">' + batch.total_count + '</p><p class="text-sm text-gray-500">总计</p></div>' +
                    '<div class="p-4 bg-green-50 rounded-lg text-center"><p class="text-2xl font-bold text-green-600">' + batch.success_count + '</p><p class="text-sm text-gray-500">成功</p></div>' +
                    '<div class="p-4 bg-red-50 rounded-lg text-center"><p class="text-2xl font-bold text-red-600">' + batch.fail_count + '</p><p class="text-sm text-gray-500">失败</p></div>' +
                  '</div>' +
                '</div>' +
                '<div class="bg-white rounded-xl shadow-sm overflow-hidden">' +
                  '<div class="p-4 border-b bg-gray-50"><h3 class="font-semibold">导入的政策兑现单</h3></div>' +
                  '<table class="w-full"><thead class="bg-gray-50"><tr>' +
                    '<th class="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">兑现单号</th>' +
                    '<th class="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">企业名称</th>' +
                    '<th class="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">政策类型</th>' +
                    '<th class="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">金额</th>' +
                    '<th class="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">离线台账号</th>' +
                    '<th class="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">来源</th>' +
                    '<th class="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">数据差异</th>' +
                    '<th class="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">状态</th>' +
                    '<th class="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">操作</th>' +
                  '</tr></thead><tbody class="divide-y divide-gray-100">' +
                    claims.map(claim => {
                      var diffDisplay = '-';
                      if (claim.data_diff) {
                        try { diffDisplay = JSON.parse(claim.data_diff).map(function(d) { return d.field + ': ' + d.old + '→' + d.new; }).join('; '); }
                        catch(e) { diffDisplay = claim.data_diff; }
                      }
                      return '<tr class="hover:bg-gray-50">' +
                        '<td class="px-4 py-3 font-mono text-sm text-blue-600">' + claim.claim_no + '</td>' +
                        '<td class="px-4 py-3 text-sm text-gray-800">' + claim.company_name + '</td>' +
                        '<td class="px-4 py-3 text-sm text-gray-600">' + claim.policy_type + '</td>' +
                        '<td class="px-4 py-3 text-sm font-medium text-gray-800">' + formatCurrency(claim.claim_amount) + '</td>' +
                        '<td class="px-4 py-3 text-sm text-gray-600">' + (claim.offline_ledger_no || '-') + '</td>' +
                        '<td class="px-4 py-3 text-sm text-gray-600">' + (claim.source || '-') + '</td>' +
                        '<td class="px-4 py-3 text-sm text-orange-600">' + diffDisplay + '</td>' +
                        '<td class="px-4 py-3"><span class="px-2 py-1 rounded-full text-xs font-medium ' + getStatusClass(claim.status) + '">' + claim.status + '</span></td>' +
                        '<td class="px-4 py-3"><a href="/claim/' + claim.id + '" class="text-blue-600 hover:underline text-sm">查看详情 →</a></td>' +
                      '</tr>';
                    }).join('') +
                  '</tbody></table>' +
                '</div>';
            }
            
            window.retryFailed = async function() {
              if (!confirm('确定要重试所有失败项吗？')) return;
              
              const failedItems = currentResults.filter(r => !r.success);
              const claimIds = failedItems.map(r => r.claim_id);
              const claimVersions = {};
              failedItems.forEach(r => {
                claimVersions[String(r.claim_id)] = r.version ?? r.claim_version ?? 1;
              });
              
              try {
                const res = await fetch(API_BASE + '/batch/results/' + batchId + '/retry', {
                  method: 'POST',
                  headers: getAuthHeaders(),
                  body: JSON.stringify({ 
                    claim_ids: claimIds,
                    claim_versions: claimVersions
                  })
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || '重试失败');
                
                alert('重试完成!\\n成功: ' + data.success_count + '\\n失败: ' + data.fail_count);
                loadResults();
              } catch (err) {
                alert(err.message);
              }
            };
            
            window.retrySingle = async function(claimId) {
              const claim = currentResults.find(r => r.claim_id === claimId);
              const version = claim?.version ?? claim?.claim_version ?? 1;
              const claimVersions = {};
              claimVersions[String(claimId)] = version;
              
              try {
                const res = await fetch(API_BASE + '/batch/results/' + batchId + '/retry', {
                  method: 'POST',
                  headers: getAuthHeaders(),
                  body: JSON.stringify({ 
                    claim_ids: [claimId],
                    claim_versions: claimVersions
                  })
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || '重试失败');
                
                alert('重试完成!');
                loadResults();
              } catch (err) {
                alert(err.message);
              }
            };
            
            loadResults();
          `,
        }}
      />
    </div>
  );
};

export default BatchResults;
