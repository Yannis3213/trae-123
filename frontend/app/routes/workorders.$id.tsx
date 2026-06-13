import { useEffect, useState } from "react";
import { useParams, useNavigate, Link } from "@remix-run/react";
import AppLayout from "~/components/AppLayout";
import { apiRequest } from "~/utils/api";
import {
  STATUS_MAP,
  MODULE_MAP,
  type WorkOrder,
  type EvidenceItem,
  type ReportUpdate,
  type DispatchUpdate,
  type VisitUpdate,
  type StatusUpdateRequest,
} from "~/types";

export default function WorkOrderDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [order, setOrder] = useState<WorkOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"report" | "dispatch" | "visit">("report");
  const [editing, setEditing] = useState(false);
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [targetStatus, setTargetStatus] = useState("");
  const [statusReason, setStatusReason] = useState("");
  const [auditNote, setAuditNote] = useState("");
  const [processing, setProcessing] = useState(false);

  const [reportForm, setReportForm] = useState<ReportUpdate>({
    reportSource: "",
    reportContent: "",
    leakType: "",
    leakLocation: "",
    reportEvidence: [],
  });

  const [dispatchForm, setDispatchForm] = useState<DispatchUpdate>({
    repairTeam: "",
    repairContent: "",
    materialUsed: "",
    repairEvidence: [],
    costAmount: 0,
  });

  const [visitForm, setVisitForm] = useState<VisitUpdate>({
    visitResult: "",
    customerSatisfaction: 5,
    visitEvidence: [],
  });

  const loadOrder = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const data = await apiRequest<WorkOrder>(`/workorders/${id}`);
      setOrder(data);

      setReportForm({
        reportSource: data.reportSource || "",
        reportContent: data.reportContent || "",
        leakType: data.leakType || "",
        leakLocation: data.leakLocation || "",
        reportEvidence: data.reportEvidence || [],
      });

      setDispatchForm({
        repairTeam: data.repairTeam || "",
        repairContent: data.repairContent || "",
        materialUsed: data.materialUsed || "",
        repairEvidence: data.repairEvidence || [],
        costAmount: data.costAmount || 0,
      });

      setVisitForm({
        visitResult: data.visitResult || "",
        customerSatisfaction: data.customerSatisfaction || 5,
        visitEvidence: data.visitEvidence || [],
      });
    } catch (err: any) {
      alert(err.message);
      navigate("/");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrder();
  }, [id]);

  const handleSaveReport = async () => {
    if (!order) return;
    setProcessing(true);
    try {
      const data = await apiRequest<WorkOrder>(`/workorders/${order.id}/report`, {
        method: "PUT",
        body: JSON.stringify(reportForm),
      });
      setOrder(data);
      setEditing(false);
      alert("报漏报修信息已保存");
    } catch (err: any) {
      alert(err.message);
    } finally {
      setProcessing(false);
    }
  };

  const handleSaveDispatch = async () => {
    if (!order) return;
    setProcessing(true);
    try {
      const data = await apiRequest<WorkOrder>(`/workorders/${order.id}/dispatch`, {
        method: "PUT",
        body: JSON.stringify(dispatchForm),
      });
      setOrder(data);
      setEditing(false);
      alert("抢修派单信息已保存");
    } catch (err: any) {
      alert(err.message);
    } finally {
      setProcessing(false);
    }
  };

  const handleSaveVisit = async () => {
    if (!order) return;
    setProcessing(true);
    try {
      const data = await apiRequest<WorkOrder>(`/workorders/${order.id}/visit`, {
        method: "PUT",
        body: JSON.stringify(visitForm),
      });
      setOrder(data);
      setEditing(false);
      alert("用户回访信息已保存");
    } catch (err: any) {
      alert(err.message);
    } finally {
      setProcessing(false);
    }
  };

  const handleStatusChange = async () => {
    if (!order || !targetStatus || !statusReason) return;
    setProcessing(true);
    try {
      const req: StatusUpdateRequest = {
        workOrderId: order.id,
        targetStatus: targetStatus as any,
        version: order.version,
        reason: statusReason,
        auditNote: auditNote,
        requiredEvidence: [],
      };

      const data = await apiRequest<WorkOrder>("/workorders/status", {
        method: "POST",
        body: JSON.stringify(req),
      });

      setOrder(data);
      setShowStatusModal(false);
      setStatusReason("");
      setAuditNote("");
      alert("状态已更新");
    } catch (err: any) {
      alert(err.message);
    } finally {
      setProcessing(false);
    }
  };

  const addEvidence = (type: "report" | "dispatch" | "visit") => {
    const newEvidence: EvidenceItem = {
      name: `证据${Date.now()}`,
      url: "#",
      type: "photo",
    };

    if (type === "report") {
      setReportForm({
        ...reportForm,
        reportEvidence: [...reportForm.reportEvidence, newEvidence],
      });
    } else if (type === "dispatch") {
      setDispatchForm({
        ...dispatchForm,
        repairEvidence: [...dispatchForm.repairEvidence, newEvidence],
      });
    } else {
      setVisitForm({
        ...visitForm,
        visitEvidence: [...visitForm.visitEvidence, newEvidence],
      });
    }
  };

  const removeEvidence = (type: "report" | "dispatch" | "visit", index: number) => {
    if (type === "report") {
      const arr = [...reportForm.reportEvidence];
      arr.splice(index, 1);
      setReportForm({ ...reportForm, reportEvidence: arr });
    } else if (type === "dispatch") {
      const arr = [...dispatchForm.repairEvidence];
      arr.splice(index, 1);
      setDispatchForm({ ...dispatchForm, repairEvidence: arr });
    } else {
      const arr = [...visitForm.visitEvidence];
      arr.splice(index, 1);
      setVisitForm({ ...visitForm, visitEvidence: arr });
    }
  };

  if (loading || !order) {
    return (
      <AppLayout>
        <div className="text-center py-12 text-gray-500">加载中...</div>
      </AppLayout>
    );
  }

  const getStatusBadgeClass = (status: string) => {
    switch (status) {
      case "pending_review":
        return "status-badge-pending";
      case "review_passed":
        return "status-badge-passed";
      case "synced":
        return "status-badge-synced";
      case "returned":
        return "status-badge-returned";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  const tabs = [
    { key: "report", label: "报漏报修", icon: "📞", verified: order.reportVerified },
    { key: "dispatch", label: "抢修派单", icon: "🔧", verified: order.dispatchVerified },
    { key: "visit", label: "用户回访", icon: "📱", verified: order.visitVerified },
  ];

  const availableStatusActions = () => {
    const actions: { value: string; label: string }[] = [];
    if (order.canApprove) {
      if (order.status === "pending_review") {
        actions.push({ value: "review_passed", label: "审核通过" });
      } else if (order.status === "review_passed") {
        actions.push({ value: "synced", label: "确认同步" });
      }
    }
    if (order.canReturn) {
      actions.push({ value: "returned", label: "退回补正" });
    }
    return actions;
  };

  return (
    <AppLayout>
      <div className="mb-6">
        <Link to="/" className="text-water-600 hover:text-water-800 mb-4 inline-block">
          ← 返回列表
        </Link>

        <div className="card p-6">
          <div className="flex items-start justify-between flex-wrap gap-4">
            <div>
              <div className="flex items-center gap-3">
                <h1 className="text-2xl font-bold">{order.orderNo}</h1>
                <span className={`badge ${getStatusBadgeClass(order.status)}`}>
                  {STATUS_MAP[order.status]?.label || order.status}
                </span>
                {order.isOverdue === 1 && (
                  <span className="badge bg-red-100 text-red-800">已逾期</span>
                )}
                {order.isTimeout === 1 && (
                  <span className="badge bg-orange-100 text-orange-800">已超时</span>
                )}
              </div>
              <div className="mt-2 text-gray-600">
                <span className="mr-4">客户: {order.customerName}</span>
                <span className="mr-4">电话: {order.customerPhone}</span>
                <span>版本: v{order.version}</span>
              </div>
              {order.batchNo && (
                <div className="mt-2 text-sm text-gray-500">
                  批次号: {order.batchNo} | 台账号: {order.ledgerNo} | 来源: {order.source}
                </div>
              )}
            </div>

            <div className="flex gap-2">
              {availableStatusActions().length > 0 && (
                <select
                  className="input !w-auto"
                  value={targetStatus}
                  onChange={(e) => {
                    setTargetStatus(e.target.value);
                    if (e.target.value) {
                      setShowStatusModal(true);
                    }
                  }}
                >
                  <option value="">状态操作</option>
                  {availableStatusActions().map((a) => (
                    <option key={a.value} value={a.value}>
                      {a.label}
                    </option>
                  ))}
                </select>
              )}
              {editing && activeTab === "report" && (
                <>
                  <button className="btn btn-secondary" onClick={() => setEditing(false)}>
                    取消编辑
                  </button>
                  <button
                    className="btn btn-primary"
                    onClick={handleSaveReport}
                    disabled={processing}
                  >
                    保存
                  </button>
                </>
              )}
              {editing && activeTab === "dispatch" && (
                <>
                  <button className="btn btn-secondary" onClick={() => setEditing(false)}>
                    取消编辑
                  </button>
                  <button
                    className="btn btn-primary"
                    onClick={handleSaveDispatch}
                    disabled={processing}
                  >
                    保存
                  </button>
                </>
              )}
              {editing && activeTab === "visit" && (
                <>
                  <button className="btn btn-secondary" onClick={() => setEditing(false)}>
                    取消编辑
                  </button>
                  <button
                    className="btn btn-primary"
                    onClick={handleSaveVisit}
                    disabled={processing}
                  >
                    保存
                  </button>
                </>
              )}
              {!editing && order.canEdit && (
                <button className="btn btn-primary" onClick={() => setEditing(true)}>
                  编辑{MODULE_MAP[activeTab]}
                </button>
              )}
            </div>
          </div>

          {!order.hasAllMaterials && order.missingMaterials && (
            <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-lg">
              <div className="text-red-700 font-medium mb-2">⚠️ 材料不齐全</div>
              <div className="text-sm text-red-600">
                缺少环节: {order.missingMaterials.join("、")}
              </div>
            </div>
          )}

          {order.exceptions && order.exceptions.length > 0 && (
            <div className="mt-4 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
              <div className="text-yellow-700 font-medium mb-2">⚠️ 异常记录 ({order.exceptions.length})</div>
              <div className="space-y-2">
                {order.exceptions.map((e) => (
                  <div key={e.id} className="text-sm">
                    <span className="text-yellow-800 font-medium">[{e.exceptionCode}]</span>
                    <span className="text-yellow-700 ml-2">{e.reason}</span>
                    <span className="text-yellow-500 ml-2 text-xs">
                      {e.module && `(${MODULE_MAP[e.module] || e.module})`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="card overflow-hidden">
            <div className="flex border-b border-gray-200">
              {tabs.map((tab) => (
                <button
                  key={tab.key}
                  className={`flex-1 px-6 py-4 text-center font-medium transition-colors relative ${
                    activeTab === tab.key
                      ? "text-water-600 border-b-2 border-water-600"
                      : "text-gray-500 hover:text-gray-700"
                  }`}
                  onClick={() => {
                    setActiveTab(tab.key as any);
                    setEditing(false);
                  }}
                >
                  <span className="mr-2">{tab.icon}</span>
                  {tab.label}
                  {tab.verified === 1 && (
                    <span className="ml-2 text-green-500">✓</span>
                  )}
                </button>
              ))}
            </div>

            <div className="p-6">
              {activeTab === "report" && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="label">报漏来源</label>
                      {editing ? (
                        <input
                          type="text"
                          className="input"
                          value={reportForm.reportSource}
                          onChange={(e) => setReportForm({ ...reportForm, reportSource: e.target.value })}
                        />
                      ) : (
                        <div className="py-2">{order.reportSource || "-"}</div>
                      )}
                    </div>
                    <div>
                      <label className="label">漏水类型</label>
                      {editing ? (
                        <select
                          className="input"
                          value={reportForm.leakType}
                          onChange={(e) => setReportForm({ ...reportForm, leakType: e.target.value })}
                        >
                          <option value="">请选择</option>
                          <option value="主管道漏损">主管道漏损</option>
                          <option value="支管漏损">支管漏损</option>
                          <option value="龙头漏水">龙头漏水</option>
                          <option value="消防栓漏损">消防栓漏损</option>
                          <option value="水表漏损">水表漏损</option>
                        </select>
                      ) : (
                        <div className="py-2">{order.leakType || "-"}</div>
                      )}
                    </div>
                    <div className="col-span-2">
                      <label className="label">漏水位置</label>
                      {editing ? (
                        <input
                          type="text"
                          className="input"
                          value={reportForm.leakLocation}
                          onChange={(e) => setReportForm({ ...reportForm, leakLocation: e.target.value })}
                        />
                      ) : (
                        <div className="py-2">{order.leakLocation || "-"}</div>
                      )}
                    </div>
                    <div className="col-span-2">
                      <label className="label">报漏内容</label>
                      {editing ? (
                        <textarea
                          className="input"
                          rows={3}
                          value={reportForm.reportContent}
                          onChange={(e) => setReportForm({ ...reportForm, reportContent: e.target.value })}
                        />
                      ) : (
                        <div className="py-2">{order.reportContent || "-"}</div>
                      )}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="label mb-0">证据材料 {reportForm.reportEvidence.length > 0 && `(${reportForm.reportEvidence.length})`}</label>
                      {editing && (
                        <button
                          className="text-sm text-water-600 hover:text-water-800"
                          onClick={() => addEvidence("report")}
                        >
                          + 添加证据
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-3 gap-3">
                      {reportForm.reportEvidence.map((ev, idx) => (
                        <div key={idx} className="border border-gray-200 rounded-lg p-3 relative">
                          <div className="text-sm font-medium">{ev.name}</div>
                          <div className="text-xs text-gray-500 mt-1">类型: {ev.type}</div>
                          {editing && (
                            <button
                              className="absolute top-2 right-2 text-red-500 text-sm"
                              onClick={() => removeEvidence("report", idx)}
                            >
                              ✕
                            </button>
                          )}
                        </div>
                      ))}
                      {reportForm.reportEvidence.length === 0 && (
                        <div className="col-span-3 text-center py-8 text-gray-400 border-2 border-dashed border-gray-200 rounded-lg">
                          暂无证据材料
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="pt-4 border-t border-gray-200">
                    <div className="grid grid-cols-2 gap-4 text-sm">
                      <div>
                        <span className="text-gray-500">报录人: </span>
                        <span>{order.reportByName || "-"}</span>
                      </div>
                      <div>
                        <span className="text-gray-500">报录时间: </span>
                        <span>{order.reportTime || "-"}</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === "dispatch" && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="label">维修班组</label>
                      {editing ? (
                        <input
                          type="text"
                          className="input"
                          value={dispatchForm.repairTeam}
                          onChange={(e) => setDispatchForm({ ...dispatchForm, repairTeam: e.target.value })}
                        />
                      ) : (
                        <div className="py-2">{order.repairTeam || "-"}</div>
                      )}
                    </div>
                    <div>
                      <label className="label">费用金额</label>
                      {editing ? (
                        <input
                          type="number"
                          className="input"
                          value={dispatchForm.costAmount}
                          onChange={(e) => setDispatchForm({ ...dispatchForm, costAmount: parseFloat(e.target.value) || 0 })}
                        />
                      ) : (
                        <div className="py-2">¥{order.costAmount?.toFixed(2) || "0.00"}</div>
                      )}
                    </div>
                    <div className="col-span-2">
                      <label className="label">维修内容</label>
                      {editing ? (
                        <textarea
                          className="input"
                          rows={3}
                          value={dispatchForm.repairContent}
                          onChange={(e) => setDispatchForm({ ...dispatchForm, repairContent: e.target.value })}
                        />
                      ) : (
                        <div className="py-2">{order.repairContent || "-"}</div>
                      )}
                    </div>
                    <div className="col-span-2">
                      <label className="label">材料使用明细</label>
                      {editing ? (
                        <textarea
                          className="input"
                          rows={3}
                          value={dispatchForm.materialUsed}
                          onChange={(e) => setDispatchForm({ ...dispatchForm, materialUsed: e.target.value })}
                          placeholder="如: DN50镀锌管2米, 生料带1卷..."
                        />
                      ) : (
                        <div className="py-2">{order.materialUsed || "-"}</div>
                      )}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="label mb-0">
                        维修证据 {dispatchForm.repairEvidence.length > 0 && `(${dispatchForm.repairEvidence.length})`}
                      </label>
                      {editing && (
                        <button
                          className="text-sm text-water-600 hover:text-water-800"
                          onClick={() => addEvidence("dispatch")}
                        >
                          + 添加证据
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-3 gap-3">
                      {dispatchForm.repairEvidence.map((ev, idx) => (
                        <div key={idx} className="border border-gray-200 rounded-lg p-3 relative">
                          <div className="text-sm font-medium">{ev.name}</div>
                          <div className="text-xs text-gray-500 mt-1">类型: {ev.type}</div>
                          {editing && (
                            <button
                              className="absolute top-2 right-2 text-red-500 text-sm"
                              onClick={() => removeEvidence("dispatch", idx)}
                            >
                              ✕
                            </button>
                          )}
                        </div>
                      ))}
                      {dispatchForm.repairEvidence.length === 0 && (
                        <div className="col-span-3 text-center py-8 text-gray-400 border-2 border-dashed border-gray-200 rounded-lg">
                          暂无维修证据
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="pt-4 border-t border-gray-200">
                    <div className="grid grid-cols-2 gap-4 text-sm">
                      <div>
                        <span className="text-gray-500">派单人: </span>
                        <span>{order.dispatchPersonName || "-"}</span>
                      </div>
                      <div>
                        <span className="text-gray-500">派单时间: </span>
                        <span>{order.dispatchTime || "-"}</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === "visit" && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="label">客户满意度</label>
                      {editing ? (
                        <div className="flex gap-2">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <button
                              key={star}
                              type="button"
                              className={`text-2xl ${
                                star <= visitForm.customerSatisfaction
                                  ? "text-yellow-400"
                                  : "text-gray-300"
                              }`}
                              onClick={() =>
                                setVisitForm({ ...visitForm, customerSatisfaction: star })
                              }
                            >
                              ★
                            </button>
                          ))}
                        </div>
                      ) : (
                        <div className="py-2 text-yellow-400 text-xl">
                          {"★".repeat(order.customerSatisfaction || 0)}
                          {"☆".repeat(5 - (order.customerSatisfaction || 0))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="label">回访结果</label>
                    {editing ? (
                      <textarea
                        className="input"
                        rows={4}
                        value={visitForm.visitResult}
                        onChange={(e) => setVisitForm({ ...visitForm, visitResult: e.target.value })}
                        placeholder="请输入回访结果，包括客户反馈、问题是否解决等"
                      />
                    ) : (
                      <div className="py-2">{order.visitResult || "-"}</div>
                    )}
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="label mb-0">
                        回访证据 {visitForm.visitEvidence.length > 0 && `(${visitForm.visitEvidence.length})`}
                      </label>
                      {editing && (
                        <button
                          className="text-sm text-water-600 hover:text-water-800"
                          onClick={() => addEvidence("visit")}
                        >
                          + 添加证据
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-3 gap-3">
                      {visitForm.visitEvidence.map((ev, idx) => (
                        <div key={idx} className="border border-gray-200 rounded-lg p-3 relative">
                          <div className="text-sm font-medium">{ev.name}</div>
                          <div className="text-xs text-gray-500 mt-1">类型: {ev.type}</div>
                          {editing && (
                            <button
                              className="absolute top-2 right-2 text-red-500 text-sm"
                              onClick={() => removeEvidence("visit", idx)}
                            >
                              ✕
                            </button>
                          )}
                        </div>
                      ))}
                      {visitForm.visitEvidence.length === 0 && (
                        <div className="col-span-3 text-center py-8 text-gray-400 border-2 border-dashed border-gray-200 rounded-lg">
                          暂无回访证据
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="pt-4 border-t border-gray-200">
                    <div className="grid grid-cols-2 gap-4 text-sm">
                      <div>
                        <span className="text-gray-500">回访人: </span>
                        <span>{order.visitPersonName || "-"}</span>
                      </div>
                      <div>
                        <span className="text-gray-500">回访时间: </span>
                        <span>{order.visitTime || "-"}</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="card p-6">
            <h3 className="text-lg font-bold mb-4">处理记录</h3>
            <div className="space-y-4">
              {order.records && order.records.length > 0 ? (
                order.records.map((record) => (
                  <div key={record.id} className="flex gap-4">
                    <div className="flex flex-col items-center">
                      <div className="w-8 h-8 rounded-full bg-water-100 text-water-600 flex items-center justify-center text-sm font-bold">
                        {record.operatorName?.charAt(0)}
                      </div>
                      <div className="flex-1 w-px bg-gray-200 mt-2"></div>
                    </div>
                    <div className="flex-1 pb-4">
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{record.operatorName}</span>
                        <span className="text-xs text-gray-500 bg-gray-100 px-2 py-0.5 rounded">
                          {record.operatorRoleName}
                        </span>
                        {record.module && (
                          <span className="text-xs text-water-600 bg-water-50 px-2 py-0.5 rounded">
                            {MODULE_MAP[record.module] || record.module}
                          </span>
                        )}
                      </div>
                      <div className="text-sm text-gray-600 mt-1">
                        {record.action === "create" && "创建工单"}
                        {record.action === "update_report" && "更新报漏报修信息"}
                        {record.action === "update_dispatch" && "更新抢修派单信息"}
                        {record.action === "update_visit" && "更新用户回访信息"}
                        {record.action === "approve" && "审核通过"}
                        {record.action === "confirm" && "确认同步"}
                        {record.action === "return" && "退回补正"}
                        {record.action === "reject" && "驳回"}
                        {record.action === "status_update" && "状态更新"}
                        {record.action === "import_create" && "批次导入创建"}
                        {record.fromStatus && record.toStatus && (
                          <span className="ml-2 text-gray-500">
                            ({STATUS_MAP[record.fromStatus]?.label || record.fromStatus} → {STATUS_MAP[record.toStatus]?.label || record.toStatus})
                          </span>
                        )}
                      </div>
                      {record.remarks && (
                        <div className="text-sm text-gray-500 mt-1">{record.remarks}</div>
                      )}
                      <div className="text-xs text-gray-400 mt-1">{record.createdAt}</div>
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-center py-8 text-gray-400">暂无处理记录</div>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="card p-6">
            <h3 className="text-lg font-bold mb-4">客户信息</h3>
            <div className="space-y-3">
              <div>
                <div className="text-sm text-gray-500">客户姓名</div>
                <div className="font-medium">{order.customerName || "-"}</div>
              </div>
              <div>
                <div className="text-sm text-gray-500">联系电话</div>
                <div className="font-medium">{order.customerPhone || "-"}</div>
              </div>
              <div>
                <div className="text-sm text-gray-500">客户地址</div>
                <div className="font-medium">{order.customerAddress || "-"}</div>
              </div>
              <div>
                <div className="text-sm text-gray-500">截止日期</div>
                <div className={`font-medium ${order.isOverdue ? "text-red-600" : ""}`}>
                  {order.dueDate || "-"}
                </div>
              </div>
            </div>
          </div>

          <div className="card p-6">
            <h3 className="text-lg font-bold mb-4">审计备注</h3>
            <div className="space-y-3 max-h-64 overflow-auto">
              {order.auditNotes && order.auditNotes.length > 0 ? (
                order.auditNotes.map((note) => (
                  <div key={note.id} className="p-3 bg-gray-50 rounded-lg">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-sm font-medium">{note.operatorName}</span>
                      <span className="text-xs text-gray-500 bg-gray-200 px-2 py-0.5 rounded">
                        {note.operatorRoleName}
                      </span>
                    </div>
                    <div className="text-sm text-gray-700">{note.note}</div>
                    <div className="text-xs text-gray-400 mt-1">{note.createdAt}</div>
                  </div>
                ))
              ) : (
                <div className="text-center py-4 text-gray-400 text-sm">暂无审计备注</div>
              )}
            </div>
          </div>

          <div className="card p-6">
            <h3 className="text-lg font-bold mb-4">流转信息</h3>
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-500">创建时间</span>
                <span className="text-sm">{order.createdAt}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-500">更新时间</span>
                <span className="text-sm">{order.updatedAt}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-500">当前处理人</span>
                <span className="text-sm font-medium text-water-600">
                  {order.currentHandlerName || "-"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-500">材料状态</span>
                <span className={`text-sm font-medium ${order.hasAllMaterials ? "text-green-600" : "text-red-600"}`}>
                  {order.hasAllMaterials ? "✓ 齐全" : "✗ 缺失"}
                </span>
              </div>
              {order.importDiff && (
                <div className="mt-4 pt-4 border-t border-gray-200">
                  <div className="text-sm text-gray-500 mb-2">导入差异</div>
                  <div className="text-xs text-gray-600 bg-gray-50 p-3 rounded-lg break-words">
                    {order.importDiff}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {showStatusModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl p-6 w-full max-w-md">
            <h3 className="text-lg font-bold mb-4">
              确认{targetStatus === "review_passed" ? "审核通过" : targetStatus === "returned" ? "退回补正" : "确认同步"}
            </h3>
            <div className="space-y-4">
              <div>
                <label className="label">工单号</label>
                <div className="py-2 font-mono">{order.orderNo}</div>
              </div>
              <div>
                <label className="label">当前版本</label>
                <div className="py-2">v{order.version}</div>
              </div>
              <div>
                <label className="label">处理原因 <span className="text-red-500">*</span></label>
                <textarea
                  className="input"
                  rows={3}
                  placeholder="请输入处理原因"
                  value={statusReason}
                  onChange={(e) => setStatusReason(e.target.value)}
                />
              </div>
              <div>
                <label className="label">审计备注</label>
                <textarea
                  className="input"
                  rows={2}
                  placeholder="可选：添加审计备注"
                  value={auditNote}
                  onChange={(e) => setAuditNote(e.target.value)}
                />
              </div>
              {!order.hasAllMaterials && targetStatus !== "returned" && (
                <div className="p-3 bg-red-50 text-red-600 rounded-lg text-sm">
                  ⚠️ 材料不齐全，缺少: {order.missingMaterials?.join("、")}
                  <br />将无法通过审核
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 mt-6">
              <button
                className="btn btn-secondary"
                onClick={() => {
                  setShowStatusModal(false);
                  setStatusReason("");
                  setAuditNote("");
                  setTargetStatus("");
                }}
              >
                取消
              </button>
              <button
                className="btn btn-primary"
                onClick={handleStatusChange}
                disabled={!statusReason || processing}
              >
                {processing ? "处理中..." : "确认"}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
