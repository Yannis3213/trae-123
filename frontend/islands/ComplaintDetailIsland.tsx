// 退货入库单详情 island
import { useEffect, useState } from "preact/hooks";
import {
  apiRequest,
  ReturnOrderDetail,
  STATUS_COLORS,
  TYPE_COLORS,
  ApiError,
} from "../utils/api.ts";
import { getCurrentUser } from "../utils/auth.ts";
import AppLayout from "./AppLayout.tsx";
import ProtectedRoute from "./ProtectedRoute.tsx";

interface Props {
  orderId: string;
}

export default function ComplaintDetailIsland({ orderId }: Props) {
  const [order, setOrder] = useState<ReturnOrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [activeTab, setActiveTab] = useState<"info" | "tracks" | "attachments">("info");
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [uploadSuccess, setUploadSuccess] = useState("");
  const user = getCurrentUser();

  useEffect(() => {
    fetchOrder();
  }, [orderId]);

  const fetchOrder = async () => {
    try {
      setLoading(true);
      setError("");
      const res = await apiRequest<ReturnOrderDetail>(`/api/orders/${orderId}`);
      setOrder(res.data);
    } catch (err: any) {
      setError(err.message || "加载失败");
    } finally {
      setLoading(false);
    }
  };

  const getAvailableActions = (): string[] => {
    if (!order || !user) return [];
    if (order.status === "待分派" && user.role === "库管员") {
      return ["已转办"];
    }
    if (order.status === "已转办" && user.role === "仓储主管") {
      return ["已回访"];
    }
    return [];
  };

  const handleAction = async (target: string) => {
    if (!order) return;
    setActionError("");
    try {
      await apiRequest(`/api/orders/${order.id}/transition`, {
        method: "PUT",
        body: JSON.stringify({
          current_version: order.version,
          target_status: target,
          comment: `状态流转为：${target}`,
        }),
      });
      fetchOrder();
    } catch (err: any) {
      const msg = err instanceof ApiError
        ? `错误(${err.status})：${err.message}`
        : err.message || "操作失败";
      setActionError(msg);
    }
  };

  const handleFileUpload = async (e: Event) => {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file || !order) return;

    setUploading(true);
    setUploadError("");
    setUploadSuccess("");

    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await apiRequest<any>(`/api/orders/${order.id}/attachments`, {
        method: "POST",
        body: formData as any,
      });

      setUploadSuccess(`附件上传成功：${response.data.file_name}`);
      fetchOrder();
    } catch (err: any) {
      setUploadError(err.message || "附件上传失败");
    } finally {
      setUploading(false);
      input.value = "";
    }
  };

  const canUploadAttachment = () => {
    if (!order || !user) return false;
    if (user.role === "库管员" && order.status === "待分派") return true;
    if (user.role === "仓储主管" && order.status === "已转办") return true;
    if (user.role === "运营经理" && order.status === "已回访") return true;
    return false;
  };

  if (loading) {
    return (
      <ProtectedRoute>
        <AppLayout>
          <div className="flex items-center justify-center py-24">
            <div className="text-gray-500">加载中...</div>
          </div>
        </AppLayout>
      </ProtectedRoute>
    );
  }

  if (error || !order) {
    return (
      <ProtectedRoute>
        <AppLayout>
          <div className="flex items-center justify-center py-24">
            <div className="text-center">
              <div className="text-red-500 text-lg mb-4">❌ 加载失败</div>
              <p className="text-gray-500 mb-6">{error}</p>
              <a href="/complaints" className="text-blue-600 hover:text-blue-800">
                ← 返回列表
              </a>
            </div>
          </div>
        </AppLayout>
      </ProtectedRoute>
    );
  }

  const actions = getAvailableActions();
  const stageIcon = (role: string) =>
    role === "库管员" ? "📥" : role === "仓储主管" ? "🔍" : "📍";
  const stageColor = (role: string) =>
    role === "库管员"
      ? "bg-blue-100 text-blue-700 border-blue-200"
      : role === "仓储主管"
      ? "bg-purple-100 text-purple-700 border-purple-200"
      : "bg-green-100 text-green-700 border-green-200";
  const stageBgColor = (role: string) =>
    role === "库管员"
      ? "bg-blue-50 border-blue-300 text-blue-600"
      : role === "仓储主管"
      ? "bg-purple-50 border-purple-300 text-purple-600"
      : "bg-green-50 border-green-300 text-green-600";

  return (
    <ProtectedRoute>
      <AppLayout>
        <div className="mb-6">
          <a href="/complaints" className="text-sm text-gray-500 hover:text-gray-700">
            ← 返回列表
          </a>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-200 mb-6">
          <div className="p-6 border-b border-gray-100">
            <div className="flex items-center justify-between flex-wrap gap-4">
              <div>
                <h1 className="text-xl font-bold text-gray-900 flex items-center gap-3">
                  <span className="font-mono">{order.order_no}</span>
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-sm font-medium border ${STATUS_COLORS[order.status]}`}
                  >
                    {order.status}
                  </span>
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-sm font-medium border ${TYPE_COLORS[order.order_type]}`}
                  >
                    {order.order_type}
                  </span>
                </h1>
                <p className="text-sm text-gray-500 mt-1">
                  客户：{order.customer_name} · 版本号 v{order.version}
                </p>
              </div>
              <div className="flex gap-2">
                {actions.map((action) => (
                  <button
                    key={action}
                    onClick={() => handleAction(action)}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium transition shadow-sm"
                  >
                    流转为「{action}」
                  </button>
                ))}
              </div>
            </div>
            {actionError && (
              <div className="mt-4 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
                {actionError}
              </div>
            )}
          </div>

          {order.import_error && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-4 mx-6 mt-4">
              <div className="flex items-start gap-3">
                <span className="text-red-500 text-xl">⚠️</span>
                <div>
                  <div className="font-medium text-red-800">导入异常记录</div>
                  <div className="text-sm text-red-700 mt-1">{order.import_error}</div>
                </div>
              </div>
            </div>
          )}

          {order.corrected_from_import_detail_id && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mx-6 mt-4">
              <div className="flex items-start gap-3">
                <span className="text-amber-500 text-xl">🔗</span>
                <div>
                  <div className="font-medium text-amber-800">补正来源</div>
                  <div className="text-sm text-amber-700 mt-1">
                    本单据为补正创建，来源：
                    <span className="font-mono font-medium">
                      {order.corrected_from_batch_no || "未知批次"}
                    </span>
                    &nbsp;第 {order.corrected_from_row_number} 行
                  </div>
                  <a
                    href={`/imports/details/${order.corrected_from_import_detail_id}`}
                    className="inline-flex items-center gap-1 mt-2 text-sm font-medium text-amber-700 hover:text-amber-900"
                  >
                    <span>📋</span>
                    查看原始失败行详情 →
                  </a>
                </div>
              </div>
            </div>
          )}

          <div className="border-b border-gray-100">
            <nav className="flex">
              {[
                { k: "info", label: "单据信息与证据" },
                { k: "tracks", label: `处理轨迹 (${order.tracks.length})` },
                { k: "attachments", label: `附件 (${order.attachments.length})` },
              ].map((t) => (
                <button
                  key={t.k}
                  onClick={() => setActiveTab(t.k as any)}
                  className={`px-6 py-3 text-sm font-medium border-b-2 transition ${
                    activeTab === t.k
                      ? "border-blue-600 text-blue-600"
                      : "border-transparent text-gray-500 hover:text-gray-700"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </nav>
          </div>

          <div className="p-6">
            {activeTab === "info" && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {[
                    ["客户名称", order.customer_name],
                    ["产品名称", order.product_name],
                    ["产品SKU", order.product_sku],
                    ["退货数量", `${order.quantity} 件`],
                    ["退货原因", order.return_reason || "—"],
                    ["创建时间", new Date(order.created_at).toLocaleString("zh-CN")],
                    ["当前处理人", order.current_handler?.real_name || "—"],
                  ].map(([k, v]) => (
                    <div key={k} className="bg-gray-50 rounded-lg p-3">
                      <div className="text-xs text-gray-500">{k}</div>
                      <div className="text-sm text-gray-900 mt-1 font-medium">{v}</div>
                    </div>
                  ))}
                </div>

                <div className="space-y-4">
                  {order.warehouse_entry_evidence && (
                    <div className="bg-blue-50 border border-blue-200 rounded-xl p-5">
                      <h3 className="font-semibold text-blue-900 mb-2 flex items-center gap-2">
                        <span>📥</span>
                        退货入库证据（库管员）
                      </h3>
                      <p className="text-sm text-blue-800">{order.warehouse_entry_evidence}</p>
                    </div>
                  )}
                  {order.quality_evidence && (
                    <div className="bg-purple-50 border border-purple-200 rounded-xl p-5">
                      <h3 className="font-semibold text-purple-900 mb-2 flex items-center gap-2">
                        <span>🔍</span>
                        质检判定证据（仓储主管）
                      </h3>
                      <p className="text-sm text-purple-800">{order.quality_evidence}</p>
                      {order.quality_result && (
                        <p className="text-sm text-purple-700 mt-2 font-medium">
                          判定结果：{order.quality_result}
                        </p>
                      )}
                    </div>
                  )}
                  {order.location_evidence && (
                    <div className="bg-green-50 border border-green-200 rounded-xl p-5">
                      <h3 className="font-semibold text-green-900 mb-2 flex items-center gap-2">
                        <span>📍</span>
                        货位分配（运营经理）
                      </h3>
                      <p className="text-sm text-green-800">{order.location_evidence}</p>
                      {order.location_code && (
                        <p className="text-sm text-green-700 mt-2 font-mono">
                          货位号：{order.location_code}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === "tracks" && (
              <div>
                {order.tracks.length === 0 ? (
                  <div className="text-center py-12 text-gray-500">暂无处理轨迹</div>
                ) : (
                  <div>
                    <div className="mb-6 bg-gradient-to-r from-blue-50 via-purple-50 to-green-50 rounded-xl p-5">
                      <h4 className="font-semibold text-gray-800 mb-3 flex items-center gap-2">
                        <span>🔗</span>
                        责任链处理顺序
                      </h4>
                      <div className="flex items-center justify-between gap-2 text-sm">
                        {[
                          { role: "库管员", label: "退货入库", icon: "📥" },
                          { role: "仓储主管", label: "质检判定", icon: "🔍" },
                          { role: "运营经理", label: "货位分配", icon: "📍" },
                        ].map((s, idx) => {
                          const done = order.tracks.some((t) => t.handler_role === s.role);
                          return (
                            <div key={s.role} className="flex items-center gap-2 flex-1">
                              <div
                                className={`flex-1 text-center py-2 px-3 rounded-lg font-medium ${
                                  done
                                    ? stageBgColor(s.role) + " border-2"
                                    : "bg-gray-100 text-gray-400 border border-gray-200"
                                }`}
                              >
                                <div className="text-lg mb-1">{s.icon}</div>
                                <div>{s.role}</div>
                                <div className="text-xs mt-1 opacity-80">{s.label}</div>
                              </div>
                              {idx < 2 && <div className="text-gray-400 text-xl">→</div>}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="relative">
                      <div className="absolute left-5 top-3 bottom-3 w-0.5 bg-gradient-to-b from-blue-200 via-purple-200 to-green-200" />
                      <div className="space-y-6">
                        {order.tracks.map((track, index) => (
                          <div key={track.id} className="relative pl-14">
                            <div
                              className={`absolute left-0 top-1 w-10 h-10 rounded-full flex items-center justify-center text-lg shadow-sm border-2 ${stageBgColor(track.handler_role)}`}
                            >
                              {index === 0 ? "📥" : index === order.tracks.length - 1 ? "📍" : "🔍"}
                            </div>
                            <div className="bg-gray-50 rounded-xl p-4 border border-gray-100">
                              <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-medium text-gray-900">{track.action}</span>
                                  <span
                                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${STATUS_COLORS[track.to_status]}`}
                                  >
                                    {track.to_status}
                                  </span>
                                  <span
                                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${stageColor(track.handler_role)}`}
                                  >
                                    {track.handler_role}
                                  </span>
                                </div>
                                <span className="text-xs text-gray-500">
                                  {new Date(track.processed_at).toLocaleString("zh-CN")}
                                </span>
                              </div>
                              <div className="flex items-center gap-3 text-sm text-gray-600">
                                <span>👤 处理人：{track.handler_name}</span>
                              </div>
                              {track.comment && (
                                <div className="mt-3 pt-3 border-t border-gray-200">
                                  <p className="text-sm text-gray-700">
                                    <span className="text-gray-500">备注：</span>
                                    {track.comment}
                                  </p>
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeTab === "attachments" && (
              <div>
                {canUploadAttachment() && (
                  <div className="mb-6 border-2 border-dashed border-blue-200 rounded-xl p-6 bg-blue-50/50 hover:bg-blue-50 transition">
                    <div className="flex items-center justify-between flex-wrap gap-4">
                      <div>
                        <h4 className="font-semibold text-gray-800 mb-1 flex items-center gap-2">
                          <span className="text-xl">📎</span>
                          上传退货附件
                        </h4>
                        <p className="text-sm text-gray-500">
                          支持上传退货签收单、质检报告、照片等凭证文件，单个文件不超过 10MB
                        </p>
                      </div>
                      <label className="cursor-pointer">
                        <input
                          type="file"
                          className="hidden"
                          onChange={handleFileUpload}
                          disabled={uploading}
                        />
                        <span
                          className={`inline-flex items-center px-5 py-2.5 rounded-lg font-medium text-sm transition ${
                            uploading
                              ? "bg-gray-300 text-gray-500 cursor-not-allowed"
                              : "bg-blue-600 hover:bg-blue-700 text-white"
                          }`}
                        >
                          {uploading ? "上传中..." : "选择文件上传"}
                        </span>
                      </label>
                    </div>
                    {uploadError && (
                      <div className="mt-4 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
                        <span className="font-medium">上传失败：</span>
                        {uploadError}
                      </div>
                    )}
                    {uploadSuccess && (
                      <div className="mt-4 bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-lg text-sm">
                        ✓ {uploadSuccess}
                      </div>
                    )}
                  </div>
                )}

                {!canUploadAttachment() && order.attachments.length === 0 && (
                  <div className="mb-4 bg-amber-50 border border-amber-200 rounded-lg p-4 text-sm text-amber-700">
                    ⚠️ 当前状态下您无法上传附件，仅对应阶段的处理角色可上传
                  </div>
                )}

                <h4 className="font-semibold text-gray-800 mb-4 flex items-center gap-2">
                  <span>📁</span>
                  附件列表
                  <span className="text-xs text-gray-500 font-normal">
                    （共 {order.attachments.length} 个）
                  </span>
                </h4>

                {order.attachments.length === 0 ? (
                  <div className="text-center py-12 text-gray-500 bg-gray-50 rounded-xl border border-dashed border-gray-200">
                    <div className="text-4xl mb-3">📎</div>
                    <div>暂无附件</div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {order.attachments.map((att) => {
                      const name = att.file_name.toLowerCase();
                      const icon = name.endsWith(".pdf")
                        ? "📕"
                        : /\.(jpg|jpeg|png|gif|webp)$/.test(name)
                        ? "🖼️"
                        : /\.(xls|xlsx)$/.test(name)
                        ? "📊"
                        : "📄";
                      return (
                        <div
                          key={att.id}
                          className="border border-gray-200 rounded-xl p-4 hover:bg-gray-50 hover:border-blue-200 transition"
                        >
                          <div className="flex items-start gap-3">
                            <span className="text-2xl">{icon}</span>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-gray-900 truncate">
                                {att.file_name}
                              </p>
                              <p className="text-xs text-gray-500 mt-1">
                                {(att.file_size / 1024).toFixed(1)} KB
                              </p>
                              <p className="text-xs text-gray-400 mt-1">
                                {new Date(att.uploaded_at).toLocaleString("zh-CN")}
                              </p>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </AppLayout>
    </ProtectedRoute>
  );
}
