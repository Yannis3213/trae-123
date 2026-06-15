import { Component, createSignal, onMount } from 'solid-js';
import { A, useParams } from '@solidjs/router';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import type { ImportBatch, ImportRecord } from '../../types';

const BatchDetail: Component = () => {
  const params = useParams();
  const auth = useAuth();
  
  const [batch, setBatch] = createSignal<ImportBatch | null>(null);
  const [records, setRecords] = createSignal<ImportRecord[]>([]);
  const [loading, setLoading] = createSignal(true);
  const [filterStatus, setFilterStatus] = createSignal('');
  const [retrying, setRetrying] = createSignal(false);
  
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
    if (!confirm('确定要重试失败的记录吗？')) return;
    
    setRetrying(true);
    try {
      const result = await api.post(`/batch/${params.id}/retry`);
      alert(`重试完成：成功 ${result.retry_success_count} 条，失败 ${result.retry_fail_count} 条`);
      loadData();
    } catch (e: any) {
      alert(e.message || '重试失败');
    } finally {
      setRetrying(false);
    }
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
  
  const sourceMap: Record<string, string> = {
    OFFLINE_LEDGER: '离线台账',
    MERCHANT_OPERATIONS: '商家运营',
    PLATFORM_INVESTMENT: '平台招商'
  };
  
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
          {failedCount() > 0 && (
            <button
              onClick={handleRetry}
              disabled={retrying()}
              class="px-4 py-2 bg-orange-600 text-white rounded-lg text-sm font-medium hover:bg-orange-700 transition-colors disabled:opacity-50"
            >
              {retrying() ? '重试中...' : '重试失败项'}
            </button>
          )}
        </div>
      </div>
      
      <div class="grid grid-cols-4 gap-4">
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
      </div>
      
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
          <h3 class="font-semibold text-gray-900">导入记录</h3>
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
        <div class="overflow-x-auto max-h-96 overflow-y-auto">
          <table class="w-full">
            <thead class="bg-gray-50 sticky top-0">
              <tr>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">行号</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">申请单号</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">商家名称</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">状态</th>
                <th class="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">错误信息</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-200">
              {filteredRecords().length === 0 ? (
                <tr>
                  <td colspan="5" class="px-4 py-12 text-center text-gray-400">暂无数据</td>
                </tr>
              ) : (
                filteredRecords().map(record => (
                  <tr key={record.id} class="hover:bg-gray-50 transition-colors">
                    <td class="px-4 py-3 text-sm text-gray-500">{record.row_index}</td>
                    <td class="px-4 py-3 text-sm font-mono text-gray-900">{record.application_no || '-'}</td>
                    <td class="px-4 py-3 text-sm text-gray-900">{record.merchant_name || '-'}</td>
                    <td class="px-4 py-3">
                      <span class={`px-2 py-1 rounded-full text-xs font-medium ${
                        record.status === 'SUCCESS'
                          ? 'bg-green-100 text-green-700'
                          : 'bg-red-100 text-red-700'
                      }`}>
                        {record.status === 'SUCCESS' ? '成功' : '失败'}
                      </span>
                    </td>
                    <td class="px-4 py-3 text-sm text-red-600">{record.error_message || '-'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      
      <div class="bg-yellow-50 border border-yellow-200 rounded-xl p-4">
        <h4 class="font-medium text-yellow-800 mb-2">📋 批量审计说明</h4>
        <ul class="text-sm text-yellow-700 space-y-1 list-disc list-inside">
          <li>所有批量操作均会记录审计轨迹，可在审计轨迹页面查询</li>
          <li>失败记录支持单独重试，重试结果会更新批次统计</li>
          <li>重复回填、线上线下冲突、覆盖请求均会被系统拦截</li>
          <li>异常原因会记录在对应授信申请的异常记录中</li>
        </ul>
      </div>
    </div>
  );
};

export default BatchDetail;
