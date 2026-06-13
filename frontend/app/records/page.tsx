"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import AppLayout from "@/components/AppLayout";
import { useAuth } from "@/lib/auth-context";
import {
  getRecords,
  getStatistics,
  exportRecords,
  batchSubmit,
} from "@/lib/api";
import {
  MedicalRecordBase,
  Statistics,
  STATUS_LABELS,
  STATUS_COLORS,
  WARN_LEVEL_LABELS,
  WARN_LEVEL_COLORS,
  PaginatedResponse,
  BatchOperationResult,
} from "@/types";
import dayjs from "dayjs";

export default function RecordsPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [records, setRecords] = useState<MedicalRecordBase[]>([]);
  const [statistics, setStatistics] = useState<Statistics | null>(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [total, setTotal] = useState(0);
  const [groups, setGroups] = useState<Record<string, number>>({});

  const [statusFilter, setStatusFilter] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("");
  const [warnLevelFilter, setWarnLevelFilter] = useState("");
  const [keyword, setKeyword] = useState("");
  const [activeTab, setActiveTab] = useState("all");

  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [showBatchResult, setShowBatchResult] = useState(false);
  const [batchResults, setBatchResults] = useState<BatchOperationResult[]>([]);
  const [batchType, setBatchType] = useState("");

  const fetchRecords = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      let status = statusFilter;
      if (activeTab === "pending_submit") {
        status = "";
      } else if (activeTab === "rejected") {
        status = "";
      } else if (activeTab === "resubmitted") {
        status = "";
      }

      const data = (await getRecords({
        page,
        page_size: pageSize,
        status,
        department: departmentFilter,
        warn_level: warnLevelFilter,
        keyword,
        group_by: "submit_status",
      })) as PaginatedResponse;

      let filteredItems = data.items;
      if (activeTab === "pending_submit") {
        filteredItems = data.items.filter((r) =>
          ["DRAFT", "QC_REJECTED", "RECTIFICATION_REJECTED"].includes(r.status)
        );
      } else if (activeTab === "rejected") {
        filteredItems = data.items.filter((r) =>
          ["QC_REJECTED", "RECTIFICATION_REJECTED"].includes(r.status)
        );
      } else if (activeTab === "resubmitted") {
        filteredItems = data.items.filter((r) => r.reject_count > 0);
      }

      setRecords(filteredItems);
      setTotal(data.total);
      setGroups(data.groups || {});
    } catch (err: any) {
      alert(err.message || "获取列表失败");
    } finally {
      setLoading(false);
    }
  }, [user, page, pageSize, statusFilter, departmentFilter, warnLevelFilter, keyword, activeTab]);

  const fetchStatistics = useCallback(async () => {
    if (!user) return;
    try {
      const data = await getStatistics();
      setStatistics(data as Statistics);
    } catch (err) {
      console.error("获取统计失败", err);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      fetchRecords();
      fetchStatistics();
    }
  }, [user, fetchRecords, fetchStatistics]);

  const handleSearch = () => {
    setPage(1);
    fetchRecords();
  };

  const handleReset = () => {
    setStatusFilter("");
    setDepartmentFilter("");
    setWarnLevelFilter("");
    setKeyword("");
    setActiveTab("all");
    setPage(1);
  };

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedIds(records.map((r) => r.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelectOne = (id: number, checked: boolean) => {
    if (checked) {
      setSelectedIds([...selectedIds, id]);
    } else {
      setSelectedIds(selectedIds.filter((i) => i !== id));
    }
  };

  const handleBatchSubmit = async () => {
    if (selectedIds.length === 0) {
      alert("请先选择要提交的病历");
      return;
    }
    if (!confirm(`确定要提交 ${selectedIds.length} 份病历质控吗？`)) {
      return;
    }
    try {
      const results = await batchSubmit(selectedIds);
      setBatchResults(results.results);
      setBatchType("批量提交质控");
      setShowBatchResult(true);
      setSelectedIds([]);
      fetchRecords();
      fetchStatistics();
    } catch (err: any) {
      alert(err.message || "批量提交失败");
    }
  };

  const handleExport = async () => {
    try {
      const response = await exportRecords({
        status: statusFilter,
        department: departmentFilter,
        warn_level: warnLevelFilter,
        keyword,
      });
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const contentDisposition = response.headers.get("Content-Disposition");
      let filename = "病历整改单.csv";
      if (contentDisposition) {
        const match = contentDisposition.match(/filename="?(.+)"?/);
        if (match) filename = match[1];
      }
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (err: any) {
      alert(err.message || "导出失败");
    }
  };

  const getStatusTagClass = (status: string) => {
    const colorMap: Record<string, string> = {
      DRAFT: "tag-gray",
      PENDING_QC: "tag-blue",
      QC_PASSED: "tag-green",
      QC_REJECTED: "tag-red",
      PENDING_RECTIFICATION: "tag-orange",
      RECTIFICATION_SUBMITTED: "tag-cyan",
      RECTIFICATION_REJECTED: "tag-red",
      FILED: "tag-gray",
    };
    return colorMap[status] || "tag-default";
  };

  const canSubmit = (record: MedicalRecordBase) => {
    if (user?.role !== "DEPT_SECRETARY") return false;
    return ["DRAFT", "QC_REJECTED", "RECTIFICATION_REJECTED"].includes(record.status);
  };

  const totalPages = Math.ceil(total / pageSize);

  return (
    <AppLayout>
      <div className="page-header">
        <h1 className="page-title">病历整改单列表</h1>
      </div>

      {statistics && (
        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-label">病历总数</div>
            <div className="stat-value">{statistics.total}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">待提交</div>
            <div className="stat-value">{groups.pending_submit || 0}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">已退回</div>
            <div className="stat-value" style={{ color: "#ff4d4f" }}>
              {groups.rejected || 0}
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-label">重新提交</div>
            <div className="stat-value" style={{ color: "#faad14" }}>
              {groups.resubmitted || 0}
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-label">逾期</div>
            <div className="stat-value overdue">{statistics.overdue}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">临期</div>
            <div className="stat-value warning">{statistics.warning}</div>
          </div>
        </div>
      )}

      <div className="card">
        <div className="tabs">
          <div
            className={`tab-item ${activeTab === "all" ? "active" : ""}`}
            onClick={() => {
              setActiveTab("all");
              setPage(1);
            }}
          >
            全部 <span className="tab-count">{total}</span>
          </div>
          <div
            className={`tab-item ${activeTab === "pending_submit" ? "active" : ""}`}
            onClick={() => {
              setActiveTab("pending_submit");
              setPage(1);
            }}
          >
            待提交 <span className="tab-count">{groups.pending_submit || 0}</span>
          </div>
          <div
            className={`tab-item ${activeTab === "rejected" ? "active" : ""}`}
            onClick={() => {
              setActiveTab("rejected");
              setPage(1);
            }}
          >
            已退回 <span className="tab-count">{groups.rejected || 0}</span>
          </div>
          <div
            className={`tab-item ${activeTab === "resubmitted" ? "active" : ""}`}
            onClick={() => {
              setActiveTab("resubmitted");
              setPage(1);
            }}
          >
            重新提交 <span className="tab-count">{groups.resubmitted || 0}</span>
          </div>
        </div>

        <div className="filter-bar">
          <div className="filter-item">
            <label>状态</label>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">全部</option>
              {Object.entries(STATUS_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="filter-item">
            <label>科室</label>
            <input
              type="text"
              placeholder="输入科室名称"
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
            />
          </div>
          <div className="filter-item">
            <label>预警级别</label>
            <select value={warnLevelFilter} onChange={(e) => setWarnLevelFilter(e.target.value)}>
              <option value="">全部</option>
              {Object.entries(WARN_LEVEL_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="filter-item">
            <label>关键词</label>
            <input
              type="text"
              placeholder="病历号/患者姓名"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
            />
          </div>
          <div className="filter-actions">
            <button className="btn btn-primary" onClick={handleSearch}>
              查询
            </button>
            <button className="btn btn-default" onClick={handleReset}>
              重置
            </button>
          </div>
        </div>

        <div className="toolbar" style={{ padding: "0 24px 16px" }}>
          <div className="toolbar-left">
            {user?.role === "DEPT_SECRETARY" && (
              <button className="btn btn-primary" onClick={() => router.push("/records/new")}>
                + 新建病历整改单
              </button>
            )}
            {user?.role === "DEPT_SECRETARY" && selectedIds.length > 0 && (
              <div className="batch-actions">
                <span>
                  已选 <span className="selected-count">{selectedIds.length}</span> 条
                </span>
                <button className="btn btn-sm btn-primary" onClick={handleBatchSubmit}>
                  批量提交质控
                </button>
              </div>
            )}
          </div>
          <div className="toolbar-right">
            <button className="btn btn-default" onClick={handleExport}>
              📥 导出当前筛选结果
            </button>
          </div>
        </div>

        <div className="table-wrapper" style={{ padding: "0 24px 16px" }}>
          <table className="data-table">
            <thead>
              <tr>
                {user?.role === "DEPT_SECRETARY" && (
                  <th style={{ width: 40 }}>
                    <input
                      type="checkbox"
                      checked={selectedIds.length === records.length && records.length > 0}
                      onChange={(e) => handleSelectAll(e.target.checked)}
                    />
                  </th>
                )}
                <th>病历号</th>
                <th>患者姓名</th>
                <th>科室</th>
                <th>当前状态</th>
                <th>预警级别</th>
                <th>退回次数</th>
                <th>质控截止</th>
                <th>整改截止</th>
                <th>创建人</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={user?.role === "DEPT_SECRETARY" ? 11 : 10} style={{ textAlign: "center", padding: 40 }}>
                    加载中...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={user?.role === "DEPT_SECRETARY" ? 11 : 10}>
                    <div className="empty-state">
                      <div className="empty-icon">📋</div>
                      <div>暂无数据</div>
                    </div>
                  </td>
                </tr>
              ) : (
                records.map((record) => (
                  <tr key={record.id}>
                    {user?.role === "DEPT_SECRETARY" && (
                      <td>
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(record.id)}
                          onChange={(e) => handleSelectOne(record.id, e.target.checked)}
                          disabled={!canSubmit(record)}
                        />
                      </td>
                    )}
                    <td>
                      <span
                        className="record-no-text"
                        onClick={() => router.push(`/records/${record.id}`)}
                      >
                        {record.record_no}
                      </span>
                    </td>
                    <td>{record.patient_name}</td>
                    <td>{record.department}</td>
                    <td>
                      <span className={`tag ${getStatusTagClass(record.status)}`}>
                        {STATUS_LABELS[record.status]}
                      </span>
                    </td>
                    <td>
                      {record.warn_level && (
                        <span
                          style={{
                            color: WARN_LEVEL_COLORS[record.warn_level] || "#333",
                            fontWeight: 500,
                          }}
                        >
                          {WARN_LEVEL_LABELS[record.warn_level]}
                        </span>
                      )}
                    </td>
                    <td>{record.reject_count > 0 ? `${record.reject_count}次` : "-"}</td>
                    <td>
                      {record.qc_deadline
                        ? dayjs(record.qc_deadline).format("YYYY-MM-DD")
                        : "-"}
                    </td>
                    <td>
                      {record.rectification_deadline
                        ? dayjs(record.rectification_deadline).format("YYYY-MM-DD")
                        : "-"}
                    </td>
                    <td>{record.created_by}</td>
                    <td>
                      <div className="action-links">
                        <a onClick={() => router.push(`/records/${record.id}`)}>详情</a>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="pagination" style={{ padding: "0 24px 24px" }}>
          <button disabled={page === 1} onClick={() => setPage(page - 1)}>
            上一页
          </button>
          {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => {
            let pageNum = i + 1;
            if (totalPages > 5 && page > 3) {
              pageNum = page - 2 + i;
            }
            if (pageNum > totalPages) return null;
            return (
              <button
                key={pageNum}
                className={page === pageNum ? "active" : ""}
                onClick={() => setPage(pageNum)}
              >
                {pageNum}
              </button>
            );
          })}
          <button disabled={page === totalPages || totalPages === 0} onClick={() => setPage(page + 1)}>
            下一页
          </button>
          <span style={{ marginLeft: 12, color: "#8c8c8c" }}>
            共 {total} 条
          </span>
        </div>
      </div>

      {showBatchResult && (
        <div className="modal-overlay" onClick={() => setShowBatchResult(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              {batchType}结果
              <button className="modal-close" onClick={() => setShowBatchResult(false)}>
                ×
              </button>
            </div>
            <div className="modal-body">
              <div style={{ marginBottom: 16 }}>
                <span>共 {batchResults.length} 条，</span>
                <span style={{ color: "#52c41a" }}>
                  成功 {batchResults.filter((r) => r.success).length} 条，
                </span>
                <span style={{ color: "#ff4d4f" }}>
                  失败 {batchResults.filter((r) => !r.success).length} 条
                </span>
              </div>
              {batchResults.length > 0 && batchResults.every(r => !r.success && r.message.includes("当前角色为")) && (
                <div style={{background:"#fff2f0", border:"1px solid #ffccc7", borderRadius:4, padding:"10px 12px", marginBottom:16}}>
                  <strong style={{color:"#ff4d4f"}}>⚠ 整单越权拦截</strong>
                  <div style={{color:"#595959", fontSize:13, marginTop:4}}>
                    {batchResults[0].message}
                  </div>
                  <div style={{color:"#8c8c8c", fontSize:12, marginTop:4}}>
                    所有单据已逐条记录失败审计日志和异常原因，可在详情页查看。
                  </div>
                </div>
              )}
              <div style={{ maxHeight: 300, overflow: "auto", border: "1px solid #f0f0f0", borderRadius: 4 }}>
                {batchResults.map((result, index) => (
                  <div key={index} className="batch-result-item" style={!result.success ? {backgroundColor:"#fffbe6"} : {}}>
                    <span className="record-no">{result.record_no}</span>
                    <span className={result.success ? "success" : "fail"} style={{fontWeight: !result.success ? 500 : 400}}>
                      {result.success ? "✓ " : "✗ "}
                      {result.message}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-primary" onClick={() => setShowBatchResult(false)}>
                确定
              </button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
