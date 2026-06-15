import { Component, createSignal, onMount, Show, For } from 'solid-js';
import { A, useParams } from '@solidjs/router';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import type { ImportBatch, ImportRecord, ValidationCheckItem, DiffItem } from '../../types';

const CHECK_CATEGORY_LABEL: Record<string, string> = {
  MISSING_MERCHANT_NAME: '商家校验',
  DUPLICATE_BACKFILL: '重复回填',
  ONLINE_OFFLINE_CONFLICT: '来源冲突',
  OVERWRITE_REQUEST: '覆盖请求',
  MISSING_MATERIAL: '账期材料',
  OVERTIME: '额度时限',
  EVIDENCE_MISSING: '生效证据',
  UNKNOWN_ERROR: '系统异常'
};

function getCheckLabel(code: string): string {
  return CHECK_CATEGORY_LABEL[code] || code;
}

const BatchDetail: Component = () => {
  const params = useParams();
  const auth = useAuth();
  
  const [batch, setBatch] = createSignal<ImportBatch | null>(null);
  const [records, setRecords] = createSignal<ImportRecord[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [filterStatus, setFilterStatus] = createSignal('');
  const [retrying, setRetrying] = createSignal(false);
  const [writingBack, setWritingBack] = createSignal(false);
  const [expandedRows, setExpandedRows] = createSignal<Set<number>>(new Set());
  
  async function loadData() {
    setLoading(true);
    try {
      const result = await api.get<{ batch: ImportBatch; records: ImportRecord[] }>(`/batch/${params.id}`);
      setBatch(result.batch);
      setRecords(result.records);
    } catch (e: any) {
      alert(e.message || '加载失败');
    } finally {
      setLoading(false);
    }
  }
  
  async function handleRetry() {
    if (!confirm('确定要重试所有失败的记录吗？重试时同样会执行账期材料、额度时限、生效证据和来源冲突校验。')) return;
    
    setRetrying(true);
    try {
      const result: any = await api.post(`/batch/${params.id}/retry`, { write_back_exceptions: true });
      const msg = `重试完成：成功 ${result.retry_success_count} 条，失败 ${result.retry_fail_count} 条${result.exception_written_count ? `，异常已回写 ${result.exception_written_count} 条` : ''}`;
      alert(msg);
      loadData();
    } catch (e: any) {
      alert(e.message || '重试失败');
    } finally {
      setRetrying(false);
    }
  }

  async function handleWriteBackExceptions() {
    if (!confirm('确定要把所有未回写的失败记录对应的授信申请标记为「异常」状态吗？会转交给商家运营处理。')) return;

    setWritingBack(true);
    try {
      const result: any = await api.post(`/batch/${params.id}/write-back-exceptions`);
      alert(`回写完成：成功回写 ${result.written_count} 条，跳过 ${result.skipped_count} 条`);
      loadData();
    } catch (e: any) {
      alert(e.message || '回写失败');
    } finally {
      setWritingBack(false);
    }
  }

  function toggleRow(id: number) {
    const next = new Set(expandedRows());
    if (next.has(id)) next.delete(id); else next.add(id);
    setExpandedRows(next);
  }
  
  onMount(() => {
    if (auth.user()) {
      loadData();
    }
  });
  
  const filteredRecords = () => {
    if (!filterStatus()) return records();
    return records().filter(r => r.status === filterStatus());
  };
  
  const failedCount = () => records().filter(r => r.status === 'FAILED').length;
  const pendingWriteBackCount = () => records().filter(r => r.status === 'FAILED' && !r.is_exception_written).length;
  const writtenBackCount = () => records().filter(r => r.status === 'FAILED' && r.is_exception_written).length;
  const warnCount = () => records().filter(r => r.validation_summary_parsed && r.validation_summary_parsed.some(c => c.level === 'WARN')).length;

  const canWriteBack = () => {
    const role = auth.user()?.role;
    return role === 'merchant_operations' || role === 'credit_supervisor' || role === 'platform_reviewer';
  };
  
  const sourceMap: Record<string, string> = {
    OFFLINE_LEDGER: '离线台账',
    MERCHANT_OPERATIONS: '商家运营',
    PLATFORM_INVESTMENT: '平台招商',
    OFFLINE_IMPORT: '线下导入'
  };

  function categoryBadgeClass(level: 'FATAL' | 'WARN') {
    return level === 'FATAL'
      ? 'bg-red-100 text-red-700 border border-red-200'
      : 'bg-yellow-100 text-yellow-700 border border-yellow-200';
  }

  function CheckChips({ checks }: { checks: ValidationCheckItem[] }) {
    if (!checks || checks.length === 0) {
      return <span class="text-xs text-green-600 font-medium">✅ 全部通过</span>;
    }
    return (
      <div class="flex flex-wrap gap-1">
        <For each={checks}>
          {(c) => (
            <span
              class={`text-xs px-2 py-0.5 rounded-full ${categoryBadgeClass(c.level)}`}
              title={c.message}
            >
              {c.level === 'FATAL' ? '❌ ' : '⚠️ '}
              {getCheckLabel(c.code)}
            </span>
          )}
        </For>
      </div>
    );
  }

  function DiffBlock({ diffs }: { diffs: DiffItem[] | null | undefined }) {
    if (!diffs || diffs.length === 0) return <span class="text-xs text-gray-400">-</span>;
    return (
      <div class="max-w-sm space-y-0.5">
        <For each={diffs}>
          {(d) => (
            <div class="text-xs">
              <span class="text-gray-500">{d.label}:</span>
              <span class="text-red-500 line-through mx-1">{d.old_value || '(空)'}</span>
              <span class="text-gray-400 mx-1">→</span>
              <span class="text-green-600">{d.new_value || '(空)'}</span>
            </div>
          )}
        </For>
      </div>
    );
  }
  
  if (loading()) {
    return (
      <div class="flex items-center justify-center py-20">
        <div class="text-gray-400">加载中...</div>
      </div>
    );
  }
  
  if (!batch()) {
    return (
      <div class="text-center py-20">
        <div class="text-gray-400 mb-4">批次不存在</div>
        <A href="/batch" class="text-blue-600 hover:text-blue-700">返回列表</A>
      </div>
    );
  }
  
  const b = batch()!;
  
  return (
    <div class="space-y-4">
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-4">
          <A href="/batch" class="text-gray-400 hover:text-gray-600">
            ← 返回批次列表
          </A>
          <div>
            <h2 class="text-xl font-bold text-gray-900">{b.batch_no}</h2>
            <p class="text-sm text-gray-500">{b.file_name}</p>
          </div>
        </div>
        <div class="flex gap-2">
          {pendingWriteBackCount() > 0 && canWriteBack() && (
            <button
              onClick={handleWriteBackExceptions}
              disabled={writingBack()}
              class="px-4 py-2 bg-yellow-600 text-white rounded-lg text-sm font-medium hover:bg-yellow-700 transition-colors disabled:opacity-50"
            >
              {writingBack() ? '回写中...' : `回写异常(${pendingWriteBackCount()})`}
            </button>
          )}
          {failedCount() > 0 && (
            <button
              onClick={handleRetry}
              disabled={retrying()}
              class="px-4 py-2 bg-orange-600 text-white rounded-lg text-sm font-medium hover:bg-orange-700 transition-colors disabled:opacity-50"
            >
              {retrying() ? '重试中...' : `重试失败项(${failedCount()})`}
            </button>
          )}
        </div>
      </div>
      
      <div class="grid grid-cols-6 gap-4">
        <div class="bg-white rounded-xl border border-gray-200 p-4">
          <div class="text-sm text-gray-500">总记录数</div>
          <div class="text-2xl font-bold text-gray-900 mt-1">{b.total_count}</div>
        </div>
        <div class="bg-white rounded-xl border border-gray-200 p-4">
          <div class="text-sm text-gray-500">成功</div>
          <div class="text-2xl font-bold text-green-600 mt-1">{b.success_count}</div>
        </div>
        <div class="bg-white rounded-xl border border-gray-200 p-4">
          <div class="text-sm text-gray-500">失败</div>
          <div class="text-2xl font-bold text-red-600 mt-1">{b.fail_count}</div>
        </div>
        <div class="bg-white rounded-xl border border-gray-200 p-4">
          <div class="text-sm text-gray-500">成功率</div>
          <div class="text-2xl font-bold text-blue-600 mt-1">
            {b.total_count > 0 ? ((b.success_count / b.total_count) * 100).toFixed(1) : 0}%
          </div>
        </div>
        <div class="bg-white rounded-xl border border-gray-200 p-4">
          <div class="text-sm text-gray-500">异常已回写</div>
          <div class="text-2xl font-bold text-green-600 mt-1">
            {(b as any).exception_written_count ?? writtenBackCount()}
          </div>
        </div>
        <div class="bg-white rounded-xl border border-gray-200 p-4">
          <div class="text-sm text-gray-500">待回写异常</div>
          <div class="text-2xl font-bold text-orange-600 mt-1">
            {(b as any).exception_pending_count ?? pendingWriteBackCount()}
          </div>
        </div>
      </div>

      <Show when={warnCount() > 0}>
        <div class="p-3 bg-yellow-50 border border-yellow-200 rounded-lg text-sm text-yellow-700 flex items-start gap-2">
          <span class="text-lg">⚠️</span>
          <div>
            <div class="font-medium">存在 {warnCount()} 条警告校验</div>
            <div class="text-xs mt-0.5 text-yellow-600">
              警告不会阻断导入，但提示账期材料、额度时限或生效证据存在问题。点击行号展开查看详情。
            </div>
          </div>
        </div>
      </Show>
      
      <div class="bg-white rounded-xl border border-gray-200 p-4">
        <div class="grid grid-cols-4 gap-4 text-sm">
          <div>
            <span class="text-gray-500">批次号：</span>
            <span class="font-mono text-gray-900">{b.batch_no}</span>
          </div>
          <div>
            <span class="text-gray-500">来源：</span>
            <span class="text-gray-900">{sourceMap[b.source] || b.source}</span>
          </div>
          <div>
            <span class="text-gray-500">导入人：</span>
            <span class="text-gray-900">{b.imported_by}</span>
          </div>
          <div>
            <span class="text-gray-500">导入时间：</span>
            <span class="text-gray-900">{new Date(b.imported_at).toLocaleString()}</span>
          </div>
        </div>
      </div>
      
      <div class="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div class="px-4 py-3 border-b border-gray-200 flex items-center justify-between">
          <h3 class="font-semibold text-gray-900">导入明细（点击行号展开）</h3>
          <div class="flex gap-2">
            <button
              onClick={() => setFilterStatus('')}
              class={`px-3 py-1 text-sm rounded-md transition-colors ${
                !filterStatus() ? 'bg-blue-100 text-blue-700' : 'text-gray-600 hover:bg-gray-100'
              }`}
            >
              全部
            </button>
            <button
              onClick={() => setFilterStatus('SUCCESS')}
              class={`px-3 py-1 text-sm rounded-md transition-colors ${
                filterStatus() === 'SUCCESS' ? 'bg-green-100 text-green-700' : 'text-gray-600 hover:bg-gray-100'
              }`}
            >
              成功
            </button>
            <button
              onClick={() => setFilterStatus('FAILED')}
              class={`px-3 py-1 text-sm rounded-md transition-colors ${
                filterStatus() === 'FAILED' ? 'bg-red-100 text-red-700' : 'text-gray-600 hover:bg-gray-100'
              }`}
            >
              失败
            </button>
          </div>
        </div>
        <div class="overflow-x-auto max-h-[65vh] overflow-y-auto">
          <table class="w-full min-w-[1100px]">
            <thead class="bg-gray-50 sticky top-0 z-10">
              <tr>
                <th class="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">行号</th>
                <th class="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">申请单号</th>
                <th class="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">离线台账号</th>
                <th class="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">商家名称</th>
                <th class="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">状态</th>
                <th class="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">校验结果</th>
                <th class="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">差异</th>
                <th class="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">异常回写</th>
                <th class="px-3 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">错误信息</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-200">
              {filteredRecords().length === 0 ? (
                <tr>
                  <td colspan="9" class="px-4 py-12 text-center text-gray-400">暂无数据</td>
                </tr>
              ) : (
                filteredRecords().map(record => (
                  <>
                    <tr
                      key={record.id}
                      class={`hover:bg-gray-50 transition-colors cursor-pointer ${record.status === 'FAILED' ? 'bg-red-50/30' : ''}`}
                      onClick={() => toggleRow(record.id)}
                    >
                      <td class="px-3 py-3 text-sm text-gray-500 font-mono">
                        <span class="inline-flex items-center gap-1">
                          {expandedRows().has(record.id) ? '▼' : '▶'}
                          {record.row_index}
                        </span>
                      </td>
                      <td class="px-3 py-3 text-sm font-mono text-gray-900">{record.application_no || '-'}</td>
                      <td class="px-3 py-3 text-sm font-mono text-gray-600">{record.offline_ledger_no || '-'}</td>
                      <td class="px-3 py-3 text-sm text-gray-900">{record.merchant_name || '-'}</td>
                      <td class="px-3 py-3">
                        <span class={`px-2 py-1 rounded-full text-xs font-medium ${
                          record.status === 'SUCCESS'
                            ? 'bg-green-100 text-green-700'
                            : 'bg-red-100 text-red-700'
                        }`}>
                          {record.status === 'SUCCESS' ? '成功' : '失败'}
                        </span>
                      </td>
                      <td class="px-3 py-3">
                        <CheckChips checks={record.validation_summary_parsed || []} />
                      </td>
                      <td class="px-3 py-3">
                        <DiffBlock diffs={record.diff_result_parsed} />
                      </td>
                      <td class="px-3 py-3">
                        <Show when={record.status === 'FAILED'}>
                          <span class={`text-xs px-2 py-0.5 rounded-full ${
                            record.is_exception_written
                              ? 'bg-green-100 text-green-700'
                              : 'bg-gray-100 text-gray-500'
                          }`}>
                            {record.is_exception_written ? '已回写' : '未回写'}
                          </span>
                        </Show>
                      </td>
                      <td class="px-3 py-3 text-sm text-gray-500 max-w-xs truncate">
                        {record.error_message
                          ? <span class="text-xs text-red-600">{record.error_code ? `[${record.error_code}] ` : ''}{record.error_message}</span>
                          : '-'}
                      </td>
                    </tr>
                    <Show when={expandedRows().has(record.id)}>
                      <tr class="bg-gray-50/80">
                        <td colspan="9" class="px-6 py-4">
                          <div class="grid grid-cols-2 gap-4">
                            <div class="bg-white rounded-lg border border-gray-200 p-3">
                              <div class="text-sm font-medium text-gray-900 mb-2">🛡️ 逐行校验明细</div>
                              <Show when={!record.validation_summary_parsed || record.validation_summary_parsed.length === 0}>
                                <div class="text-xs text-green-600">所有 7 项校验全部通过：商家校验 / 重复回填 / 来源冲突 / 覆盖请求 / 账期材料 / 额度时限 / 生效证据</div>
                              </Show>
                              <Show when={record.validation_summary_parsed && record.validation_summary_parsed.length > 0}>
                                <div class="space-y-1.5">
                                  <For each={record.validation_summary_parsed}>
                                    {(check) => (
                                      <div class="flex items-start gap-2 text-sm">
                                        <span class={check.level === 'FATAL' ? 'text-red-500' : 'text-yellow-500'}>
                                          {check.level === 'FATAL' ? '❌' : '⚠️'}
                                        </span>
                                        <div class="flex-1">
                                          <div class="font-medium text-gray-800">
                                            {getCheckLabel(check.code)}
                                            <span class={`ml-2 text-xs px-1.5 py-0.5 rounded ${categoryBadgeClass(check.level)}`}>
                                              {check.level === 'FATAL' ? '阻断' : '警告'}
                                            </span>
                                          </div>
                                          <div class="text-xs text-gray-500">{check.message}</div>
                                        </div>
                                      </div>
                                    )}
                                  </For>
                                </div>
                              </Show>
                            </div>

                            <div class="bg-white rounded-lg border border-gray-200 p-3">
                              <div class="text-sm font-medium text-gray-900 mb-2">📋 附加信息</div>
                              <div class="space-y-1 text-xs">
                                <div>
                                  <span class="text-gray-500">来源：</span>
                                  <span class="text-gray-800">{sourceMap[record.source || ''] || record.source || '-'}</span>
                                </div>
                                <div>
                                  <span class="text-gray-500">授信申请ID：</span>
                                  <span class="text-gray-800 font-mono">{record.application_id || '-'}</span>
                                </div>
                                <div>
                                  <span class="text-gray-500">原始数据：</span>
                                  <pre class="mt-1 bg-gray-50 border border-gray-200 rounded p-2 max-h-32 overflow-auto whitespace-pre-wrap break-all text-gray-600">
                                    {record.raw_data || '-'}
                                  </pre>
                                </div>
                              </div>
                            </div>
                          </div>
                        </td>
                      </tr>
                    </Show>
                  </>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      
      <div class="bg-yellow-50 border border-yellow-200 rounded-xl p-4">
        <h4 class="font-medium text-yellow-800 mb-2">📋 批量验单说明（7项校验）</h4>
        <div class="grid grid-cols-2 gap-2 text-sm text-yellow-700">
          <div class="flex items-start gap-2">
            <span class="text-red-500">❌</span>
            <div>
              <span class="font-medium">阻断级：</span>商家名称 / 重复回填 / 来源冲突 / 覆盖请求
            </div>
          </div>
          <div class="flex items-start gap-2">
            <span class="text-yellow-600">⚠️</span>
            <div>
              <span class="font-medium">警告级：</span>账期授信材料 / 额度审核时限 / 生效确认证据
            </div>
          </div>
          <div class="flex items-start gap-2 col-span-2">
            <span>🔄</span>
            <div>失败记录支持重试，同样执行全部 7 项校验；并可一键将异常回写到申请队列，转交商家运营处理。</div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default BatchDetail;
