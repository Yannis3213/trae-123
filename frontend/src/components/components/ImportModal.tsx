import React, { useState, useCallback, useMemo, useEffect, useRef } from 'react';
import * as XLSX from 'xlsx';
import { decorationApi, type ImportResult } from '../api';

interface ImportModalProps {
  onClose: () => void;
  onImported: () => void;
  showToast: (type: 'success' | 'error' | 'info', message: string) => void;
}

type ImportMode = 'new' | 'overwrite' | 'skip_conflict';
type ViewMode = 'upload' | 'preview' | 'records';

interface ParsedRecord {
  order_no?: string;
  enterprise_name: string;
  park_name: string;
  building_no?: string;
  floor_no?: string;
  room_no?: string;
  decoration_area?: number;
  construction_type: string;
  applicant_name?: string;
  applicant_phone?: string;
  planned_start_date?: string;
  planned_end_date?: string;
  [key: string]: any;
}

const SAMPLE_DATA: ParsedRecord[] = [
  {
    order_no: 'ZX202606100',
    enterprise_name: '示例科技有限公司',
    park_name: '智慧产业园A区',
    building_no: 'A1栋',
    floor_no: '4层',
    room_no: '401-402',
    decoration_area: 320,
    construction_type: '办公室装修',
    applicant_name: '王经理',
    applicant_phone: '13800138888',
    planned_start_date: '2026-07-01',
    planned_end_date: '2026-08-30',
  },
  {
    enterprise_name: '示例贸易公司',
    park_name: '智慧产业园B区',
    building_no: 'B1栋',
    floor_no: '2层',
    room_no: '205',
    decoration_area: 180,
    construction_type: '店铺装修',
    applicant_name: '李总',
    applicant_phone: '13900139999',
  },
];

const MODE_OPTIONS: { value: ImportMode; label: string; desc: string }[] = [
  { value: 'new', label: '仅新增', desc: '已存在的施工单号将标为冲突，不执行任何操作' },
  { value: 'overwrite', label: '存在则覆盖', desc: '已存在的施工单号将覆盖原有信息，保留原ID和历史记录' },
  { value: 'skip_conflict', label: '冲突自动跳过', desc: '遇到已存在的施工单号，自动跳过不报错' },
];

const RESULT_BADGE: Record<string, string> = {
  new: 'badge-new',
  overwrite: 'badge-overwrite',
  conflict: 'badge-conflict',
  failed: 'badge-failed',
  skipped: 'badge-pending',
};

const RESULT_LABEL: Record<string, string> = {
  new: '新增',
  overwrite: '覆盖',
  conflict: '冲突',
  failed: '失败',
  skipped: '跳过',
};

function ResultBadge({ result }: { result: string }) {
  return (
    <span className={`badge ${RESULT_BADGE[result] || 'badge-pending'}`}>
      {RESULT_LABEL[result] || result}
    </span>
  );
}

