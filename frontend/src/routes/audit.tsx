import { Component, createSignal, onMount, createEffect } from 'solid-js';
import { A } from '@solidjs/router';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import type { AuditNote } from '../types';
import { ROLE_MAP } from '../lib/status';

const Audit: Component = () => {
  const auth = useAuth();
  const [auditNotes, setAuditNotes] = createSignal<AuditNote[]>([]);
  const [loading, setLoading] = createSignal(false);
  const [filterRole, setFilterRole] = createSignal('');
  const [filterAction, setFilterAction] = createSignal('');
  const [keyword, setKeyword] = createSignal('');
  
  async function loadAuditNotes() {
    setLoading(true);
    try {
      const result = await api.get<{ list: any[]; total: number }>('/batch', { pageSize: 100 });
      
      const allNotes: AuditNote[] = [];
      for (const batch of result.list) {
        const batchDetail = await api.get<{ batch: any; records: any[] }>(`/batch/${batch.id}`);
      }
      
      const appResult = await api.get<{ list: any[] }>('/applications', { pageSize: 50 });
      
      for (const app of appResult.list) {
        try {
          const detail = await api.get<{ auditNotes: AuditNote[] }>(`/applications/${app.id}`);
          allNotes.push(...detail.auditNotes.map(note => ({
            ...note,
            application_no: app.application_no,
            merchant_name: app.merchant_name
          })));
        } catch (e) {}
      }
      
      allNotes.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      setAuditNotes(allNotes);
    } catch (e) {
      console.error('加载审计记录失败', e);
    } finally {
      setLoading(false);
    }
  }
  
  onMount(() => {
    if (auth.user()) {
      loadAuditNotes();
    }
  });
  
  createEffect(() => {
    if (auth.user()) {
      loadAuditNotes();
    }
  });
  
  const filteredNotes = () => {
    let notes = auditNotes();
    if (filterRole()) {
      notes = notes.filter(n => n.operator_role === filterRole());
    }
    if (filterAction()) {
      notes = notes.filter(n => n.action === filterAction());
    }
    if (keyword()) {
      const kw = keyword().toLowerCase();
      notes = notes.filter(n => 
        (n.operator?.toLowerCase().includes(kw)) ||
        (n.action?.toLowerCase().includes(kw)) ||
        (n.detail?.toLowerCase().includes(kw)) ||
        ((n as any).application_no?.toLowerCase().includes(kw)) ||
        ((n as any).merchant_name?.toLowerCase().includes(kw))
      );
    }
    return notes;
  };
  
  const uniqueActions = [...new Set(auditNotes().map(n => n.action))];
  
  return (
    <div class="space-y-4">
      <div>
        <h2 class="text-2xl font-bold text-gray-900">审计轨迹</h2>
        <p class="text-gray-500 mt-1">记录所有操作的审计日志，便于追溯和审计</p>
      </div>
      
      <div class="bg-white rounded-xl border border-gray-200 p-4">
        <div class="grid grid-cols-4 gap-4">
          <div>
            <label class="block text-sm text-gray-600 mb-1">关键词</label>
            <input
              type="text"
              value={keyword()}
              onInput={(e) => setKeyword(e.target.value)}
              placeholder="操作人/动作/详情"
              class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            />
          </div>
          <div>
            <label class="block text-sm text-gray-600 mb-1">操作角色</label>
            <select
              value={filterRole()}
              onChange={(e) => setFilterRole(e.target.value)}
              class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            >
              <option value="">全部角色</option>
              {Object.entries(ROLE_MAP).map(([value, label]) => (
                <option value={value}>{label}</option>
              ))}
            </select>
          </div>
          <div>
            <label class="block text-sm text-gray-600 mb-1">操作类型</label>
            <select
              value={filterAction()}
              onChange={(e) => setFilterAction(e.target.value)}
              class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
            >
              <option value="">全部类型</option>
              {uniqueActions.map(action => (
                <option value={action}>{action}</option>
              ))}
            </select>
          </div>
        </div>
      </div>
      
      <div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div class="px-4 py-3 border-b border-gray-200">
          <div class="flex items-center justify-between">
            <h3 class="font-semibold text-gray-900">操作记录</h3>
            <span class="text-sm text-gray-500">共 {filteredNotes().length} 条</span>
          </div>
        </div>
        <div class="max-h-[600px] overflow-y-auto">
          <table class="w-full">
            <thead class="bg-gray-50 sticky top-0">
              <tr>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">时间</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">操作人</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">角色</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">操作</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">关联申请</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">详情</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-200">
              {loading() ? (
                <tr>
                  <td colspan="6" class="px-4 py-12 text-center text-gray-400">加载中...</td>
                </tr>
              ) : filteredNotes().length === 0 ? (
                <tr>
                  <td colspan="6" class="px-4 py-12 text-center text-gray-400">暂无数据</td>
                </tr>
              ) : (
                filteredNotes().map((note, index) => (
                  <tr key={`${note.id}-${index}`} class="hover:bg-gray-50 transition-colors">
                    <td class="px-4 py-3 text-sm text-gray-500 whitespace-nowrap">
                      {new Date(note.created_at).toLocaleString()}
                    </td>
                    <td class="px-4 py-3 text-sm text-gray-900 font-medium">{note.operator}</td>
                    <td class="px-4 py-3 text-sm text-gray-600">{note.operatorRoleText || ROLE_MAP[note.operator_role] || note.operator_role}</td>
                    <td class="px-4 py-3">
                      <span class="px-2 py-1 bg-blue-50 text-blue-700 rounded text-xs font-medium">
                        {note.action}
                      </span>
                    </td>
                    <td class="px-4 py-3 text-sm">
                      {note.application_id ? (
                        <A href={`/applications/${note.application_id}`} class="text-blue-600 hover:text-blue-700">
                          {(note as any).application_no || `#${note.application_id}`}
                        </A>
                      ) : (
                        <span class="text-gray-400">-</span>
                      )}
                    </td>
                    <td class="px-4 py-3 text-sm text-gray-600 max-w-xs truncate">
                      {note.detail || '-'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      
      <div class="bg-blue-50 border border-blue-200 rounded-xl p-4">
        <h4 class="font-medium text-blue-800 mb-2">🔒 审计说明</h4>
        <ul class="text-sm text-blue-700 space-y-1 list-disc list-inside">
          <li>所有操作均会记录审计日志，包括创建、修改、状态变更等</li>
          <li>异常拦截、校验失败均会记录到审计备注中</li>
          <li>批量操作会记录批次信息，可追溯到具体导入批次</li>
          <li>版本号变更用于防止并发冲突，旧版本提交会被拦截</li>
        </ul>
      </div>
    </div>
  );
};

export default Audit;
