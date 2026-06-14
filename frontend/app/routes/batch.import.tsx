import { useState, useRef, useEffect } from "react";
import { Link } from "@remix-run/react";
import clsx from "clsx";
import BatchResultModal from "~/components/BatchResultModal";
import RoleGate from "~/components/RoleGate";
import { api, formatDate, showToast } from "~/utils/api";
import type { BatchImportResultItem, ImportBatch } from "~/utils/types";

const parseRemark = (remark?: string) => {
  const result = { source: "-", duplicate: 0, conflict: 0, override: 0 };
  if (!remark) return result;
  const pairs = remark.split("|");
  pairs.forEach((p) => {
    const [k, v] = p.split(":");
    if (k === "来源") result.source = v || "-";
    if (k === "重复") result.duplicate = parseInt(v || "0", 10) || 0;
    if (k === "冲突") result.conflict = parseInt(v || "0", 10) || 0;
    if (k === "覆盖") result.override = parseInt(v || "0", 10) || 0;
  });
  return result;
};

export default function BatchImportPage() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [source, setSource] = useState("");
  const [override, setOverride] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<BatchImportResultItem[]>([]);
  const [showResult, setShowResult] = useState(false);
  const [history, setHistory] = useState<ImportBatch[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [expandedBatchId, setExpandedBatchId] = useState<number | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailRecords, setDetailRecords] = useState<any[]>([]);

  const toggleExpand = async (batchId: number) => {
    if (expandedBatchId === batchId) {
      setExpandedBatchId(null);
      setDetailRecords([]);
      return;
    }
    setExpandedBatchId(batchId);
    setDetailLoading(true);
    try {
      const res = await api.getImportBatch(batchId);
      setDetailRecords(res.records || []);
    } catch (e: any) {
      showToast(e.message || "加载明细失败", "error");
      setDetailRecords([]);
    } finally {
      setDetailLoading(false);
    }
  };

  useEffect(() => {
    fetchHistory();
  }, []);

  const fetchHistory = async () => {
    setHistoryLoading(true);
    try {
      const res = await api.getImportBatches();
      setHistory(res.items || []);
    } catch (e: any) {
      showToast(e.message || "加载历史失败", "error");
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) {
      if (!f.name.endsWith(".csv")) {
        showToast("请上传 CSV 文件", "error");
        return;
      }
      setFile(f);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files?.[0];
    if (f && f.name.endsWith(".csv")) {
      setFile(f);
    } else if (f) {
      showToast("请上传 CSV 文件", "error");
    }
  };

  const handleImport = async () => {
    if (!file) {
      showToast("请选择 CSV 文件", "error");
      return;
    }
    if (!source.trim()) {
      showToast("请输入来源", "error");
      return;
    }
    setImporting(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("source", source.trim());
      formData.append("override", String(override));
      const res = await api.batchImport(formData);
      setResult(res.results || []);
      setShowResult(true);
      const successCount = res.successCount || 0;
      const failCount = res.failCount || 0;
      if (failCount === 0) {
        showToast(`导入成功，共 ${successCount} 条记录`, "success");
      } else if (successCount === 0) {
        showToast(`导入失败，共 ${failCount} 条记录`, "error");
      } else {
        showToast(`部分成功：成功${successCount}条，失败${failCount}条`, "info");
      }
      fetchHistory();
      setFile(null);
      setSource("");
      setOverride(false);
      if (fileRef.current) fileRef.current.value = "";
    } catch (e: any) {
      showToast(e.message || "导入失败", "error");
    } finally {
      setImporting(false);
    }
  };

  const downloadTemplate = () => {
    const headers = ["record_no", "animal_type", "ear_tag", "vaccine_name", "inoculate_date", "inoculator", "batch_no", "next_date", "plan_no"];
    const sample = ["IMM-2024-00101", "猪", "ET100001", "口蹄疫疫苗", "2024-01-15", "张三", "BATCH-2024-001", "2024-07-15", "PLAN-2024-001"];
    const csv = [headers.join(","), sample.join(",")].join("\n");
    const blob = new Blob([`\ufeff${csv}`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "immune_records_template.csv";
    a.click();
    URL.revokeObjectURL(url);
    showToast("模板下载成功", "success");
  };

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="mb-6">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-blue-600 mb-3">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          返回工作台
        </Link>
        <h1 className="text-2xl font-bold text-gray-800 mb-1">批量导入免疫记录</h1>
        <p className="text-sm text-gray-500">支持 CSV 格式文件批量导入</p>
      </div>

      <RoleGate role={["vet", "manager"]}>
        <div className="grid lg:grid-cols-2 gap-6 mb-6">
          <div className="card p-6">
            <h2 className="text-lg font-semibold text-gray-800 mb-4">上传文件</h2>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
              onClick={() => fileRef.current?.click()}
              className={clsx(
                "border-2 border-dashed rounded-xl p-10 text-center cursor-pointer transition-all",
                dragOver
                  ? "border-blue-500 bg-blue-50"
                  : file
                  ? "border-green-300 bg-green-50"
                  : "border-gray-300 hover:border-blue-400 hover:bg-gray-50"
              )}
            >
              <input
                ref={fileRef}
                type="file"
                accept=".csv"
                onChange={handleFileChange}
                className="hidden"
              />
              {file ? (
                <div>
                  <div className="w-14 h-14 mx-auto mb-3 rounded-xl bg-green-100 flex items-center justify-center">
                    <svg className="w-7 h-7 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                  <p className="font-medium text-gray-800">{file.name}</p>
                  <p className="text-sm text-gray-500 mt-1">
                    {(file.size / 1024).toFixed(1)} KB · 点击重新选择
                  </p>
                </div>
              ) : (
                <div>
                  <div className="w-14 h-14 mx-auto mb-3 rounded-xl bg-gray-100 flex items-center justify-center">
                    <svg className="w-7 h-7 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                    </svg>
                  </div>
                  <p className="font-medium text-gray-700">点击或拖拽上传 CSV 文件</p>
                  <p className="text-sm text-gray-400 mt-1">仅支持 .csv 格式</p>
                </div>
              )}
            </div>

            <div className="mt-5 space-y-4">
              <div>
                <label className="label">数据来源 <span className="text-red-500">*</span></label>
                <input
                  type="text"
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                  placeholder="如：2024年Q1口蹄疫集中免疫"
                  className="input-field"
                />
              </div>

              <label className="flex items-start gap-2 cursor-pointer p-3 rounded-lg hover:bg-gray-50 transition-colors">
                <input
                  type="checkbox"
                  checked={override}
                  onChange={(e) => setOverride(e.target.checked)}
                  className="checkbox-custom mt-0.5"
                />
                <div>
                  <p className="text-sm font-medium text-gray-800">覆盖已存在的记录</p>
                  <p className="text-xs text-gray-500 mt-0.5">
                    勾选后，当记录编号已存在时将覆盖原有数据
                  </p>
                </div>
              </label>
            </div>

            <div className="mt-6 flex items-center gap-3">
              <button
                onClick={handleImport}
                disabled={!file || !source.trim() || importing}
                className={clsx(
                  "btn flex-1 py-2.5",
                  file && source.trim() ? "btn-primary" : "btn-secondary"
                )}
              >
                {importing ? (
                  <span className="inline-flex items-center gap-2">
                    <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                    </svg>
                    导入中...
                  </span>
                ) : (
                  "开始导入"
                )}
              </button>
              <button onClick={downloadTemplate} className="btn btn-secondary">
                下载模板
              </button>
            </div>
          </div>

          <div className="card p-6">
            <h2 className="text-lg font-semibold text-gray-800 mb-4">导入说明</h2>
            <div className="space-y-3 text-sm text-gray-600">
              <StepItem num={1} title="下载模板" desc="点击「下载模板」获取标准 CSV 格式文件" />
              <StepItem num={2} title="填写数据" desc="按照模板填写记录" />
              <StepItem num={3} title="上传文件" desc="选择 CSV 文件并填写来源" />
              <StepItem num={4} title="执行导入" desc="点击开始导入，查看导入结果" />
            </div>
          </div>
        </div>
      </RoleGate>

      <div className="card">
        <div className="p-5 border-b border-gray-100">
          <h2 className="text-lg font-semibold text-gray-800">导入历史</h2>
        </div>
        <div className="overflow-auto">
          {historyLoading ? (
            <div className="p-12 text-center text-gray-400 text-sm">加载中...</div>
          ) : history.length === 0 ? (
            <div className="p-12 text-center text-gray-400 text-sm">暂无导入记录</div>
          ) : (
            <table className="w-full">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>
                  <th className="w-10 px-3 py-3"></th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">批次号</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">来源</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">文件名</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase text-center">总数</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase text-center">成功</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase text-center">失败</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase text-center">重复</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase text-center">冲突</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase text-center">覆盖</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase">时间</th>
                </tr>
              </thead>
              <tbody>
                {history.map((h) => {
                  const diff = parseRemark(h.remark);
                  const isExpanded = expandedBatchId === h.id;
                  return (
                    <>
                      <tr
                        key={h.id}
                        className={clsx(
                          "border-b border-gray-100 last:border-0 hover:bg-gray-50 cursor-pointer transition-colors",
                          isExpanded && "bg-blue-50/40"
                        )}
                        onClick={() => toggleExpand(h.id)}
                      >
                        <td className="px-3 py-3 w-10">
                          <svg
                            className={clsx(
                              "w-4 h-4 text-gray-400 transition-transform",
                              isExpanded && "rotate-90 text-blue-500"
                            )}
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                          >
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                          </svg>
                        </td>
                        <td className="px-4 py-3 text-sm font-mono text-gray-700">{h.batchNo}</td>
                        <td className="px-4 py-3 text-sm text-gray-700">{diff.source !== "-" ? diff.source : h.source || "-"}</td>
                        <td className="px-4 py-3 text-sm text-gray-700">{h.fileName || "-"}</td>
                        <td className="px-4 py-3 text-sm text-gray-700 text-center font-medium">{h.totalCount ?? "-"}</td>
                        <td className="px-4 py-3 text-sm text-green-600 text-center font-medium">{h.successCount ?? "-"}</td>
                        <td className="px-4 py-3 text-sm text-red-600 text-center font-medium">{h.failCount ?? "-"}</td>
                        <td className="px-4 py-3 text-sm text-center font-medium">
                          {diff.duplicate > 0 ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-orange-100 text-orange-700">
                              {diff.duplicate}
                            </span>
                          ) : (
                            <span className="text-gray-400">0</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-sm text-center font-medium">
                          {diff.conflict > 0 ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-700">
                              {diff.conflict}
                            </span>
                          ) : (
                            <span className="text-gray-400">0</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-sm text-center font-medium">
                          {diff.override > 0 ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-purple-100 text-purple-700">
                              {diff.override}
                            </span>
                          ) : (
                            <span className="text-gray-400">0</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-500">{formatDate(h.importedAt)}</td>
                      </tr>
                      {isExpanded && (
                        <tr key={`detail-${h.id}`} className="border-b border-gray-100 bg-gray-50/50">
                          <td colSpan={11} className="px-6 py-4">
                            <div className="mb-3 flex items-center justify-between">
                              <p className="text-sm font-medium text-gray-700">批次明细记录</p>
                              {detailLoading && <span className="text-xs text-gray-400">加载中...</span>}
                            </div>
                            {!detailLoading && detailRecords.length === 0 && (
                              <p className="text-sm text-gray-400 text-center py-4">暂无明细</p>
                            )}
                            {!detailLoading && detailRecords.length > 0 && (
                              <div className="border border-gray-200 rounded-lg overflow-hidden">
                                <table className="w-full text-sm">
                                  <thead className="bg-gray-100/80 border-b border-gray-200">
                                    <tr>
                                      <th className="px-3 py-2 text-left text-xs font-semibold text-gray-600 w-16">#</th>
                                      <th className="px-3 py-2 text-left text-xs font-semibold text-gray-600">记录编号</th>
                                      <th className="px-3 py-2 text-left text-xs font-semibold text-gray-600 w-20">状态</th>
                                      <th className="px-3 py-2 text-left text-xs font-semibold text-gray-600 w-32">差异标记</th>
                                      <th className="px-3 py-2 text-left text-xs font-semibold text-gray-600 w-36">留痕编号</th>
                                      <th className="px-3 py-2 text-left text-xs font-semibold text-gray-600">失败原因 / 消息</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {detailRecords.map((r, i) => (
                                      <tr
                                        key={r.id || i}
                                        className={clsx(
                                          "border-b border-gray-100 last:border-0 align-top",
                                          r.status !== "success" && "bg-red-50/30"
                                        )}
                                      >
                                        <td className="px-3 py-2 text-gray-500">{i + 1}</td>
                                        <td className="px-3 py-2 font-mono text-xs text-gray-700">{r.recordNo || r.record_no || "-"}</td>
                                        <td className="px-3 py-2">
                                          {r.status === "success" ? (
                                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] bg-green-100 text-green-700 border border-green-200">
                                              成功
                                            </span>
                                          ) : (
                                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] bg-red-100 text-red-700 border border-red-200">
                                              失败
                                            </span>
                                          )}
                                        </td>
                                        <td className="px-3 py-2">
                                          <div className="flex flex-wrap gap-1 min-h-[24px] items-center">
                                            {r.duplicateFlag || r.duplicate_flag ? (
                                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium border bg-orange-100 text-orange-700 border-orange-200">
                                                重复
                                              </span>
                                            ) : null}
                                            {r.conflictFlag || r.conflict_flag ? (
                                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium border bg-red-100 text-red-700 border-red-200">
                                                冲突
                                              </span>
                                            ) : null}
                                            {r.overrideFlag || r.override_flag ? (
                                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium border bg-purple-100 text-purple-700 border-purple-200">
                                                覆盖
                                              </span>
                                            ) : null}
                                            {!(r.duplicateFlag || r.duplicate_flag) && !(r.conflictFlag || r.conflict_flag) && !(r.overrideFlag || r.override_flag) && (
                                              <span className="text-xs text-gray-400">-</span>
                                            )}
                                          </div>
                                        </td>
                                        <td className="px-3 py-2">
                                          <div className="space-y-0.5">
                                            {r.processLogId || r.process_log_id ? (
                                              <p className="font-mono text-[11px] text-gray-700">
                                                <span className="text-gray-400">LOG#</span>{r.processLogId || r.process_log_id}
                                              </p>
                                            ) : (
                                              <p className="text-[11px] text-gray-400">LOG#-</p>
                                            )}
                                            {r.auditNoteId || r.audit_note_id ? (
                                              <p className="font-mono text-[11px] text-gray-700">
                                                <span className="text-gray-400">AUD#</span>{r.auditNoteId || r.audit_note_id}
                                              </p>
                                            ) : null}
                                          </div>
                                        </td>
                                        <td className="px-3 py-2">
                                          {r.errorMsg || r.error_msg ? (
                                            <p className="text-red-600 break-all whitespace-pre-line text-xs leading-relaxed">
                                              {r.errorMsg || r.error_msg}
                                            </p>
                                          ) : (
                                            <p className="text-green-700 text-xs">导入成功</p>
                                          )}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <BatchResultModal
        open={showResult}
        onClose={() => setShowResult(false)}
        title="批量导入结果"
        results={result}
      />
    </div>
  );
}

function StepItem({ num, title, desc }: { num: number; title: string; desc: string }) {
  return (
    <div className="flex items-start gap-3">
      <div className="w-6 h-6 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center text-xs font-bold flex-shrink-0 mt-0.5">
        {num}
      </div>
      <div>
        <p className="font-medium text-gray-800">{title}</p>
        <p className="text-xs text-gray-500 mt-0.5">{desc}</p>
      </div>
    </div>
  );
}
