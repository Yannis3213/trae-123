import React, { useState, useEffect } from 'react';
import DocList from './DocList';
import DocDetail from './DocDetail';
import { getUser, clearToken } from '../lib/api';
import type { UserRole } from '../lib/types';
import { ROLE_MAP } from '../lib/types';

interface MainLayoutProps {
  onLogout?: () => void;
}

export default function MainLayout({ onLogout }: MainLayoutProps) {
  const [user, setUser] = useState<any>(null);
  const [selectedDocId, setSelectedDocId] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<'docs' | 'import' | 'audit'>('docs');
  const [showMobileDetail, setShowMobileDetail] = useState(false);

  useEffect(() => {
    const userData = getUser();
    setUser(userData);
  }, []);

  useEffect(() => {
    const handleSelectionChange = (e: any) => {
      const { docId, removed } = e.detail || {};
      if (removed && selectedDocId === docId) {
        setSelectedDocId(null);
        setShowMobileDetail(false);
      }
    };
    window.addEventListener('doc-selection-changed', handleSelectionChange);
    return () => window.removeEventListener('doc-selection-changed', handleSelectionChange);
  }, [selectedDocId]);

  const handleSelectDoc = (docId: number) => {
    setSelectedDocId(docId);
    setShowMobileDetail(true);
  };

  const handleBackToList = () => {
    setShowMobileDetail(false);
  };

  const handleLogout = () => {
    clearToken();
    if (onLogout) {
      onLogout();
    }
    window.location.reload();
  };

  const menuItems = [
    { key: 'docs', label: '官文处理单', icon: '📄' },
    { key: 'import', label: '批量导入记录', icon: '📥' },
    { key: 'audit', label: '审计轨迹', icon: '📋' },
  ];

  if (!user) {
    return <div className="p-8 text-center text-gray-500">加载中...</div>;
  }

  return (
    <div className="min-h-screen bg-gray-50 flex">
      <aside className="w-64 bg-slate-900 text-white flex flex-col hidden md:flex">
        <div className="p-5 border-b border-slate-700">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center">
              <span className="text-xl">📄</span>
            </div>
            <div>
              <h1 className="font-bold text-sm leading-tight">知识产权代理所</h1>
              <p className="text-xs text-slate-400">官文处理单校验系统</p>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {menuItems.map((item) => (
            <button
              key={item.key}
              onClick={() => setActiveTab(item.key as any)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors ${
                activeTab === item.key
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <span className="text-lg">{item.icon}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="p-3 border-t border-slate-700">
          <div className="p-3 bg-slate-800 rounded-lg">
            <div className="flex items-center gap-3 mb-2">
              <div className="w-9 h-9 bg-blue-500 rounded-full flex items-center justify-center font-bold text-sm">
                {user.name?.charAt(0) || 'U'}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-medium text-sm truncate">{user.name}</p>
                <p className="text-xs text-slate-400 truncate">{ROLE_MAP[user.role as UserRole]}</p>
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="w-full mt-2 py-1.5 text-xs text-slate-400 hover:text-white hover:bg-slate-700 rounded transition-colors"
            >
              退出登录
            </button>
          </div>
        </div>
      </aside>

      <header className="md:hidden fixed top-0 left-0 right-0 z-50 bg-slate-900 text-white p-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-xl">📄</span>
          <span className="font-bold text-sm">官文处理单系统</span>
        </div>
        <button onClick={handleLogout} className="text-xs text-slate-400">
          退出
        </button>
      </header>

      <main className="flex-1 md:ml-0 flex flex-col pt-14 md:pt-0">
        <div className="md:hidden fixed top-14 left-0 right-0 z-40 bg-white border-b border-gray-200 p-2 flex overflow-x-auto">
          {menuItems.map((item) => (
            <button
              key={item.key}
              onClick={() => setActiveTab(item.key as any)}
              className={`flex-shrink-0 px-4 py-2 text-sm font-medium rounded-lg ${
                activeTab === item.key
                  ? 'bg-blue-100 text-blue-700'
                  : 'text-gray-600'
              }`}
            >
              {item.icon} {item.label}
            </button>
          ))}
        </div>

        <div className="flex-1 flex md:pt-0 pt-24">
          {activeTab === 'docs' && (
            <>
              <div className={`${showMobileDetail ? 'hidden md:block' : 'block'} md:w-1/2 lg:w-2/5 border-r border-gray-200 bg-white`}>
                <DocList
                  userRole={user.role as UserRole}
                  onSelectDoc={handleSelectDoc}
                  selectedDocId={selectedDocId || undefined}
                />
              </div>
              <div className={`${showMobileDetail ? 'block' : 'hidden md:block'} md:flex-1`}>
                {selectedDocId ? (
                  <>
                    <button
                      onClick={handleBackToList}
                      className="md:hidden m-4 px-3 py-1.5 text-sm text-blue-600 hover:bg-blue-50 rounded-lg"
                    >
                      ← 返回列表
                    </button>
                    <DocDetail
                      docId={selectedDocId}
                      userRole={user.role as UserRole}
                      userId={user.id}
                    />
                  </>
                ) : (
                  <div className="flex-1 flex items-center justify-center p-6">
                    <div className="text-center">
                      <div className="text-6xl mb-4">👈</div>
                      <p className="text-gray-400">请从左侧选择一个官文处理单</p>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

          {activeTab === 'import' && (
            <div className="flex-1 p-6">
              <h2 className="text-xl font-bold text-gray-800 mb-4">批量导入记录</h2>
              <ImportRecords />
            </div>
          )}

          {activeTab === 'audit' && (
            <div className="flex-1 p-6">
              <h2 className="text-xl font-bold text-gray-800 mb-4">审计轨迹</h2>
              <AuditLogs />
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function ImportRecords() {
  const [batches, setBatches] = useState<any[]>([]);
  const [selectedBatch, setSelectedBatch] = useState<number | null>(null);
  const [batchDetail, setBatchDetail] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    loadBatches();
  }, []);

  const loadBatches = async () => {
    setLoading(true);
    try {
      const { api } = await import('../lib/api');
      const result = await api.getImportBatches({ page: 1, page_size: 20 });
      setBatches(result.list || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const loadBatchDetail = async (id: number) => {
    try {
      const { api } = await import('../lib/api');
      const result = await api.getImportBatch(id);
      setBatchDetail(result);
      setSelectedBatch(id);
    } catch (err) {
      console.error(err);
    }
  };

  const formatDate = (dateStr: string) => {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleString('zh-CN');
  };

  if (loading && batches.length === 0) {
    return <div className="text-gray-400">加载中...</div>;
  }

  if (selectedBatch && batchDetail) {
    return (
      <div className="bg-white rounded-xl shadow-sm border border-gray-100">
        <div className="p-4 border-b border-gray-100">
          <button
            onClick={() => { setSelectedBatch(null); setBatchDetail(null); }}
            className="text-sm text-blue-600 hover:text-blue-800"
          >
            ← 返回批次列表
          </button>
          <h3 className="text-lg font-bold mt-2">{batchDetail.batch.batch_no}</h3>
          <p className="text-sm text-gray-500">
            {batchDetail.batch.file_name} | 导入时间：{formatDate(batchDetail.batch.imported_at)}
          </p>
          <div className="flex gap-4 mt-3">
            <span className="text-sm">总数：<b>{batchDetail.batch.total_count}</b></span>
            <span className="text-sm text-green-600">成功：<b>{batchDetail.batch.success_count}</b></span>
            <span className="text-sm text-red-600">失败：<b>{batchDetail.batch.fail_count}</b></span>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">行号</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">官文号</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">标题</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">状态</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">失败原因</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {batchDetail.records?.map((rec: any) => (
                <tr key={rec.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 text-sm text-gray-600">{rec.row_number}</td>
                  <td className="px-4 py-3 text-sm font-mono text-blue-600">{rec.doc_no || '-'}</td>
                  <td className="px-4 py-3 text-sm text-gray-800">{rec.title || '-'}</td>
                  <td className="px-4 py-3">
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                      rec.status === 'success'
                        ? 'bg-green-100 text-green-700'
                        : 'bg-red-100 text-red-700'
                    }`}>
                      {rec.status === 'success' ? '成功' : '失败'}
                    </span>
                    {rec.is_duplicate && (
                      <span className="ml-2 text-xs text-orange-600">重复</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-sm text-red-600">{rec.fail_reason || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-100">
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">批次号</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">文件名</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">总数</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">成功</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">失败</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">导入时间</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {batches.map((batch) => (
              <tr
                key={batch.id}
                onClick={() => loadBatchDetail(batch.id)}
                className="cursor-pointer hover:bg-blue-50"
              >
                <td className="px-4 py-3 text-sm font-mono text-blue-600">{batch.batch_no}</td>
                <td className="px-4 py-3 text-sm text-gray-800">{batch.file_name}</td>
                <td className="px-4 py-3 text-sm text-gray-600">{batch.total_count}</td>
                <td className="px-4 py-3 text-sm text-green-600 font-medium">{batch.success_count}</td>
                <td className="px-4 py-3 text-sm text-red-600 font-medium">{batch.fail_count}</td>
                <td className="px-4 py-3 text-sm text-gray-500">{formatDate(batch.imported_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function AuditLogs() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);

  useEffect(() => {
    loadLogs();
  }, [page]);

  const loadLogs = async () => {
    setLoading(true);
    try {
      const { api } = await import('../lib/api');
      const result = await api.getAuditLogs({ page, page_size: 20 });
      setLogs(result.list || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (dateStr: string) => {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleString('zh-CN');
  };

  const getActionText = (action: string) => {
    const map: Record<string, string> = {
      register: '登记',
      accept: '接单',
      verify: '验收通过',
      correction_request: '发起补正',
      correction_submit: '提交补正',
      return_correction: '退回补正',
    };
    return map[action] || action;
  };

  if (loading && logs.length === 0) {
    return <div className="text-gray-400">加载中...</div>;
  }

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-100">
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">时间</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">操作</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">关联官文</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">操作人</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">状态变化</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500">备注</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {logs.map((log) => (
              <tr key={log.id} className="hover:bg-gray-50">
                <td className="px-4 py-3 text-sm text-gray-500 whitespace-nowrap">{formatDate(log.created_at)}</td>
                <td className="px-4 py-3">
                  <span className="text-sm font-medium text-blue-600">{getActionText(log.action)}</span>
                </td>
                <td className="px-4 py-3 text-sm text-gray-800">
                  {log.doc_id ? `#${log.doc_id}` : '-'}
                </td>
                <td className="px-4 py-3 text-sm text-gray-600">
                  {log.user_name || '-'}
                </td>
                <td className="px-4 py-3 text-sm">
                  {log.old_status && log.new_status && log.old_status !== log.new_status ? (
                    <span className="text-gray-600">
                      {log.old_status} → <b className="text-green-600">{log.new_status}</b>
                    </span>
                  ) : (
                    <span className="text-gray-400">无变化</span>
                  )}
                </td>
                <td className="px-4 py-3 text-sm text-gray-600 max-w-xs truncate">
                  {log.remark || '-'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="px-4 py-3 border-t border-gray-100 flex justify-end gap-2">
        <button
          onClick={() => setPage(Math.max(1, page - 1))}
          disabled={page <= 1}
          className="px-3 py-1 text-sm border border-gray-200 rounded hover:bg-gray-50 disabled:opacity-50"
        >
          上一页
        </button>
        <span className="px-3 py-1 text-sm text-gray-600">第 {page} 页</span>
        <button
          onClick={() => setPage(page + 1)}
          disabled={logs.length < 20}
          className="px-3 py-1 text-sm border border-gray-200 rounded hover:bg-gray-50 disabled:opacity-50"
        >
          下一页
        </button>
      </div>
    </div>
  );
}
