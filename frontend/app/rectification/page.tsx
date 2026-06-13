"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import AppLayout from "@/components/AppLayout";
import { useAuth } from "@/lib/auth-context";
import { getRecords, submitRectification } from "@/lib/api";
import {
  MedicalRecordBase,
  STATUS_LABELS,
  WARN_LEVEL_LABELS,
  WARN_LEVEL_COLORS,
} from "@/types";
import dayjs from "dayjs";

export default function RectificationPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [records, setRecords] = useState<MedicalRecordBase[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [total, setTotal] = useState(0);
  const [keyword, setKeyword] = useState("");
  const [activeTab, setActiveTab] = useState("pending");

  const fetchRecords = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      let status = "";
      if (activeTab === "pending") {
        status = "PENDING_RECTIFICATION";
      } else if (activeTab === "submitted") {
        status = "RECTIFICATION_SUBMITTED";
      } else if (activeTab === "rejected") {
        status = "RECTIFICATION_REJECTED";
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

  const canSubmit = (record: MedicalRecordBase) => {
    if (user?.role !== "DEPT_SECRETARY") return false;
    return ["PENDING_RECTIFICATION", "RECTIFICATION_REJECTED"].includes(record.status);
  };

  const canIssueNotice = (record: MedicalRecordBase) => {
    if (user?.role !== "QC_DOCTOR") return false;
    return record.status === "QC_PASSED";
  };

  const getStatusTagClass = (status: string) => {
    const colorMap: Record<string, string> = {
      PENDING_RECTIFICATION: "tag-orange",
      RECTIFICATION_SUBMITTED: "tag-cyan",
      RECTIFICATION_REJECTED: "tag-red",
      QC_PASSED: "tag-green",
    };
    return colorMap[status] || "tag-default";
  };

  const totalPages = Math.ceil(total / pageSize);

  const tabs = user?.role === "QC_DOCTOR"
    ? [
        { key: "pending", label: "待下发通知" },
        { key: "submitted", label: "已下发" },
      ]
    : [
        { key: "pending", label: "待整改" },
        { key: "submitted", label: "已提交" },
        { key: "rejected", label: "整改退回" },
      ];

  return (
    <AppLayout>
      <div className="page-header">
        <h1 className="page-title">整改通知</h1>
      </div>

      <div className="card">
        <div className="tabs">
          {tabs.map((tab) => (
            <div
              key={tab.key}
              className={`tab-item ${activeTab === tab.key ? "active" : ""}`}
              onClick={() => {
                setActiveTab(tab.key);
                setPage(1);
              }}
            >
              {tab.label}
            </div>
          ))}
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
          <div className="toolbar-right">
            <span style={{ color: "#8c8c8c" }}>共 {total} 条</span>
          </div>
        </div>

        <div className="table-wrapper" style={{ padding: "0 24px 16px" }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>病历号</th>
                <th>患者姓名</th>
                <th>科室</th>
                <th>当前状态</th>
                <th>预警级别</th>
                <th>整改截止</th>
                <th>退回次数</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: "center", padding: 40 }}>
                    加载中...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={8}>
                    <div className="empty-state">
                      <div className="empty-icon">📝</div>
                      <div>暂无数据</div>
                    </div>
                  </td>
                </tr>
              ) : (
                records.map((record) => (
                  <tr key={record.id}>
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
                    <td>
                      {record.rectification_deadline
                        ? dayjs(record.rectification_deadline).format("YYYY-MM-DD")
                        : "-"}
                    </td>
                    <td>{record.reject_count > 0 ? `${record.reject_count}次` : "-"}</td>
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
    </AppLayout>
  );
}