export default function ImportModal({ onClose, onImported, showToast }: ImportModalProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('upload');
  const [fileName, setFileName] = useState('');
  const [rawRecords, setRawRecords] = useState<ParsedRecord[]>([]);
  const [importMode, setImportMode] = useState<ImportMode>('new');
  const [previewResults, setPreviewResults] = useState<ImportResult[]>([]);
  const [previewSummary, setPreviewSummary] = useState<any>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [loadingExecute, setLoadingExecute] = useState(false);
  const [executeResult, setExecuteResult] = useState<any>(null);
  const [importRecords, setImportRecords] = useState<any[]>([]);
  const [selectedImportRecord, setSelectedImportRecord] = useState<any>(null);
  const [loadingRetry, setLoadingRetry] = useState<number | null>(null);
  const [loadHistoryLoading, setLoadHistoryLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = useCallback((file: File) => {
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const json = XLSX.utils.sheet_to_json(worksheet, { defval: '' });

        const parsed: ParsedRecord[] = json.map((row: any) => ({
          order_no: row['施工单号'] || row['order_no'] || row['orderNo'] || undefined,
          enterprise_name: String(row['企业名称'] || row['enterprise_name'] || row['enterpriseName'] || ''),
          park_name: String(row['园区名称'] || row['park_name'] || row['parkName'] || ''),
          building_no: row['楼栋号'] || row['building_no'] || row['buildingNo'] || undefined,
          floor_no: row['楼层号'] || row['floor_no'] || row['floorNo'] || undefined,
          room_no: row['房间号'] || row['room_no'] || row['roomNo'] || undefined,
          decoration_area: parseFloat(row['装修面积'] || row['decoration_area'] || row['decorationArea']) || undefined,
          construction_type: String(row['施工类型'] || row['construction_type'] || row['constructionType'] || ''),
          applicant_name: row['申请人'] || row['applicant_name'] || row['applicantName'] || undefined,
          applicant_phone: row['申请人电话'] || row['applicant_phone'] || row['applicantPhone'] || undefined,
          planned_start_date: row['计划开工'] || row['planned_start_date'] ? (row['计划开工'] || row['planned_start_date']) : undefined,
          planned_end_date: row['计划竣工'] || row['planned_end_date'] ? (row['计划竣工'] || row['planned_end_date']) : undefined,
        }));

        setRawRecords(parsed);
        showToast('success', `解析成功，共 ${parsed.length} 条数据`);
      } catch (err: any) {
        showToast('error', `文件解析失败：${err.message}`);
        setFileName('');
      }
    };
    reader.readAsArrayBuffer(file);
  }, [showToast]);

  const handleDownloadTemplate = () => {
    const worksheet = XLSX.utils.json_to_sheet(SAMPLE_DATA.map(r => ({
      '施工单号': r.order_no || '(可选，留空自动生成)',
      '企业名称*': r.enterprise_name,
      '园区名称*': r.park_name,
      '楼栋号': r.building_no,
      '楼层号': r.floor_no,
      '房间号': r.room_no,
      '装修面积(㎡)': r.decoration_area,
      '施工类型*': r.construction_type,
      '申请人': r.applicant_name,
      '申请人电话': r.applicant_phone,
      '计划开工': r.planned_start_date,
      '计划竣工': r.planned_end_date,
    })));
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, '装修施工单导入模板');
    XLSX.writeFile(workbook, '装修施工单导入模板.xlsx');
    showToast('info', '模板下载成功，带*号为必填字段');
  };

  const handlePreview = useCallback(async () => {
    if (rawRecords.length === 0) {
      showToast('error', '请先上传数据文件');
      return;
    }
    setLoadingPreview(true);
    try {
      const res = await decorationApi.previewImport({ records: rawRecords, import_type: importMode });
      if (res.code === 200 && res.data) {
        setPreviewResults(res.data.preview_results);
        setPreviewSummary(res.data.summary);
        setViewMode('preview');
      }
    } catch (err: any) {
      showToast('error', err.response?.data?.message || '预览失败');
    } finally {
      setLoadingPreview(false);
    }
  }, [rawRecords, importMode, showToast]);

  const handleExecute = useCallback(async () => {
    setLoadingExecute(true);
    try {
      const res = await decorationApi.executeImport({
        records: rawRecords,
        import_type: importMode,
        file_name: fileName,
        import_details: previewResults,
      });
      if (res.code === 200 && res.data) {
        setExecuteResult(res.data);
        showToast(res.data.status === 'failed' ? 'error' : res.data.status === 'partial_failed' ? 'warning' : 'success', res.message || '导入完成');
        onImported();
      }
    } catch (err: any) {
      showToast('error', err.response?.data?.message || '导入执行失败');
    } finally {
      setLoadingExecute(false);
    }
  }, [rawRecords, importMode, fileName, previewResults, showToast, onImported]);

  const loadHistory = useCallback(async () => {
    setLoadHistoryLoading(true);
    try {
      const res = await decorationApi.listImportRecords({ page: 1, page_size: 100 });
      if (res.code === 200 && res.data) {
        setImportRecords(res.data.list);
        setViewMode('records');
      }
    } catch (err) {
      showToast('error', '加载历史记录失败');
    } finally {
      setLoadHistoryLoading(false);
    }
  }, [showToast]);

  const loadImportDetails = useCallback(async (recordId: number) => {
    try {
      const res = await decorationApi.getImportRecordDetails(recordId);
      if (res.code === 200 && res.data) {
        setSelectedImportRecord(res.data);
      }
    } catch (err) {
      showToast('error', '加载导入详情失败');
    }
  }, [showToast]);

  const handleRetry = useCallback(async (detailId: number, import_type: ImportMode = 'overwrite') => {
    setLoadingRetry(detailId);
    try {
      const res = await decorationApi.retryImport(detailId, import_type);
      if (res.code === 200 && res.data) {
        showToast(res.data.result === 'failed' || res.data.result === 'conflict' ? 'error' : 'success', res.message || '重试完成');
        if (selectedImportRecord) {
          await loadImportDetails(selectedImportRecord.id);
        }
        onImported();
      }
    } catch (err: any) {
      showToast('error', err.response?.data?.message || '重试失败');
    } finally {
      setLoadingRetry(null);
    }
  }, [selectedImportRecord, loadImportDetails, showToast, onImported]);

  const resetForm = () => {
    setFileName('');
    setRawRecords([]);
    setPreviewResults([]);
    setPreviewSummary(null);
    setExecuteResult(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const viewTabs = useMemo(() => ([
    { key: 'upload' as const, label: '📤 上传数据', },
    { key: 'records' as const, label: `📋 历史记录 (${importRecords.length})` },
  ]), [importRecords.length]);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" style={{ maxWidth: 1100 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <div className="modal-title">📥 批量导入装修施工单</div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
              支持 Excel (.xlsx/.xls)、CSV，自动区分新增、覆盖、冲突，失败记录可持久重试
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button className="btn btn-sm" onClick={handleDownloadTemplate}>📄 下载模板</button>
            <button className="modal-close" onClick={onClose}>×</button>
          </div>
        </div>
        <div className="modal-body">
          <div className="tabs">
            {viewTabs.map(t => (
              <div
                key={t.key}
                className={`tab ${viewMode === t.key ? 'active' : ''}`}
                onClick={() => {
                  if (t.key === 'records') {
                    loadHistory();
                  } else {
                    setViewMode('upload');
                    setSelectedImportRecord(null);
                  }
                }}
              >
                {t.label}
              </div>
            ))}
          </div>

          {viewMode === 'upload' && !previewResults.length && !executeResult && (
            <div>
              <div
                style={{
                  border: '2px dashed var(--border)',
                  borderRadius: 12,
                  padding: 40,
                  textAlign: 'center',
                  marginBottom: 20,
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                  background: rawRecords.length ? '#f0fdf4' : '#f8fafc',
                }}
                onClick={() => fileInputRef.current?.click()}
                onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'var(--primary)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border)'; }}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleFileUpload(file);
                  }}
                />
                <div style={{ fontSize: 48, marginBottom: 12, opacity: 0.4 }}>{rawRecords.length ? '✅' : '📂'}</div>
                {rawRecords.length ? (
                  <>
                    <div style={{ fontWeight: 600, fontSize: 16, marginBottom: 4, color: 'var(--success)' }}>文件已就绪</div>
                    <div style={{ color: 'var(--text-secondary)', fontSize: 13 }}>
                      {fileName} · 共 <strong style={{ color: 'var(--success)' }}>{rawRecords.length}</strong> 条数据
                    </div>
                    <button
                      className="btn btn-sm"
                      style={{ marginTop: 12 }}
                      onClick={(e) => { e.stopPropagation(); resetForm(); }}
                    >
                      🔄 重新选择
                    </button>
                  </>
                ) : (
                  <>
                    <div style={{ fontWeight: 600, fontSize: 16, marginBottom: 4 }}>点击选择文件或拖拽到此区域</div>
                    <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>支持 .xlsx / .xls / .csv 格式，建议先下载模板</div>
                  </>
                )}
              </div>

              <div className="detail-section-title">⚙️ 导入模式</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, marginBottom: 20 }}>
                {MODE_OPTIONS.map(opt => (
                  <div
                    key={opt.value}
                    style={{
                      padding: 14,
                      border: `2px solid ${importMode === opt.value ? 'var(--primary)' : 'var(--border)'}`,
                      borderRadius: 8,
                      cursor: 'pointer',
                      background: importMode === opt.value ? '#eff6ff' : 'white',
                      transition: 'all 0.2s',
                    }}
                    onClick={() => setImportMode(opt.value)}
                  >
                    <div style={{ fontWeight: 600, color: importMode === opt.value ? 'var(--primary)' : 'var(--text)', marginBottom: 4 }}>
                      {importMode === opt.value && '✓ '}{opt.label}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{opt.desc}</div>
                  </div>
                ))}
              </div>

              {rawRecords.length > 0 && (
                <div className="detail-section">
                  <div className="detail-section-title">👀 数据预览（前 {Math.min(rawRecords.length, 5)} 条，共 {rawRecords.length} 条）</div>
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ fontSize: 12 }}>
                      <thead>
                        <tr>
                          <th>序号</th>
                          <th>施工单号</th>
                          <th>企业名称*</th>
                          <th>园区名称*</th>
                          <th>楼栋</th>
                          <th>施工类型*</th>
                          <th>面积</th>
                          <th>申请人</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rawRecords.slice(0, 5).map((r, idx) => (
                          <tr key={idx}>
                            <td>{idx + 1}</td>
                            <td style={{ fontFamily: 'monospace' }}>{r.order_no || '<自动生成>'}</td>
                            <td>{r.enterprise_name || <span style={{ color: 'var(--danger)' }}>缺失</span>}</td>
                            <td>{r.park_name || <span style={{ color: 'var(--danger)' }}>缺失</span>}</td>
                            <td>{r.building_no} {r.floor_no} {r.room_no}</td>
                            <td>{r.construction_type || <span style={{ color: 'var(--danger)' }}>缺失</span>}</td>
                            <td>{r.decoration_area ? `${r.decoration_area}㎡` : '-'}</td>
                            <td>{r.applicant_name || '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {viewMode === 'upload' && previewResults.length > 0 && !executeResult && (
            <div>
              <div className="alert alert-info">
                📊 预览分析完成，共 {previewSummary.total} 条数据。请确认结果后执行导入，<strong>施工单号冲突的记录请手动决定处理方式</strong>。
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 12, marginBottom: 20 }}>
                <div style={{ padding: 14, background: '#eff6ff', borderRadius: 8, textAlign: 'center' }}>
                  <div style={{ fontSize: 24, fontWeight: 700, color: '#1d4ed8' }}>{previewSummary.total}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>总条数</div>
                </div>
                <div style={{ padding: 14, background: '#dcfce7', borderRadius: 8, textAlign: 'center' }}>
                  <div style={{ fontSize: 24, fontWeight: 700, color: '#166534' }}>{previewSummary.new}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>将新增</div>
                </div>
                <div style={{ padding: 14, background: '#fef3c7', borderRadius: 8, textAlign: 'center' }}>
                  <div style={{ fontSize: 24, fontWeight: 700, color: '#92400e' }}>{previewSummary.overwrite}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>将覆盖</div>
                </div>
                <div style={{ padding: 14, background: '#fee2e2', borderRadius: 8, textAlign: 'center' }}>
                  <div style={{ fontSize: 24, fontWeight: 700, color: '#991b1b' }}>{previewSummary.conflict}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>冲突</div>
                </div>
                <div style={{ padding: 14, background: '#fef2f2', borderRadius: 8, textAlign: 'center' }}>
                  <div style={{ fontSize: 24, fontWeight: 700, color: '#b91c1c' }}>{previewSummary.failed}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>校验失败</div>
                </div>
              </div>

              <div style={{ maxHeight: 400, overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 8 }}>
                <table style={{ fontSize: 12 }}>
                  <thead style={{ position: 'sticky', top: 0, zIndex: 1 }}>
                    <tr>
                      <th style={{ width: 60 }}>行号</th>
                      <th>施工单号</th>
                      <th>企业名称</th>
                      <th>园区</th>
                      <th>施工类型</th>
                      <th style={{ width: 100 }}>预计结果</th>
                      <th>说明</th>
                    </tr>
                  </thead>
                  <tbody>
                    {previewResults.map((r, idx) => (
                      <tr key={idx} style={{
                        background: r.result === 'failed' ? '#fef2f2' : r.result === 'conflict' ? '#fff7ed' : undefined
                      }}>
                        <td>{r.row_index}</td>
                        <td style={{ fontFamily: 'monospace' }}>{r.order_no}</td>
                        <td>{r.raw_data?.enterprise_name || '-'}</td>
                        <td>{r.raw_data?.park_name || '-'}</td>
                        <td>{r.raw_data?.construction_type || '-'}</td>
                        <td><ResultBadge result={r.result} /></td>
                        <td style={{ color: r.error_message ? 'var(--danger)' : 'var(--text-secondary)', fontSize: 12 }}>
                          {r.error_message || '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button
                  className="btn"
                  onClick={() => {
                    setPreviewResults([]);
                    setPreviewSummary(null);
                  }}
                >
                  ← 返回修改
                </button>
              </div>
            </div>
          )}

          {executeResult && (
            <div>
              <div className={`alert ${executeResult.status === 'failed' ? 'alert-danger' : executeResult.status === 'partial_failed' ? 'alert-warning' : 'alert-success'}`}>
                🎉 导入完成！批次号：<strong style={{ fontFamily: 'monospace' }}>{executeResult.batch_no}</strong>
                {' · '}
                状态：<strong>{
                  executeResult.status === 'completed' ? '全部成功' :
                  executeResult.status === 'partial_failed' ? '部分成功' : '全部失败'
                }</strong>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 12, marginBottom: 20 }}>
                <div style={{ padding: 12, background: '#f8fafc', borderRadius: 8, textAlign: 'center' }}>
                  <div style={{ fontSize: 20, fontWeight: 700 }}>{executeResult.summary.total}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>总数</div>
                </div>
                <div style={{ padding: 12, background: '#dcfce7', borderRadius: 8, textAlign: 'center' }}>
                  <div style={{ fontSize: 20, fontWeight: 700, color: '#166534' }}>{executeResult.summary.success}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>成功</div>
                </div>
                <div style={{ padding: 12, background: '#eff6ff', borderRadius: 8, textAlign: 'center' }}>
                  <div style={{ fontSize: 20, fontWeight: 700, color: '#1d4ed8' }}>{executeResult.summary.new}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>新增</div>
                </div>
                <div style={{ padding: 12, background: '#fef3c7', borderRadius: 8, textAlign: 'center' }}>
                  <div style={{ fontSize: 20, fontWeight: 700, color: '#92400e' }}>{executeResult.summary.overwrite}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>覆盖</div>
                </div>
                <div style={{ padding: 12, background: '#fed7aa', borderRadius: 8, textAlign: 'center' }}>
                  <div style={{ fontSize: 20, fontWeight: 700, color: '#9a3412' }}>{executeResult.summary.conflict}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>冲突</div>
                </div>
                <div style={{ padding: 12, background: '#fecaca', borderRadius: 8, textAlign: 'center' }}>
                  <div style={{ fontSize: 20, fontWeight: 700, color: '#991b1b' }}>{executeResult.summary.failed}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>失败</div>
                </div>
              </div>
              <div style={{ padding: 16, background: '#f8fafc', borderRadius: 8 }}>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 8 }}>
                  💡 <strong>提示：</strong>失败和冲突的记录已持久化保存到导入历史中，可到「历史记录」中针对单条数据进行重试操作。
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="btn btn-primary" onClick={() => {
                    setExecuteResult(null);
                    resetForm();
                  }}>
                    📤 继续导入
                  </button>
                  <button className="btn" onClick={() => loadHistory()}>
                    📋 查看历史记录并处理失败
                  </button>
                </div>
              </div>
            </div>
          )}

          {viewMode === 'records' && !selectedImportRecord && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                  {loadHistoryLoading ? '加载中...' : `共 ${importRecords.length} 条导入记录`}
                </div>
                <button className="btn btn-sm" onClick={loadHistory} disabled={loadHistoryLoading}>🔄 刷新</button>
              </div>
              {importRecords.length === 0 ? (
                <div className="empty-state">
                  <div className="empty-state-icon">📋</div>
                  <div>暂无导入记录</div>
                </div>
              ) : (
                <div style={{ maxHeight: 500, overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 8 }}>
                  <table style={{ fontSize: 12 }}>
                    <thead style={{ position: 'sticky', top: 0, zIndex: 1 }}>
                      <tr>
                        <th>批次号</th>
                        <th>文件名</th>
                        <th>模式</th>
                        <th>总数</th>
                        <th>成功</th>
                        <th>失败</th>
                        <th>冲突</th>
                        <th>状态</th>
                        <th>导入人</th>
                        <th>时间</th>
                        <th>操作</th>
                      </tr>
                    </thead>
                    <tbody>
                      {importRecords.map(rec => (
                        <tr key={rec.id} style={{ cursor: 'pointer' }} onClick={() => loadImportDetails(rec.id)}>
                          <td style={{ fontFamily: 'monospace', color: 'var(--primary)' }}>{rec.batch_no}</td>
                          <td>{rec.file_name}</td>
                          <td>
                            <span className={`badge ${rec.import_type === 'new' ? 'badge-new' : rec.import_type === 'overwrite' ? 'badge-overwrite' : 'badge-pending'}`}>
                              {rec.import_type === 'new' ? '仅新增' : rec.import_type === 'overwrite' ? '覆盖' : '跳过冲突'}
                            </span>
                          </td>
                          <td>{rec.total_count}</td>
                          <td style={{ color: 'var(--success)', fontWeight: 600 }}>{rec.success_count}</td>
                          <td style={{ color: rec.fail_count ? 'var(--danger)' : undefined, fontWeight: rec.fail_count ? 600 : undefined }}>
                            {rec.fail_count}
                          </td>
                          <td style={{ color: rec.conflict_count ? 'var(--warning)' : undefined }}>{rec.conflict_count}</td>
                          <td>
                            <span className={`badge ${rec.status === 'completed' ? 'badge-passed' : rec.status === 'partial_failed' ? 'badge-supplement' : 'badge-failed'}`}>
                              {rec.status === 'completed' ? '成功' : rec.status === 'partial_failed' ? '部分失败' : rec.status === 'failed' ? '失败' : '处理中'}
                            </span>
                          </td>
                          <td>{rec.imported_by_name}</td>
                          <td style={{ fontSize: 11, color: 'var(--text-muted)' }}>{rec.created_at}</td>
                          <td>
                            <button
                              className="btn btn-sm"
                              onClick={(e) => { e.stopPropagation(); loadImportDetails(rec.id); }}
                            >
                              查看明细
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {viewMode === 'records' && selectedImportRecord && (
            <div>
              <button
                className="btn btn-sm"
                style={{ marginBottom: 12 }}
                onClick={() => setSelectedImportRecord(null)}
              >
                ← 返回导入记录列表
              </button>
              <div className="card" style={{ padding: 14, marginBottom: 16 }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 }}>
                  <div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>批次号</div>
                    <div style={{ fontFamily: 'monospace', fontWeight: 600 }}>{selectedImportRecord.batch_no}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>文件名</div>
                    <div style={{ fontWeight: 500 }}>{selectedImportRecord.file_name}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>导入人</div>
                    <div>{selectedImportRecord.imported_by_name}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>导入时间</div>
                    <div style={{ fontSize: 12 }}>{selectedImportRecord.created_at}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>总数/成功/失败/冲突</div>
                    <div style={{ fontWeight: 600 }}>
                      {selectedImportRecord.total_count} /
                      <span style={{ color: 'var(--success)', marginLeft: 4 }}>{selectedImportRecord.success_count}</span> /
                      <span style={{ color: 'var(--danger)', marginLeft: 4 }}>{selectedImportRecord.fail_count}</span> /
                      <span style={{ color: 'var(--warning)', marginLeft: 4 }}>{selectedImportRecord.conflict_count}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 8 }}>
                明细（{selectedImportRecord.details?.length || 0} 条）
                <span style={{ marginLeft: 12, fontSize: 12 }}>
                  💡 对「失败」或「冲突」的记录可以单独重试，重试次数不会丢失
                </span>
              </div>
              <div style={{ maxHeight: 450, overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 8 }}>
                <table style={{ fontSize: 12 }}>
                  <thead style={{ position: 'sticky', top: 0, zIndex: 1 }}>
                    <tr>
                      <th style={{ width: 50 }}>行</th>
                      <th>施工单号</th>
                      <th>企业名称</th>
                      <th>园区</th>
                      <th>结果</th>
                      <th>重试</th>
                      <th style={{ width: 200 }}>错误信息</th>
                      <th style={{ width: 200 }}>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedImportRecord.details?.map((d: any) => {
                      const canRetry = d.result === 'failed' || d.result === 'conflict';
                      return (
                        <tr key={d.id} style={{ background: canRetry ? '#fff7ed' : undefined }}>
                          <td>{d.row_index}</td>
                          <td style={{ fontFamily: 'monospace' }}>{d.order_no}</td>
                          <td>{d.raw_data?.enterprise_name || '-'}</td>
                          <td>{d.raw_data?.park_name || '-'}</td>
                          <td><ResultBadge result={d.result} /></td>
                          <td>
                            {d.retry_count > 0 && (
                              <span title={`上次重试：${d.last_retry_at}`}>
                                🔁 {d.retry_count}
                              </span>
                            )}
                          </td>
                          <td style={{ color: 'var(--danger)', fontSize: 11 }}>{d.error_message || '-'}</td>
                          <td>
                            {canRetry && (
                              <div style={{ display: 'flex', gap: 4 }}>
                                <button
                                  className="btn btn-sm btn-primary"
                                  disabled={loadingRetry === d.id}
                                  onClick={() => handleRetry(d.id, d.result === 'conflict' ? 'overwrite' : 'new')}
                                  title={d.result === 'conflict' ? '覆盖模式重试' : '新增模式重试'}
                                >
                                  {loadingRetry === d.id ? '...' : '🔁 重试'}
                                </button>
                                {d.result === 'conflict' && (
                                  <button
                                    className="btn btn-sm"
                                    disabled={loadingRetry === d.id}
                                    onClick={() => handleRetry(d.id, 'new')}
                                    title="仅当单号已被删除时成功，否则仍为冲突"
                                  >
                                    新建重试
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
        <div className="modal-footer">
          <button className="btn" onClick={onClose} disabled={loadingExecute || loadingPreview}>
            关闭
          </button>
          {viewMode === 'upload' && !previewResults.length && !executeResult && rawRecords.length > 0 && (
            <button
              className="btn btn-primary"
              onClick={handlePreview}
              disabled={loadingPreview}
            >
              {loadingPreview ? '分析中...' : '🔍 分析并预览结果'}
            </button>
          )}
          {viewMode === 'upload' && previewResults.length > 0 && !executeResult && (
            <button
              className="btn btn-success"
              onClick={handleExecute}
              disabled={loadingExecute || previewSummary?.total === 0}
            >
              {loadingExecute ? '导入中...' : `✅ 确认导入 (${previewSummary?.new + previewSummary?.overwrite || 0}条将入库)`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
