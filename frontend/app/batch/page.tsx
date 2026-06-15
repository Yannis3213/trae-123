'use client';

import React, { useState, useEffect } from 'react';
import AppLayout from '../AppLayout';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { ImportBatch, ApiResponse, PaginationData, BatchItemResult, ImportRow } from '@/types';

const sampleBatchItems = [
  { merchant_name: '兴旺超市', business_license: '91110105MA99999001', merchant_type: '零售', legal_person: '王老板', contact_phone: '13900139001', address: '兴旺路1号', deadline: '2024-07-01' },
  { merchant_name: '福满楼餐厅', business_license: '91110105MA99999002', merchant_type: '餐饮', legal_person: '李大厨', contact_phone: '13900139002', address: '福气街8号', deadline: '2024-07-05' },
  { merchant_name: '康泰药店', business_license: '91110105MA99999003', merchant_type: '医药', legal_person: '张药师', contact_phone: '13900139003', address: '安康路12号', deadline: '2024-07-03' },
  { merchant_name: '快剪理发店', business_license: '91110105MA99999004', merchant_type: '服务', legal_person: '陈师傅', contact_phone: '13900139004', address: '快速路66号', deadline: '2024-07-10' },
  { merchant_name: '鑫盛五金店', merchant_type: '零售', legal_person: '赵经理', contact_phone: '13900139005', address: '鑫盛街33号', deadline: '2024-07-08' },
  { merchant_name: '', merchant_type: '零售', legal_person: '缺名老板' },
];

