import { createLazyFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import apiClient from "../api/client";
import {
  SeedRecord,
  STATUS_LABELS,
  STATUS_COLORS,
  ROLE_LABELS,
  EVIDENCE_LABELS,
  EvidenceType,
  ProcessRequest,
  RejectRequest,
} from "../api/types";
import { useAuthStore } from "../store/authStore";
import dayjs from "dayjs";

export const Route = createLazyFileRoute("/seed-records/$id")({
  component: SeedRecordDetail,
});

function SeedRecordDetail() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuthStore();
  const queryClient = useQueryClient();

  const [comment, setComment] = useState("");
  const [rejectComment, setRejectComment] = useState("");
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [uploadType, setUploadType] = useState<EvidenceType | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isAuthenticated) {
      navigate({ to: "/login" });
    }
  }, [isAuthenticated, navigate]);

  const { data: record, isLoading, refetch } = useQuery({
    queryKey: ["seed-record", id],
    queryFn: async () => {
      const res = await apiClient.get<SeedRecord>(`/seed-records/${id}`);
      return res.data;
    },
    enabled: isAuthenticated && !!id,
  });

  const makeMutation = (endpoint: string) =>
    useMutation({
      mutationFn: async (req: ProcessRequest | RejectRequest) => {
        const res = await apiClient.post<SeedRecord>(
          `/seed-records/${id}/${endpoint}`,
          req
        );
        return res.data;
      },
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ["seed-record", id] });
        queryClient.invalidateQueries({ queryKey: ["seed-records-list"] });
        queryClient.invalidateQueries({ queryKey: ["stats"] });
        setError("");
        setShowRejectModal(false);
        setComment("");
        setRejectComment("");
      },
      onError: (err: any) => {
        const errData = err.response?.data;
        if (errData?.error === "status_conflict" || errData?.error === "version_conflict") {
          setError(`${errData.message}（请刷新页面获取最新数据）`);
          refetch();
        } else {
          setError(errData?.message || "操作失败");
        }
      },
    });

  const submitMutation = makeMutation("submit");
  const approveMutation = makeMutation("approve");
  const rejectMutation = makeMutation("reject");
  const reviewMutation = makeMutation("review");
  const archiveMutation = makeMutation("archive");

  const uploadAttachmentMutation = useMutation({
    mutationFn: async (file: File) => {
      if (!uploadType) throw new Error("请选择证据类型");

      const formData = new FormData();
      formData.append("file", file);

      const res = await apiClient.post(
        `/attachments/upload?seed_record_id=${id}&evidence_type=${uploadType}`,
        formData,
        {
          headers: {
            "Content-Type": "multipart/form-data",
          },
        }
      );
      return res.data;
    },
    onSuccess: () => {
      refetch();
      setUploadType(null);
      setError("");
    },
    onError: (err: any) => {
      setError(err.response?.data?.message || "上传失败");
    },
  });

  const handleAction = (action: string) => {
    if (!record) return;

    const req: ProcessRequest = {
      version: record.version,
      comment: comment || undefined,
    };

    switch (action) {
      case "submit":
        submitMutation.mutate(req);
        break;
      case "approve":
        approveMutation.mutate(req);
        break;
      case "review":
        reviewMutation.mutate(req);
        break;
      case "archive":
        archiveMutation.mutate(req);
        break;
    }
  };

  const handleReject = () => {
    if (!record || !rejectComment.trim()) return;

    const req: RejectRequest = {
      version: record.version,
      comment: rejectComment,
    };

    rejectMutation.mutate(req);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      uploadAttachmentMutation.mutate(file);
    }
  };

  const getAllowedEvidenceTypes = (): EvidenceType[] => {
    if (!user) return [];
    switch (user.role) {
      case "POND_ADMIN":
        return ["SEED_INPUT"];
      case "WATER_ENGINEER":
        return ["SURVIVAL_OBSERVATION"];
      case "REGISTER":
        return ["SEED_INPUT", "SURVIVAL_OBSERVATION", "BATCH_ARCHIVE"];
      default:
        return [];
    }
  };

  const hasEvidence = (type: EvidenceType) => {
    return record?.attachments?.some((a) => a.evidence_type === type);
  };

  const getAvailableActions = () => {
    if (!record || !user) return [];

    const actions = [];

    if (user.role === "REGISTER" && record.created_by === user.id) {
      if (record.status === "DRAFT" || record.status === "REJECTED_AUDIT") {
        actions.push({ key: "submit", label: "提交审核", variant: "primary" });
      }
      if (["REGISTER", "POND_ADMIN", "WATER_ENGINEER"].includes(user.role) &&
          record.status !== "ARCHIVED") {
        actions.push({ key: "upload", label: "上传证据", variant: "secondary" });
      }
    }

    if (user.role === "POND_ADMIN" || user.role === "WATER_ENGINEER") {
      if (record.status !== "ARCHIVED") {
        actions.push({ key: "upload", label: "上传证据", variant: "secondary" });
      }
    }

    if (user.role === "AUDIT" && record.status === "PENDING_AUDIT") {
      actions.push({ key: "approve", label: "审核通过", variant: "primary" });
      actions.push({ key: "reject", label: "退回补正", variant: "danger" });
    }

    if (user.role === "REVIEW") {
      if (record.status === "PENDING_REVIEW") {
        actions.push({ key: "review", label: "复核", variant: "primary" });
        if (record.reviewed_by) {
          actions.push({ key: "archive", label: "归档", variant: "success" });
        }
        actions.push({ key: "reject_review", label: "退回补正", variant: "danger" });
      }
      if (record.status === "PENDING_REVIEW" || record.status === "REJECTED_REVIEW") {
        actions.push({ key: "review", label: "复核", variant: "primary" });
      }
    }

    return actions;
  };

  const isLoadingMutation =
    submitMutation.isPending ||
    approveMutation.isPending ||
    rejectMutation.isPending ||
    reviewMutation.isPending ||
    archiveMutation.isPending ||
    uploadAttachmentMutation.isPending;

  if (!isAuthenticated || !user || isLoading || !record) {
    return (
      <div className="p-6">
        <div className="text-center py-12 text-gray-500">加载中...</div>
      </div>
    );
  }

  const waterEngineerProcessed = record.processing_records?.some(
    (pr) => pr.operator_role === "WATER_ENGINEER" && pr.action === "WATER_CHECK"
  );

  return (
    <div className="p-6">
      <div className="mb-6">
        <button
          onClick={() => navigate({ to: "/seed-records" })}
          className="text-gray-500 hover:text-gray-700 mb-4 flex items-center gap-1"
        >
          ← 返回列表
        </button>
        <div className="flex flex-wrap justify-between items-start gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
              {record.record_no}
              <span className={`px-3 py-1 rounded-full text-sm font-medium ${STATUS_COLORS[record.status]}`}>
                {STATUS_LABELS[record.status]}
              </span>
            </h1>
            <p className="text-gray-600 mt-1">
              {record.pond_no} · {record.species} · {record.quantity}{record.unit}
            </p>
          </div>
          <div className="flex gap-2">
            {getAvailableActions().map((action) => (
              <div key={action.key}>
                {action.key === "reject" || action.key === "reject_review" ? (
                  <button
                    onClick={() => setShowRejectModal(true)}
                    className="btn-danger text-sm"
                  >
                    {action.label}
                  </button>
                ) : action.key === "upload" ? (
                  <div className="relative">
                    <button
                      onClick={() => {
                        if (!uploadType) {
                          setUploadType("SEED_INPUT");
                        }
                      }}
                      className="btn-secondary text-sm"
                    >
                      {action.label}
                    </button>
                    {uploadType && (
                      <div className="absolute right-0 mt-2 bg-white rounded-lg shadow-lg border border-gray-200 p-3 z-10 min-w-48">
                        <p className="text-sm font-medium text-gray-700 mb-2">选择证据类型</p>
                        <div className="space-y-1">
                          {getAllowedEvidenceTypes().map((type) => (
                            <label
                              key={type}
                              className={`flex items-center gap-2 p-2 rounded cursor-pointer hover:bg-gray-50 ${
                                hasEvidence(type) ? "opacity-50" : ""
                              }`}
                            >
                              <input
                                type="radio"
                                name="evidenceType"
                                checked={uploadType === type}
                                onChange={() => setUploadType(type)}
                                className="rounded"
                              />
                              <span className="text-sm">
                                {EVIDENCE_LABELS[type]}
                                {hasEvidence(type) && " (已上传)"}
                              </span>
                            </label>
                          ))}
                        </div>
                        <div className="mt-3 pt-3 border-t border-gray-100">
                          <input
                            type="file"
                            onChange={handleFileUpload}
                            className="text-sm"
                            disabled={uploadAttachmentMutation.isPending}
                          />
                        </div>
                        <button
                          onClick={() => setUploadType(null)}
                          className="mt-2 text-xs text-gray-500 hover:text-gray-700"
                        >
                          取消
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <button
                    onClick={() => handleAction(action.key)}
                    disabled={isLoadingMutation}
                    className={`text-sm ${
                      action.variant === "primary"
                        ? "btn-primary"
                        : action.variant === "success"
                        ? "px-4 py-2 bg-green-500 text-white font-medium rounded-lg hover:bg-green-600 transition"
                        : "btn-secondary"
                    }`}
                  >
                    {isLoadingMutation ? "处理中..." : action.label}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
          {error}
        </div>
      )}

      {record.exception_reasons?.filter((e) => !e.resolved).length! > 0 && (
        <div className="mb-6 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
          <h3 className="font-medium text-yellow-800 mb-2">⚠️ 需要处理的异常</h3>
          <div className="space-y-2">
            {record.exception_reasons
              ?.filter((e) => !e.resolved)
              .map((exc) => (
                <div key={exc.id} className="flex justify-between items-start">
                  <div>
                    <p className="text-yellow-700">{exc.description}</p>
                    {exc.required_action && (
                      <p className="text-sm text-yellow-600 mt-1">{exc.required_action}</p>
                    )}
                  </div>
                  {exc.responsible_role && (
                    <span className="text-xs px-2 py-1 bg-yellow-100 text-yellow-800 rounded">
                      {ROLE_LABELS[exc.responsible_role as keyof typeof ROLE_LABELS] ||
                        exc.responsible_role}
                    </span>
                  )}
                </div>
              ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">基本信息</h2>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-sm text-gray-500">记录编号</p>
                <p className="font-medium font-mono">{record.record_no}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500">当前版本</p>
                <p className="font-medium">v{record.version}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500">塘口编号</p>
                <p className="font-medium">{record.pond_no}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500">品种</p>
                <p className="font-medium">{record.species}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500">数量</p>
                <p className="font-medium">
                  {record.quantity} {record.unit}
                </p>
              </div>
              <div>
                <p className="text-sm text-gray-500">放苗日期</p>
                <p className="font-medium">
                  {dayjs(record.seed_date).format("YYYY-MM-DD")}
                </p>
              </div>
              <div>
                <p className="text-sm text-gray-500">创建人</p>
                <p className="font-medium">{record.created_by_name}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500">创建时间</p>
                <p className="font-medium">
                  {dayjs(record.created_at).format("YYYY-MM-DD HH:mm")}
                </p>
              </div>
              {record.auditor_name && (
                <div>
                  <p className="text-sm text-gray-500">审核人</p>
                  <p className="font-medium">{record.auditor_name}</p>
                </div>
              )}
              {record.reviewer_name && (
                <div>
                  <p className="text-sm text-gray-500">复核人</p>
                  <p className="font-medium">{record.reviewer_name}</p>
                </div>
              )}
              {record.archived_by_name && (
                <div>
                  <p className="text-sm text-gray-500">归档人</p>
                  <p className="font-medium">{record.archived_by_name}</p>
                </div>
              )}
            </div>
          </div>

          {record.auditor_comment && (
            <div className="bg-white rounded-lg shadow p-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-2">审核意见</h2>
              <p className="text-gray-700">{record.auditor_comment}</p>
            </div>
          )}

          {record.review_comment && (
            <div className="bg-white rounded-lg shadow p-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-2">复核意见</h2>
              <p className="text-gray-700">{record.review_comment}</p>
            </div>
          )}

          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">处理记录</h2>
            <div className="space-y-4">
              {record.processing_records?.map((pr) => (
                <div key={pr.id} className="flex gap-4">
                  <div className="flex flex-col items-center">
                    <div className="w-3 h-3 rounded-full bg-primary-500"></div>
                    <div className="w-0.5 bg-gray-200 flex-1"></div>
                  </div>
                  <div className="flex-1 pb-4">
                    <div className="flex justify-between items-start">
                      <div>
                        <p className="font-medium text-gray-900">{pr.action}</p>
                        <p className="text-sm text-gray-500">
                          {pr.operator_name} ({ROLE_LABELS[pr.operator_role]})
                        </p>
                      </div>
                      <p className="text-sm text-gray-500">
                        {dayjs(pr.created_at).format("YYYY-MM-DD HH:mm")}
                      </p>
                    </div>
                    {(pr.from_status || pr.to_status) && (
                      <p className="text-sm text-gray-600 mt-1">
                        {pr.from_status && STATUS_LABELS[pr.from_status as keyof typeof STATUS_LABELS]}
                        {pr.from_status && pr.to_status && " → "}
                        {pr.to_status && STATUS_LABELS[pr.to_status as keyof typeof STATUS_LABELS]}
                      </p>
                    )}
                    {pr.comment && (
                      <p className="text-sm text-gray-700 mt-1 bg-gray-50 p-2 rounded">
                        {pr.comment}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">证据清单</h2>
            <div className="space-y-4">
              {(["SEED_INPUT", "SURVIVAL_OBSERVATION", "BATCH_ARCHIVE"] as EvidenceType[]).map(
                (type) => (
                  <div
                    key={type}
                    className={`p-4 rounded-lg border-2 ${
                      hasEvidence(type)
                        ? "border-green-200 bg-green-50"
                        : "border-gray-200 bg-gray-50"
                    }`}
                  >
                    <div className="flex justify-between items-start mb-2">
                      <span className="font-medium">
                        {EVIDENCE_LABELS[type]}
                      </span>
                      <span
                        className={`text-xs px-2 py-0.5 rounded ${
                          hasEvidence(type)
                            ? "bg-green-100 text-green-700"
                            : "bg-red-100 text-red-700"
                        }`}
                      >
                        {hasEvidence(type) ? "已上传" : "待上传"}
                      </span>
                    </div>
                    {record.attachments
                      ?.filter((a) => a.evidence_type === type)
                      .map((att) => (
                        <div
                          key={att.id}
                          className="text-sm text-gray-600 flex justify-between items-center"
                        >
                          <span className="truncate">{att.file_name}</span>
                          <span className="text-gray-400 text-xs ml-2">
                            {dayjs(att.uploaded_at).format("MM-DD HH:mm")}
                          </span>
                        </div>
                      ))}
                    {!hasEvidence(type) && (
                      <p className="text-sm text-red-600 mt-1">缺少此证据，将影响后续流程</p>
                    )}
                  </div>
                )
              )}
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">流程校验</h2>
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center text-xs ${
                    waterEngineerProcessed
                      ? "bg-green-100 text-green-700"
                      : "bg-yellow-100 text-yellow-700"
                  }`}
                >
                  {waterEngineerProcessed ? "✓" : "!"}
                </span>
                <span className="text-sm">
                  水质工程师处理
                  {waterEngineerProcessed ? " (已完成)" : " (待处理)"}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center text-xs ${
                    record.reviewed_by
                      ? "bg-green-100 text-green-700"
                      : "bg-yellow-100 text-yellow-700"
                  }`}
                >
                  {record.reviewed_by ? "✓" : "!"}
                </span>
                <span className="text-sm">
                  基地负责人复核
                  {record.reviewed_by ? " (已完成)" : " (待复核)"}
                </span>
              </div>
              {record.status === "EXCEPTION" && (
                <div className="p-3 bg-red-50 rounded-lg text-sm text-red-700">
                  当前状态异常，请先处理异常原因
                </div>
              )}
            </div>
          </div>

          {user.role === "REGISTER" &&
            (record.status === "DRAFT" || record.status === "REJECTED_AUDIT") && (
              <div className="bg-white rounded-lg shadow p-6">
                <h2 className="text-lg font-semibold text-gray-900 mb-4">处理备注</h2>
                <textarea
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="请输入备注（可选）"
                  className="input-field mb-4"
                  rows={3}
                />
              </div>
            )}
        </div>
      </div>

      {showRejectModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl p-6 max-w-md w-full mx-4">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">退回补正</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  退回原因
                </label>
                <textarea
                  value={rejectComment}
                  onChange={(e) => setRejectComment(e.target.value)}
                  placeholder="请输入退回原因"
                  className="input-field"
                  rows={4}
                  required
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  onClick={() => setShowRejectModal(false)}
                  className="btn-secondary text-sm"
                >
                  取消
                </button>
                <button
                  onClick={handleReject}
                  disabled={!rejectComment.trim() || rejectMutation.isPending}
                  className="btn-danger text-sm"
                >
                  {rejectMutation.isPending ? "处理中..." : "确认退回"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
