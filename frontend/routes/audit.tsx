import { Handlers, PageProps } from "$fresh/server.ts";
import { type Component } from "preact";

export const handler: Handlers = {
  GET(_req, ctx) {
    return ctx.render({});
  },
};

const Audit: Component<PageProps> = () => {
  return (
    <div class="p-6">
      <div class="mb-6">
        <h1 class="text-2xl font-bold text-gray-800">审计轨迹</h1>
        <p class="text-gray-500 text-sm mt-1">查看所有操作记录和异常信息</p>
      </div>
      
      <div class="grid grid-cols-3 gap-6 mb-6" id="statsCards">
        <div class="text-center py-8 text-gray-400">加载中...</div>
      </div>
      
      <div class="bg-white rounded-xl shadow-sm p-4 mb-6">
        <div class="flex flex-wrap items-center gap-4">
          <select id="actionFilter" class="px-4 py-2 border border-gray-300 rounded-lg text-sm">
            <option value="">全部操作</option>
            <option value="创建">创建</option>
            <option value="转办">转办</option>
            <option value="办理">办理</option>
            <option value="退回">退回</option>
            <option value="补正">补正</option>
            <option value="批量">批量</option>
            <option value="导入">导入</option>
          </select>
          <select id="moduleFilter" class="px-4 py-2 border border-gray-300 rounded-lg text-sm">
            <option value="">全部模块</option>
            <option value="政策兑现">政策兑现</option>
            <option value="材料核验">材料核验</option>
            <option value="政策兑现单登记">政策兑现单登记</option>
            <option value="批量处理">批量处理</option>
          </select>
          <select id="exceptionFilter" class="px-4 py-2 border border-gray-300 rounded-lg text-sm">
            <option value="">全部异常</option>
            <option value="unresolved">未解决异常</option>
            <option value="resolved">已解决异常</option>
          </select>
          <button onclick="loadData()" class="px-4 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg text-sm transition-colors">
            🔍 搜索
          </button>
          <button onclick="resetFilters()" class="px-4 py-2 text-gray-500 hover:text-gray-700 text-sm">
            重置
          </button>
        </div>
      </div>
      
      <div class="grid grid-cols-2 gap-6">
        <div class="bg-white rounded-xl shadow-sm overflow-hidden">
          <div class="p-4 border-b bg-gray-50">
            <h2 class="font-semibold">操作日志</h2>
          </div>
          <div class="max-h-[600px] overflow-y-auto" id="auditLogs">
            <div class="text-center py-12 text-gray-400">加载中...</div>
          </div>
        </div>
        
        <div class="bg-white rounded-xl shadow-sm overflow-hidden">
          <div class="p-4 border-b bg-gray-50">
            <h2 class="font-semibold">异常记录</h2>
          </div>
          <div class="max-h-[600px] overflow-y-auto" id="exceptionLogs">
            <div class="text-center py-12 text-gray-400">加载中...</div>
          </div>
        </div>
      </div>

      <script
        dangerouslySetInnerHTML={{
          __html: `
            let currentPage = 1;
            
            async function loadData() {
              loadStats();
              loadAuditLogs();
              loadExceptionLogs();
            }
            
            async function loadStats() {
              try {
                const res = await fetch(API_BASE + '/audit/exceptions', {
                  headers: getAuthHeaders()
                });
                const data = await res.json();
                renderStats(data.stats);
              } catch (err) {
                console.error(err);
              }
            }
            
            function renderStats(stats) {
              const container = document.getElementById('statsCards');
              const cards = [
                { label: '缺材料', value: 0, color: 'bg-yellow-500', icon: '📋' },
                { label: '退回补正', value: 0, color: 'bg-orange-500', icon: '🔄' },
                { label: '逾期', value: 0, color: 'bg-red-500', icon: '⏰' },
                { label: '线上线下冲突', value: 0, color: 'bg-purple-500', icon: '⚡' },
                { label: '状态冲突', value: 0, color: 'bg-pink-500', icon: '⚠️' },
                { label: '已解决', value: 0, color: 'bg-green-500', icon: '✅' },
              ];
              
              if (stats) {
                stats.forEach(s => {
                  const card = cards.find(c => c.label === s.exception_type);
                  if (card) {
                    card.value = s.unresolved || s.total;
                  }
                  if (s.exception_type && s.resolved) {
                    const resolvedCard = cards.find(c => c.label === '已解决');
                    if (resolvedCard) resolvedCard.value += s.resolved;
                  }
                });
              }
              
              container.innerHTML = cards.map(card => 
                '<div class="bg-white rounded-xl p-4 shadow-sm">' +
                  '<div class="flex items-center justify-between">' +
                    '<div>' +
                      '<p class="text-sm text-gray-500">' + card.label + '</p>' +
                      '<p class="text-2xl font-bold text-gray-800 mt-1">' + card.value + '</p>' +
                    '</div>' +
                    '<div class="w-10 h-10 ' + card.color + ' rounded-full flex items-center justify-center">' +
                      '<span class="text-white text-lg">' + card.icon + '</span>' +
                    '</div>' +
                  '</div>' +
                '</div>'
              ).join('');
            }
            
            async function loadAuditLogs() {
              const action = document.getElementById('actionFilter').value;
              const module = document.getElementById('moduleFilter').value;
              
              const params = new URLSearchParams({
                page: currentPage,
                pageSize: 50,
                action,
                module
              });
              
              try {
                const res = await fetch(API_BASE + '/audit?' + params.toString(), {
                  headers: getAuthHeaders()
                });
                const data = await res.json();
                renderAuditLogs(data.list);
              } catch (err) {
                document.getElementById('auditLogs').innerHTML = '<div class="text-center py-12 text-red-500">加载失败</div>';
              }
            }
            
            function renderAuditLogs(logs) {
              const container = document.getElementById('auditLogs');
              if (!logs || logs.length === 0) {
                container.innerHTML = '<div class="text-center py-12 text-gray-400">暂无数据</div>';
                return;
              }
              
              container.innerHTML = logs.map(log => 
                '<div class="p-4 border-b hover:bg-gray-50 transition-colors">' +
                  '<div class="flex items-center justify-between mb-1">' +
                    '<span class="font-medium text-gray-800">' + (log.user_name || '系统') + '</span>' +
                    '<span class="text-xs text-gray-500">' + formatDate(log.created_at) + '</span>' +
                  '</div>' +
                  '<p class="text-sm text-blue-600 font-medium">' + log.action + '</p>' +
                  (log.module ? '<p class="text-xs text-gray-500 mt-1">模块: ' + log.module + '</p>' : '') +
                  (log.batch_no ? '<p class="text-xs text-purple-600 mt-1">批次: ' + log.batch_no + '</p>' : '') +
                  (log.old_value && log.new_value ? '<p class="text-xs text-gray-600 mt-1">变更: ' + log.old_value + ' → ' + log.new_value + '</p>' : '') +
                  (log.claim_id ? '<a href="/claim/' + log.claim_id + '" class="text-xs text-blue-600 hover:underline mt-1 inline-block">查看单据 →</a>' : '') +
                '</div>'
              ).join('');
            }
            
            async function loadExceptionLogs() {
              const resolved = document.getElementById('exceptionFilter').value;
              
              const params = new URLSearchParams();
              if (resolved) params.append('resolved', resolved === 'resolved');
              
              try {
                const res = await fetch(API_BASE + '/audit/exceptions?' + params.toString(), {
                  headers: getAuthHeaders()
                });
                const data = await res.json();
                renderExceptionLogs(data.exceptions);
              } catch (err) {
                document.getElementById('exceptionLogs').innerHTML = '<div class="text-center py-12 text-red-500">加载失败</div>';
              }
            }
            
            function renderExceptionLogs(exceptions) {
              const container = document.getElementById('exceptionLogs');
              if (!exceptions || exceptions.length === 0) {
                container.innerHTML = '<div class="text-center py-12 text-gray-400">暂无异常</div>';
                return;
              }
              
              container.innerHTML = exceptions.map(exc => 
                '<div class="p-4 border-b hover:bg-gray-50 transition-colors">' +
                  '<div class="flex items-center justify-between mb-1">' +
                    '<span class="px-2 py-0.5 rounded-full text-xs font-medium ' + (exc.resolved ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800') + '">' +
                      exc.exception_type +
                    '</span>' +
                    '<span class="text-xs text-gray-500">' + formatDate(exc.detected_at) + '</span>' +
                  '</div>' +
                  '<p class="text-sm font-medium text-gray-800 mt-1">' + exc.claim_no + ' - ' + exc.company_name + '</p>' +
                  '<p class="text-sm text-gray-600 mt-1">' + exc.exception_reason + '</p>' +
                  '<p class="text-xs text-gray-500 mt-2">' +
                    '检测人: ' + (exc.detected_by_name || '系统') +
                    (exc.resolved ? ' · 解决人: ' + (exc.resolved_by_name || '-') : '') +
                  '</p>' +
                  '<a href="/claim/' + exc.claim_id + '" class="text-xs text-blue-600 hover:underline mt-1 inline-block">查看详情 →</a>' +
                '</div>'
              ).join('');
            }
            
            function resetFilters() {
              document.getElementById('actionFilter').value = '';
              document.getElementById('moduleFilter').value = '';
              document.getElementById('exceptionFilter').value = '';
              loadData();
            }
            
            loadData();
          `,
        }}
      />
    </div>
  );
};

export default Audit;