export default function BatchPage() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<'import' | 'list' | 'result'>('import');
  const [batches, setBatches] = useState<ImportBatch[]>([]);
  const [selectedBatch, setSelectedBatch] = useState<ImportBatch | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [batchName, setBatchName] = useState('');
  const [source, setSource] = useState('离线台账导入');
  const [importItems, setImportItems] = useState<ImportRow[]>(sampleBatchItems as ImportRow[]);
  const [importResult, setImportResult] = useState<{ batch: ImportBatch; items: BatchItemResult[] } | null>(null);
  const [allowOverride, setAllowOverride] = useState(false);

  const [auditNote, setAuditNote] = useState('');
  const [selectedFailIds, setSelectedFailIds] = useState<number[]>([]);

  useEffect(() => {
    loadBatches();
  }, []);

  const loadBatches = async () => {
    setLoading(true);
    try {
      const res = (await api.batch.listBatches({ per_page: 50 })) as ApiResponse<PaginationData<ImportBatch>>;
      if (res.success && res.data) {
        setBatches(res.data.items);
      }
    } finally {
      setLoading(false);
    }
  };

  const showMsg = (type: 'success' | 'error', text: string) => {
    setMessage({ type, text });
    setTimeout(() => setMessage(null), 3000);
  };

  const handleImport = async () => {
    if (importItems.length === 0) {
      showMsg('error', '请先添加导入数据');
      return;
    }
    setLoading(true);
    try {
      const res = (await api.batch.import({
        batch_name: batchName || `批量导入${new Date().toLocaleDateString()}`,
        source,
        items: importItems,
        allow_override: allowOverride,
      })) as ApiResponse<{ batch: ImportBatch; items: BatchItemResult[] }>;
      if (res.success && res.data) {
        setImportResult(res.data);
        setActiveTab('result');
        showMsg('success', res.message || '导入完成');
        loadBatches();
      } else {
        showMsg('error', res.error || '导入失败');
      }
    } catch {
      showMsg('error', '导入异常');
    } finally {
      setLoading(false);
    }
  };

  const handleViewBatch = async (id: number) => {
    const res = (await api.batch.getBatch(id)) as ApiResponse<ImportBatch>;
    if (res.success && res.data) {
      setSelectedBatch(res.data);
      setActiveTab('result');
      setSelectedFailIds([]);
    }
  };

  const handleRetry = async () => {
    if (!selectedBatch && !importResult) return;
    const batchId = selectedBatch?.id || importResult?.batch.id;
    if (!batchId) return;

    setLoading(true);
    try {
      const res = (await api.batch.retry(batchId, { item_ids: selectedFailIds.length > 0 ? selectedFailIds : undefined })) as ApiResponse<any>;
      if (res.success) {
        showMsg('success', res.message || '重试完成');
        handleViewBatch(batchId);
        loadBatches();
      } else {
        showMsg('error', res.error || '重试失败');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSetOverrideTarget = (rowIdx: number, filingId: number) => {
    const newItems: ImportRow[] = [...importItems];
    if (newItems[rowIdx]) {
      newItems[rowIdx] = { ...newItems[rowIdx], override_existing_id: filingId };
      setImportItems(newItems);
      showMsg('success', `已将第 ${rowIdx + 1} 行设为覆盖模式，目标备案单 ID: ${filingId}`);
    }
  };

  const handleAuditBatch = async () => {
    const batchId = selectedBatch?.id;
    if (!batchId) return;
    if (!auditNote.trim()) {
      showMsg('error', '请填写审计备注');
      return;
    }
    setLoading(true);
    try {
      const res = (await api.audit.auditBatch(batchId, { audit_note: auditNote })) as ApiResponse<any>;
      if (res.success) {
        showMsg('success', '审计完成');
        handleViewBatch(batchId);
        loadBatches();
        setAuditNote('');
      } else {
        showMsg('error', res.error || '审计失败');
      }
    } finally {
      setLoading(false);
    }
  };

  const currentBatch = selectedBatch || importResult?.batch;
  const currentItems = selectedBatch?.items || importResult?.items || [];
  const failItems = currentItems.filter(i => !i.success);

  return (
    <AppLayout>
      <h1 className="page-title">批量处理</h1>
      <p className="page-subtitle">批量导入商户备案单、查看导入结果、失败重试与批量审计</p>

      {message && <div className={`alert alert-${message.type}`}>{message.text}</div>}

      <div className="tabs">
        <button className={`tab ${activeTab === 'import' ? 'active' : ''}`} onClick={() => setActiveTab('import')}>
          📥 批量导入
        </button>
        <button className={`tab ${activeTab === 'list' ? 'active' : ''}`} onClick={() => setActiveTab('list')}>
          📋 批次列表 ({batches.length})
        </button>
        <button className={`tab ${activeTab === 'result' ? 'active' : ''}`} onClick={() => {
          if (!currentBatch) setActiveTab('list');
        }}>
          📊 导入结果
          {(importResult || selectedBatch) && (
            <span className="badge-count">{currentItems.length}</span>
          )}
        </button>
      </div>

      {activeTab === 'import' && (
        <div className="card">
          <h3 className="section-title">批量导入商户备案单</h3>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">批次名称</label>
              <input
                className="form-input"
                value={batchName}
                onChange={(e) => setBatchName(e.target.value)}
                placeholder="例如：6月第3批商户备案导入"
              />
            </div>
            <div className="form-group">
              <label className="form-label">数据来源</label>
              <input
                className="form-input"
                value={source}
                onChange={(e) => setSource(e.target.value)}
                placeholder="离线台账导入"
              />
            </div>
          </div>

          <div className="form-row" style={{ marginTop: 12 }}>
            {user?.role === 'leader' && (
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={allowOverride}
                  onChange={(e) => setAllowOverride(e.target.checked)}
                />
                <span style={{ fontSize: 13 }}>
                  <strong>允许覆盖线上已有数据</strong>（仅草稿/异常回传状态可覆盖，覆盖后自动写入审计记录，仅分管领导可用）
                </span>
              </label>
            )}
            {user?.role !== 'leader' && (
              <span style={{ fontSize: 12, color: 'var(--gray-400)' }}>
                💡 如需覆盖线上已有数据，请联系分管领导操作
              </span>
            )}
          </div>

          <div className="form-group">
            <label className="form-label">
              导入数据（模拟离线台账，共 {importItems.length} 条）
            </label>
            <div className="table-wrapper" style={{ maxHeight: 320, overflowY: 'auto' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th style={{ width: 40 }}>#</th>
                    <th>商户名称</th>
                    <th>统一社会信用代码</th>
                    <th>类型</th>
                    <th>法人</th>
                    <th>联系电话</th>
                    <th>地址</th>
                    {allowOverride && user?.role === 'leader' && <th style={{ width: 120 }}>覆盖目标ID</th>}
                  </tr>
                </thead>
                <tbody>
                  {importItems.map((item, idx) => (
                    <tr key={idx} style={{ background: !item.merchant_name ? '#fff7ed' : undefined }}>
                      <td>{idx + 1}</td>
                      <td>{item.merchant_name || <span style={{ color: 'var(--danger)' }}>（缺）</span>}</td>
                      <td>{item.business_license || '-'}</td>
                      <td>{item.merchant_type || '-'}</td>
                      <td>{item.legal_person || '-'}</td>
                      <td>{item.contact_phone || '-'}</td>
                      <td>{item.address || '-'}</td>
                      {allowOverride && user?.role === 'leader' && (
                        <td>
                          {item.override_existing_id ? (
                            <span style={{ color: 'var(--primary)', fontWeight: 600 }}>{item.override_existing_id}</span>
                          ) : (
                            <span style={{ color: 'var(--gray-400)' }}>-</span>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p style={{ fontSize: 12, color: 'var(--gray-400)', marginTop: 8 }}>
              * 第 6 条数据模拟缺少商户名称（必填），将导入失败；第 1~3 条有统一信用代码，第 5 条无统一代码
            </p>
          </div>

          <div style={{ display: 'flex', gap: 12 }}>
            <button className="btn btn-primary" onClick={handleImport} disabled={loading}>
              {loading ? '导入中...' : '开始批量导入'}
            </button>
            <button className="btn btn-secondary" onClick={() => setImportItems([...sampleBatchItems] as ImportRow[])}>
              重置示例数据
            </button>
          </div>
        </div>
      )}

      {activeTab === 'list' && (
        <div className="card">
          <h3 className="section-title">导入批次列表</h3>
          {loading && <div style={{ textAlign: 'center', padding: 20 }}>加载中...</div>}
          {!loading && batches.length === 0 && <div className="empty-state">暂无批次</div>}
          {batches.length > 0 && (
            <div className="table-wrapper">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>批次号</th>
                    <th>批次名称</th>
                    <th>来源</th>
                    <th>总数</th>
                    <th>成功</th>
                    <th>失败</th>
                    <th>状态</th>
                    <th>导入人</th>
                    <th>审计状态</th>
                    <th>导入时间</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {batches.map(b => (
                    <tr key={b.id}>
                      <td>
                        <a style={{ color: 'var(--primary)', cursor: 'pointer' }} onClick={() => handleViewBatch(b.id)}>
                          {b.batch_no}
                        </a>
                      </td>
                      <td>{b.batch_name}</td>
                      <td>{b.source}</td>
                      <td>{b.total_count}</td>
                      <td style={{ color: 'var(--success)' }}>{b.success_count}</td>
                      <td style={{ color: 'var(--danger)' }}>{b.fail_count}</td>
                      <td>
                        <span className={`status-badge ${
                          b.status === 'completed' ? 'status-sign_complete' :
                          b.status === 'partial' ? 'status-pending_sign' :
                          b.status === 'audited' ? 'status-reviewing' :
                          'status-draft'
                        }`}>
                          {b.status_name}
                        </span>
                      </td>
                      <td>{b.imported_by_name}</td>
                      <td>{b.audited ? '已审计' : '待审计'}</td>
                      <td>{b.created_at}</td>
                      <td>
                        <button className="action-link" onClick={() => handleViewBatch(b.id)}>查看详情</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeTab === 'result' && currentBatch && (
        <>
          <div className="card">
            <h3 className="section-title">
              批次：{currentBatch.batch_no} - {currentBatch.batch_name}
            </h3>
            <div className="stat-cards" style={{ gridTemplateColumns: 'repeat(4, 1fr)', marginBottom: 0 }}>
              <div className="stat-card">
                <div className="stat-label">总数</div>
                <div className="stat-value">{currentBatch.total_count}</div>
              </div>
              <div className="stat-card">
                <div className="stat-label">成功</div>
                <div className="stat-value" style={{ color: 'var(--success)' }}>{currentBatch.success_count}</div>
              </div>
              <div className="stat-card">
                <div className="stat-label">失败</div>
                <div className="stat-value" style={{ color: 'var(--danger)' }}>{currentBatch.fail_count}</div>
              </div>
              <div className="stat-card">
                <div className="stat-label">审计状态</div>
                <div className="stat-value" style={{ fontSize: 18 }}>
                  {currentBatch.audited ? '✅ 已审计' : '⏳ 待审计'}
                </div>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="toolbar">
              <h3 className="section-title" style={{ marginBottom: 0, border: 0, padding: 0 }}>逐条结果明细</h3>
              <div className="toolbar-right">
                {failItems.length > 0 && (
                  <>
                    <span style={{ fontSize: 13, color: 'var(--gray-600)' }}>
                      已选 {selectedFailIds.length}/{failItems.length} 条失败项
                    </span>
                    <button
                      className="btn btn-warning btn-sm"
                      onClick={handleRetry}
                      disabled={loading || user?.role !== 'community_worker'}
                    >
                      {loading ? '重试中...' : selectedFailIds.length > 0 ? '重试选中' : '重试全部失败'}
                    </button>
                  </>
                )}
                {!currentBatch.audited && user?.role === 'leader' && (
                  <>
                    <input
                      className="form-input"
                      style={{ width: 240 }}
                      placeholder="审计备注"
                      value={auditNote}
                      onChange={(e) => setAuditNote(e.target.value)}
                    />
                    <button className="btn btn-success btn-sm" onClick={handleAuditBatch} disabled={loading}>
                      执行批量审计
                    </button>
                  </>
                )}
              </div>
            </div>

            {currentItems.length === 0 ? (
              <div className="empty-state">暂无明细数据</div>
            ) : (
              currentItems.map((item) => (
                <div
                  key={item.id}
                  className={`batch-result-item ${item.success ? 'batch-result-success' : 'batch-result-fail'}`}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    {!item.success && (
                      <input
                        type="checkbox"
                        className="checkbox"
                        checked={selectedFailIds.includes(item.id)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedFailIds([...selectedFailIds, item.id]);
                          } else {
                            setSelectedFailIds(selectedFailIds.filter(i => i !== item.id));
                          }
                        }}
                      />
                    )}
                    <div>
                      <div style={{ fontWeight: 600 }}>
                        第 {item.row_index} 行：{item.merchant_name || '（无商户名）'}
                        {item.business_license && (
                          <span style={{ fontWeight: 400, fontSize: 12, color: 'var(--gray-500)', marginLeft: 8 }}>
                            统一信用代码：{item.business_license}
                          </span>
                        )}
                      </div>
                      {!item.success && (
                        <div style={{ fontSize: 13, marginTop: 4 }}>
                          <span style={{ color: 'var(--danger)' }}>
                            [{item.error_code_name || item.error_code}] {item.error_message}
                          </span>
                          {item.conflict_filing_no && (
                            <div style={{ marginTop: 4, fontSize: 12, color: 'var(--gray-500)' }}>
                              线上冲突备案单：{item.conflict_filing_no}（ID: {item.conflict_filing_id}，状态: {item.conflict_status}）
                              {user?.role === 'leader' && allowOverride && (
                                <button
                                  className="btn btn-primary btn-xs"
                                  style={{ marginLeft: 8 }}
                                  onClick={() => handleSetOverrideTarget(item.row_index - 1, item.conflict_filing_id!)}
                                >
                                  设为覆盖目标
                                </button>
                              )}
                            </div>
                          )}
                          {(item.retry_count || 0) > 0 && (
                            <span style={{ marginLeft: 12, color: 'var(--gray-500)' }}>
                              已重试 {item.retry_count} 次
                              {item.last_retry_at && `，最后重试：${item.last_retry_at}`}
                            </span>
                          )}
                        </div>
                      )}
                      {item.success && item.is_override && (
                        <div style={{ fontSize: 12, marginTop: 4, color: 'var(--warning)' }}>
                          ⚠️ 本行为覆盖导入，原备案单状态已被更新
                        </div>
                      )}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    {item.success ? (
                      <>
                        <span style={{ color: 'var(--success)', fontWeight: 600 }}>✅ 成功</span>
                        {item.filing_id && (
                          <Link href={`/filing/${item.filing_id}`} className="action-link">
                            查看备案单
                          </Link>
                        )}
                      </>
                    ) : (
                      <span style={{ color: 'var(--danger)', fontWeight: 600 }}>❌ 失败</span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          {currentBatch.audit_note && (
            <div className="card">
              <h3 className="section-title">审计记录</h3>
              <div style={{ padding: 12, background: 'var(--gray-50)', borderRadius: 6 }}>
                <div style={{ fontSize: 13, color: 'var(--gray-500)', marginBottom: 4 }}>
                  审计时间：{currentBatch.audited_at}
                </div>
                <div>{currentBatch.audit_note}</div>
              </div>
            </div>
          )}
        </>
      )}

      {activeTab === 'result' && !currentBatch && (
        <div className="empty-state">
          <p>暂无导入结果，请到 <a onClick={() => setActiveTab('import')} style={{ color: 'var(--primary)', cursor: 'pointer' }}>批量导入</a> 或 <a onClick={() => setActiveTab('list')} style={{ color: 'var(--primary)', cursor: 'pointer' }}>批次列表</a> 查看。</p>
        </div>
      )}
    </AppLayout>
  );
}
