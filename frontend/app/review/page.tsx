"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import AppLayout from "@/components/AppLayout";
import { useAuth } from "@/lib/auth-context";
import { getRecords, batchReview } from "@/lib/api";
import {
  MedicalRecordBase,
  STATUS_LABELS,
  WARN_LEVEL_LABELS,
  WARN_LEVEL_COLORS,
  BatchOperationResult,
} from "@/types";
import dayjs from "dayjs";

export default function ReviewPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [records, setRecords] = useState<MedicalRecordBase[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [total, setTotal] = useState(0);
  const [keyword, setKeyword] = useState("");
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [batchPassed, setBatchPassed] = useState<boolean | null>(null);
  const [batchOpinion, setBatchOpinion] = useState("");
  const [batchResults, setBatchResults] = useState<BatchOperationResult[]>([]);
  const [showBatchResult, setShowBatchResult] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [activeTab, setActiveTab] = useState("pending");

  const fetchRecords = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      let status = "";
      if (activeTab === "pending") {
        status = "RECTIFICATION_SUBMITTED";
      } else if (activeTab === "filed") {
        status = "FILED";
      }

      const data = await getRecords({
        page,
        page_size: pageSize,
        status,
        keyword,
      });
      setRecords(data.items);
      setTotal(data.total);
    } catch (err: any) {
      alert(err.message || "获取列表失败");
    } finally {
      setLoading(false);
    }
  }, [user, page, pageSize, keyword, activeTab]);

  useEffect(() => {
    if (user) {
      fetchRecords();
    }
  }, [user, fetchRecords]);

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

  const handleBatchReview = async () => {
    if (batchPassed === null) {
      alert("请选择复核结果");
      return;
    }
    if (batchOpinion.trim().length < 5) {
      alert("复核意见至少5个字符");
      return;
    }
    setSubmitting(true);
    try {
      const results = await batchReview(selectedIds, batchPassed, batchOpinion);
      setBatchResults(results.results);
      setShowBatchModal(false);
      setShowBatchResult(true);
      setSelectedIds([]);
      setBatchPassed(null);
      setBatchOpinion("");
      fetchRecords();
    } catch (err: any) {
      alert(err.message || "批量复核失败");
    } finally {
      setSubmitting(false);
    }
  };

  const getStatusTagClass = (status: string) => {
    const colorMap: Record<string, string> = {
      RECTIFICATION_SUBMITTED: "tag-cyan",
      FILED: "tag-gray",
    };
    return colorMap[status] || "tag-default";
  };

  const totalPages = Math.ceil(total / pageSize);

  return (
    <AppLayout>
      <div className="page-header">
        <h1 className="page-title">复核归档</h1>
      </div>

      <div className="card">
        <div className="tabs">
          <div
            className={`tab-item ${activeTab === "pending" ? "active" : ""}`}
            onClick={() => {
              setActiveTab("pending");
              setPage(1);
              setSelectedIds([]);
            }}
          >
            待复核
          </div>
          <div
            className={`tab-item ${activeTab === "filed" ? "active" : ""}`}
            onClick={() => {
              setActiveTab("filed");
              setPage(1);
              setSelectedIds([]);
            }}
          >
            已归档
          </div>
        </div>

        <div className="filter-bar">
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
            <button className="btn btn-primary" onClick={fetchRecords}>
              查询
            </button>
          </div>
        </div>

        <div className="toolbar" style={{ padding: "0 24px 16px" }}>
          <div className="toolbar-left">
            {activeTab === "pending" && selectedIds.length > 0 && (
              <div className="batch-actions">
                <span>
                  已选 <span className="selected-count">{selectedIds.length}</span> 条待复核病历
                </span>
                <button className="btn btn-sm btn-success" onClick={() => { setBatchPassed(true); setShowBatchModal(true); }}>
                  批量通过归档
                </button>
                <button className="btn btn-sm btn-danger" onClick={() => { setBatchPassed(false); setShowBatchModal(true); }}>
                  批量退回
                </button>
              </div>
            )}
          </div>
          <div className="toolbar-right">
            <span style={{ color: "#8c8c8c" }}>共 {total} 条</span>
          </div>
        </div>

        <div className="table-wrapper" style={{ padding: "0 24px 16px" }}>
          <table className="data-table">
            <thead>
              <tr>
                {activeTab === "pending" && <th style={{ width: 40 }}>
                  <input
                    type="checkbox"
                    checked={selectedIds.length === records.length && records.length > 0}
                    onChange={(e) => handleSelectAll(e.target.checked)}
                  />
                </th>}
                <th>病历号</th>
                <th>患者姓名</th>
                <th>科室</th>
                <th>预警级别</th>
                <th>整改截止</th>
                <th>退回次数</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={activeTab === "pending" ? 8 : 7} style={{ textAlign: "center", padding: 40 }}>
                    加载中...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={activeTab === "pending" ? 8 : 7}>
                    <div className="empty-state">
                      <div className="empty-icon">✅</div>
                      <div>{activeTab === "pending" ? "暂无待复核病历" : "暂无已归档病历"}</div>
                    </div>
                  </td>
                </tr>
              ) : (
                records.map((record) => (
                  <tr key={record.id}>
                    {activeTab === "pending" && (
                      <td>
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(record.id)}
                          onChange={(e) => handleSelectOne(record.id, e.target.checked)}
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
                    <td>
                      {record.rectification_deadline
                        ? dayjs(record.rectification_deadline).format("YYYY-MM-DD")
                        : "-"}
                    </td>
                    <td>{record.reject_count > 0 ? `${record.reject_count}次` : "-"}</td>
                    <td>
                      <div className="action-links">
                        <a onClick={() => router.push(`/records/${record.id}`)}>
                          {activeTab === "pending" ? "复核归档" : "查看详情"}
                        </a>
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
          {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => i + 1).map((pageNum) => (
            <button
              key={pageNum}
              className={page === pageNum ? "active" : ""}
              onClick={() => setPage(pageNum)}
            >
              {pageNum}
            </button>
          ))}
          <button disabled={page === totalPages || totalPages === 0} onClick={() => setPage(page + 1)}>
            下一页
          </button>
          <span style={{ marginLeft: 12, color: "#8c8c8c" }}>共 {total} 条</span>
        </div>
      </div>

      {showBatchModal && (
        <div className="modal-overlay" onClick={() => setShowBatchModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              批量{batchPassed ? "通过归档" : "退回"}
              <button className="modal-close" onClick={() => setShowBatchModal(false)}>
                ×
              </button>
            </div>
            <div className="modal-body">
              <p style={{ marginBottom: 16 }}>
                确定要批量{batchPassed ? "通过归档" : "退回"} <strong>{selectedIds.length}</strong> 份病历吗？
              </p>
              <div className="alert alert-warning">
                注意：系统将逐条校验每一份病历的状态和版本，不符合条件的将被拦截并显示失败原因。
              </div>
              <div className="form-item" style={{ marginTop: 16 }}>
                <label className="form-label required">复核意见</label>
                <textarea
                  className="form-textarea"
                  value={batchOpinion}
                  onChange={(e) => setBatchOpinion(e.target.value)}
                  placeholder={`请输入${batchPassed ? "通过" : "退回"}意见（至少5个字符）`}
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-default" onClick={() => setShowBatchModal(false)}>
                取消
              </button>
              <button
                className={`btn ${batchPassed ? "btn-success" : "btn-danger"}`}
                onClick={handleBatchReview}
                disabled={submitting}
              >
                {submitting ? "提交中..." : "确认"}
              </button>
            </div>
          </div>
        </div>
      )}

      {showBatchResult && (
        <div className="modal-overlay" onClick={() => setShowBatchResult(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              批量复核结果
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
