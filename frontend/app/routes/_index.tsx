import { useState, useEffect } from "react";
import { useNavigate } from "@remix-run/react";
import Layout from "~/components/Layout";
import Modal from "~/components/Modal";
import {
  getApplications,
  getStatistics,
  acceptApplication,
  dispatchConstruction,
  finishConstruction,
  inspectApplication,
  requestCorrection,
  recordException,
  batchAccept,
  batchDispatch,
  batchCompleteConstruction,
  getApplicationDetail,
  getApplicationLogs,
  login,
  exportApplications,
} from "~/utils/api";
import {
  STATUS_MAP,
  STATUS_CLASS_MAP,
  PRIORITY_MAP,
  PRIORITY_CLASS_MAP,
  EXCEPTION_TYPE_MAP,
  OPERATION_TYPE_MAP,
  ROLE_MAP,
} from "~/types";
import type {
  MeterReplacementApplication,
  OperationLog,
  StatisticsData,
  BatchResultItem,
} from "~/types";

export default function Index() {
  const navigate = useNavigate();
  const [user, setUser] = useState<any>(null);
  const [currentRole, setCurrentRole] = useState("");
  const [loading, setLoading] = useState(false);
  const [applications, setApplications] = useState<MeterReplacementApplication[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [statistics, setStatistics] = useState<StatisticsData | null>(null);

  const [statusFilter, setStatusFilter] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [keyword, setKeyword] = useState("");
  const [overdueFilter, setOverdueFilter] = useState("");

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedApp, setSelectedApp] = useState<MeterReplacementApplication | null>(null);
  const [logs, setLogs] = useState<OperationLog[]>([]);
  const [detailModalOpen, setDetailModalOpen] = useState(false);

  const [actionModalOpen, setActionModalOpen] = useState(false);
  const [actionType, setActionType] = useState("");
  const [actionData, setActionData] = useState<any>({});
  const [actionLoading, setActionLoading] = useState(false);

  const [batchResultModalOpen, setBatchResultModalOpen] = useState(false);
  const [batchResults, setBatchResults] = useState<BatchResultItem[]>([]);
  const [batchActionType, setBatchActionType] = useState("");

  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [exportLoading, setExportLoading] = useState(false);

  useEffect(() => {
    const userStr = localStorage.getItem("user");
    const roleStr = localStorage.getItem("currentRole");
    if (!userStr) {
      navigate("/login");
      return;
    }
    const u = JSON.parse(userStr);
    setUser(u);
    setCurrentRole(roleStr || u.role);
  }, [navigate]);

  useEffect(() => {
    if (user) {
      loadData();
      loadStatistics();
    }
  }, [user, page, statusFilter, priorityFilter, keyword, overdueFilter]);

  const loadData = async () => {
    setLoading(true);
    try {
      const result = await getApplications({
        page,
        page_size: pageSize,
        status: statusFilter,
        priority: priorityFilter,
        keyword,
        is_overdue: overdueFilter,
      });
      if (result.success) {
        setApplications(result.data.items);
        setTotal(result.data.total);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const loadStatistics = async () => {
    try {
      const result = await getStatistics();
      if (result.success) {
        setStatistics(result.data);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const roleToUser: Record<string, string> = {
    admin: "admin",
    customer_service: "cs_zhang",
    construction: "construct_wang",
    inspector: "inspect_liu",
    operations: "ops_sun",
  };

  const handleRoleChange = async (role: string) => {
    const username = roleToUser[role];
    if (!username) return;

    try {
      const result = await login(username, "123456");
      if (result.success) {
        localStorage.setItem("token", result.data.token);
        localStorage.setItem("user", JSON.stringify(result.data.user));
        localStorage.setItem("currentRole", result.data.user.role);
        setUser(result.data.user);
        setCurrentRole(result.data.user.role);
        setSelectedIds([]);
        setSuccessMessage(`已切换为 ${result.data.user.real_name}（${ROLE_MAP[role]}）`);
        setTimeout(() => setSuccessMessage(""), 3000);
      } else {
        setErrorMessage(result.message);
      }
    } catch (err) {
      setErrorMessage("切换角色失败，请重试");
    }
  };

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedIds(applications.map((a) => a.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelectOne = (id: string, checked: boolean) => {
    if (checked) {
      setSelectedIds([...selectedIds, id]);
    } else {
      setSelectedIds(selectedIds.filter((i) => i !== id));
    }
  };

  const handleViewDetail = async (app: MeterReplacementApplication) => {
    setSelectedApp(app);
    setDetailModalOpen(true);
    try {
      const [detailResult, logsResult] = await Promise.all([
        getApplicationDetail(app.id),
        getApplicationLogs(app.id),
      ]);
      if (detailResult.success) {
        setSelectedApp(detailResult.data);
      }
      if (logsResult.success) {
        setLogs(logsResult.data);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const openActionModal = (type: string, app: MeterReplacementApplication) => {
    setActionType(type);
    setSelectedApp(app);
    setActionData({});
    setErrorMessage("");
    setActionModalOpen(true);
  };

  const handleAction = async () => {
    if (!selectedApp) return;
    setActionLoading(true);
    setErrorMessage("");

    try {
      const operatorId = user?.id || "";
      const operatorName = user?.real_name || "";

      let result;
      switch (actionType) {
        case "accept":
          result = await acceptApplication(selectedApp.id, {
            operator_id: operatorId,
            operator_name: operatorName,
            remark: actionData.remark,
          });
          break;
        case "dispatch":
          if (!actionData.construction_team) {
            setErrorMessage("材料不全：请选择施工队");
            setActionLoading(false);
            return;
          }
          result = await dispatchConstruction(selectedApp.id, {
            operator_id: operatorId,
            operator_name: operatorName,
            construction_team: actionData.construction_team,
            new_meter_no: actionData.new_meter_no,
            remark: actionData.remark,
          });
          break;
        case "finish_construction":
          result = await finishConstruction(selectedApp.id, {
            operator_id: operatorId,
            operator_name: operatorName,
            new_meter_no: actionData.new_meter_no,
            remark: actionData.remark,
          });
          break;
        case "inspect_pass":
          result = await inspectApplication(selectedApp.id, {
            operator_id: operatorId,
            operator_name: operatorName,
            result: "pass",
            remark: actionData.remark,
          });
          break;
        case "inspect_fail":
          result = await inspectApplication(selectedApp.id, {
            operator_id: operatorId,
            operator_name: operatorName,
            result: "fail",
            remark: actionData.remark,
          });
          break;
        case "correction":
          if (!actionData.correction_content?.trim()) {
            setErrorMessage("材料不全：补正内容不能为空");
            setActionLoading(false);
            return;
          }
          result = await requestCorrection(selectedApp.id, {
            operator_id: operatorId,
            operator_name: operatorName,
            correction_content: actionData.correction_content,
          });
          break;
        case "exception":
          if (!actionData.exception_type) {
            setErrorMessage("请选择异常类型");
            setActionLoading(false);
            return;
          }
          if (!actionData.exception_reason?.trim()) {
            setErrorMessage("异常原因不能为空");
            setActionLoading(false);
            return;
          }
          result = await recordException(selectedApp.id, {
            operator_id: operatorId,
            operator_name: operatorName,
            exception_type: actionData.exception_type,
            exception_reason: actionData.exception_reason,
            remark: actionData.remark,
          });
          break;
        default:
          return;
      }

      if (result.success) {
        setSuccessMessage(result.message);
        setTimeout(() => setSuccessMessage(""), 3000);
        setActionModalOpen(false);
        loadData();
        loadStatistics();
        if (detailModalOpen) {
          handleViewDetail(selectedApp);
        }
      } else {
        let errMsg = result.message;
        if (result.exception_type) {
          errMsg = `【${EXCEPTION_TYPE_MAP[result.exception_type] || result.exception_type}】${errMsg}`;
        }
        setErrorMessage(errMsg);
      }
    } catch (err: any) {
      setErrorMessage("操作失败，请重试");
    } finally {
      setActionLoading(false);
    }
  };

  const handleExport = async () => {
    setExportLoading(true);
    setErrorMessage("");
    try {
      await exportApplications();
      setSuccessMessage("导出成功");
      setTimeout(() => setSuccessMessage(""), 3000);
    } catch (err: any) {
      let errMsg = err?.message || "导出失败，请重试";
      if (err?.exception_type) {
        errMsg = `【${EXCEPTION_TYPE_MAP[err.exception_type] || err.exception_type}】${errMsg}`;
      }
      setErrorMessage(errMsg);
    } finally {
      setExportLoading(false);
    }
  };

  const handleBatchAction = async (action: string) => {
    if (selectedIds.length === 0) return;
    setBatchActionType(action);

    const operatorId = user?.id || "";
    const operatorName = user?.real_name || "";

    try {
      let result;
      if (action === "accept") {
        result = await batchAccept({
          ids: selectedIds,
          operator_id: operatorId,
          operator_name: operatorName,
          action,
        });
      } else if (action === "dispatch") {
        const team = prompt("请输入施工队名称：", "施工一队");
        if (!team) return;
        result = await batchDispatch({
          ids: selectedIds,
          operator_id: operatorId,
          operator_name: operatorName,
          action,
          construction_team: team,
        });
      } else if (action === "finish_construction") {
        result = await batchCompleteConstruction({
          ids: selectedIds,
          operator_id: operatorId,
          operator_name: operatorName,
          action,
        });
      }

      if (result?.success) {
        setBatchResults(result.data.results);
        setBatchResultModalOpen(true);
        setSelectedIds([]);
        loadData();
        loadStatistics();
      } else {
        let errMsg = result?.message || "批量操作失败";
        if (result?.exception_type) {
          errMsg = `【${EXCEPTION_TYPE_MAP[result.exception_type] || result.exception_type}】${errMsg}`;
        }
        setErrorMessage(errMsg);
      }
    } catch (err: any) {
      let errMsg = err?.message || "批量操作失败，请重试";
      if (err?.exception_type) {
        errMsg = `【${EXCEPTION_TYPE_MAP[err.exception_type] || err.exception_type}】${errMsg}`;
      }
      setErrorMessage(errMsg);
    }
  };

  const getActionTitle = () => {
    const titles: Record<string, string> = {
      accept: "受理申请",
      dispatch: "派单施工",
      finish_construction: "完成施工",
      inspect_pass: "验收通过",
      inspect_fail: "验收驳回",
      correction: "补正通知",
      exception: "记录异常",
    };
    return titles[actionType] || "操作";
  };

  const canDoAction = (action: string, app: MeterReplacementApplication) => {
    const roleActions: Record<string, string[]> = {
      admin: ["accept", "dispatch", "finish_construction", "inspect_pass", "inspect_fail", "correction", "exception"],
      customer_service: ["accept", "correction", "exception"],
      construction: ["dispatch", "finish_construction", "correction", "exception"],
      inspector: ["inspect_pass", "inspect_fail", "correction", "exception"],
      operations: ["accept", "correction", "exception"],
    };

    const statusActions: Record<string, string[]> = {
      pending_accept: ["accept", "correction", "exception"],
      accepted: ["dispatch", "correction", "exception"],
      under_construction: ["finish_construction", "correction", "exception"],
      pending_inspection: ["inspect_pass", "inspect_fail", "correction", "exception"],
      completed: [],
    };

    const role = currentRole;
    const roleAllowed = roleActions[role] || [];
    const statusAllowed = statusActions[app.status] || [];

    return roleAllowed.includes(action) && statusAllowed.includes(action);
  };

  const canBatchAction = (action: string) => {
    if (selectedIds.length === 0) return false;

    const roleBatchActions: Record<string, string[]> = {
      admin: ["accept", "dispatch", "finish_construction"],
      customer_service: ["accept"],
      construction: ["dispatch", "finish_construction"],
      inspector: [],
      operations: ["accept", "dispatch", "finish_construction"],
    };

    const role = currentRole;
    return (roleBatchActions[role] || []).includes(action);
  };

  const totalPages = Math.ceil(total / pageSize);

  if (!user) {
    return <div>加载中...</div>;
  }

  return (
    <Layout user={user} currentRole={currentRole} onRoleChange={handleRoleChange}>
      {errorMessage && (
        <div className="error-banner" onClick={() => setErrorMessage("")}>
          {errorMessage}
        </div>
      )}
      {successMessage && (
        <div className="success-banner" onClick={() => setSuccessMessage("")}>
          {successMessage}
        </div>
      )}

      <div className="stat-cards">
        <div className="stat-card">
          <div className="stat-card-title">待受理</div>
          <div className="stat-card-value">{statistics?.pending_accept || 0}</div>
        </div>
        <div className="stat-card">
          <div className="stat-card-title">施工中</div>
          <div className="stat-card-value">{statistics?.under_construction || 0}</div>
        </div>
        <div className="stat-card overdue">
          <div className="stat-card-title">逾期单据</div>
          <div className="stat-card-value">{statistics?.overdue || 0}</div>
        </div>
        <div className="stat-card completed">
          <div className="stat-card-title">已完成</div>
          <div className="stat-card-value">{statistics?.completed || 0}</div>
        </div>
      </div>

      <div className="filter-bar">
        <div className="filter-item">
          <label>状态：</label>
          <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}>
            <option value="">全部</option>
            <option value="pending_accept">待受理</option>
            <option value="accepted">已受理</option>
            <option value="under_construction">施工中</option>
            <option value="pending_inspection">待验收</option>
            <option value="completed">已完成</option>
          </select>
        </div>
        <div className="filter-item">
          <label>优先级：</label>
          <select value={priorityFilter} onChange={(e) => { setPriorityFilter(e.target.value); setPage(1); }}>
            <option value="">全部</option>
            <option value="low">低</option>
            <option value="normal">普通</option>
            <option value="high">高</option>
            <option value="urgent">紧急</option>
          </select>
        </div>
        <div className="filter-item">
          <label>逾期：</label>
          <select value={overdueFilter} onChange={(e) => { setOverdueFilter(e.target.value); setPage(1); }}>
            <option value="">全部</option>
            <option value="1">已逾期</option>
            <option value="0">未逾期</option>
          </select>
        </div>
        <div className="filter-item">
          <label>搜索：</label>
          <input
            type="text"
            placeholder="客户姓名/电话/申请编号"
            value={keyword}
            onChange={(e) => { setKeyword(e.target.value); setPage(1); }}
          />
        </div>
        <div className="quick-actions">
          <button className="btn" onClick={handleExport} disabled={exportLoading}>
            {exportLoading ? "导出中..." : "导出"}
          </button>
        </div>
      </div>

      {selectedIds.length > 0 && (
        <div className="batch-bar">
          <div className="batch-info">
            已选择 <strong>{selectedIds.length}</strong> 条记录
          </div>
          <div className="batch-actions">
            {canBatchAction("accept") && (
              <button className="btn btn-primary btn-sm" onClick={() => handleBatchAction("accept")}>
                批量受理
              </button>
            )}
            {canBatchAction("dispatch") && (
              <button className="btn btn-primary btn-sm" onClick={() => handleBatchAction("dispatch")}>
                批量派单
              </button>
            )}
            {canBatchAction("finish_construction") && (
              <button className="btn btn-success btn-sm" onClick={() => handleBatchAction("finish_construction")}>
                批量完工
              </button>
            )}
            <button className="btn btn-sm" onClick={() => setSelectedIds([])}>
              取消选择
            </button>
          </div>
        </div>
      )}

      <div className="table-container">
        <table>
          <thead>
            <tr>
              <th style={{ width: "40px" }}>
                <input
                  type="checkbox"
                  className="checkbox"
                  checked={selectedIds.length === applications.length && applications.length > 0}
                  onChange={handleSelectAll}
                />
              </th>
              <th>申请编号</th>
              <th>客户信息</th>
              <th>地址</th>
              <th>旧表编号</th>
              <th>状态</th>
              <th>优先级</th>
              <th>截止日期</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {applications.map((app) => (
              <tr key={app.id} className={selectedIds.includes(app.id) ? "selected" : ""}>
                <td>
                  <input
                    type="checkbox"
                    className="checkbox"
                    checked={selectedIds.includes(app.id)}
                    onChange={(e) => handleSelectOne(app.id, e.target.checked)}
                  />
                </td>
                <td>
                  <a
                    href="#"
                    onClick={(e) => { e.preventDefault(); handleViewDetail(app); }}
                    style={{ color: "#1890ff" }}
                  >
                    {app.application_no}
                  </a>
                </td>
                <td>
                  <div>{app.customer_name}</div>
                  <div style={{ fontSize: "12px", color: "#8c8c8c" }}>{app.customer_phone}</div>
                </td>
                <td style={{ maxWidth: "200px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {app.customer_address}
                </td>
                <td>{app.old_meter_no}</td>
                <td>
                  <span className={`badge ${STATUS_CLASS_MAP[app.status] || ""}`}>
                    {STATUS_MAP[app.status] || app.status}
                  </span>
                  {app.is_overdue === 1 && (
                    <span className="badge badge-overdue" style={{ marginLeft: "4px" }}>
                      逾期
                    </span>
                  )}
                </td>
                <td>
                  <span className={`badge ${PRIORITY_CLASS_MAP[app.priority] || ""}`}>
                    {PRIORITY_MAP[app.priority] || app.priority}
                  </span>
                </td>
                <td style={{ fontSize: "13px" }}>{app.deadline.split(" ")[0]}</td>
                <td>
                  <div className="action-buttons">
                    <button
                      className="btn btn-link btn-sm"
                      onClick={() => handleViewDetail(app)}
                    >
                      详情
                    </button>
                    {canDoAction("accept", app) && (
                      <button
                        className="btn btn-link btn-sm"
                        onClick={() => openActionModal("accept", app)}
                      >
                        受理
                      </button>
                    )}
                    {canDoAction("dispatch", app) && (
                      <button
                        className="btn btn-link btn-sm"
                        onClick={() => openActionModal("dispatch", app)}
                      >
                        派单
                      </button>
                    )}
                    {canDoAction("finish_construction", app) && (
                      <button
                        className="btn btn-link btn-sm"
                        onClick={() => openActionModal("finish_construction", app)}
                      >
                        完工
                      </button>
                    )}
                    {canDoAction("inspect_pass", app) && (
                      <button
                        className="btn btn-link btn-sm"
                        style={{ color: "#52c41a" }}
                        onClick={() => openActionModal("inspect_pass", app)}
                      >
                        验收通过
                      </button>
                    )}
                    {canDoAction("exception", app) && (
                      <button
                        className="btn btn-link btn-sm"
                        style={{ color: "#ff4d4f" }}
                        onClick={() => openActionModal("exception", app)}
                      >
                        异常
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {applications.length === 0 && (
              <tr>
                <td colSpan={9} className="empty-state">
                  暂无数据
                </td>
              </tr>
            )}
          </tbody>
        </table>

        <div className="pagination">
          <span className="pagination-info">共 {total} 条，第 {page}/{totalPages || 1} 页</span>
          <button className="btn btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            上一页
          </button>
          <button
            className="btn btn-sm"
            disabled={page >= totalPages}
            onClick={() => setPage(page + 1)}
          >
            下一页
          </button>
        </div>
      </div>

      <Modal
        title={`申请详情 - ${selectedApp?.application_no || ""}`}
        open={detailModalOpen}
        onClose={() => {
          setDetailModalOpen(false);
          loadData();
          loadStatistics();
        }}
        width={700}
        footer={
          <div className="modal-footer">
            <button className="btn" onClick={() => {
              setDetailModalOpen(false);
              loadData();
              loadStatistics();
            }}>
              关闭
            </button>
            {selectedApp && canDoAction("correction", selectedApp) && (
              <button
                className="btn btn-warning"
                onClick={() => {
                  setDetailModalOpen(false);
                  openActionModal("correction", selectedApp);
                }}
              >
                补正通知
              </button>
            )}
            {selectedApp && canDoAction("accept", selectedApp) && (
              <button
                className="btn btn-primary"
                onClick={() => {
                  setDetailModalOpen(false);
                  openActionModal("accept", selectedApp);
                }}
              >
                受理
              </button>
            )}
            {selectedApp && canDoAction("dispatch", selectedApp) && (
              <button
                className="btn btn-primary"
                onClick={() => {
                  setDetailModalOpen(false);
                  openActionModal("dispatch", selectedApp);
                }}
              >
                派单
              </button>
            )}
            {selectedApp && canDoAction("finish_construction", selectedApp) && (
              <button
                className="btn btn-success"
                onClick={() => {
                  setDetailModalOpen(false);
                  openActionModal("finish_construction", selectedApp);
                }}
              >
                完工
              </button>
            )}
            {selectedApp && canDoAction("inspect_pass", selectedApp) && (
              <button
                className="btn btn-success"
                onClick={() => {
                  setDetailModalOpen(false);
                  openActionModal("inspect_pass", selectedApp);
                }}
              >
                验收通过
              </button>
            )}
          </div>
        }
      >
        {selectedApp && (
          <>
            <div className="detail-section">
              <div className="detail-section-title">基本信息</div>
              <div className="detail-grid">
                <div className="detail-item">
                  <span className="detail-label">申请编号：</span>
                  <span className="detail-value">{selectedApp.application_no}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">状态：</span>
                  <span className="detail-value">
                    <span className={`badge ${STATUS_CLASS_MAP[selectedApp.status] || ""}`}>
                      {STATUS_MAP[selectedApp.status]}
                    </span>
                    {selectedApp.is_overdue === 1 && (
                      <span className="badge badge-overdue" style={{ marginLeft: "4px" }}>
                        逾期
                      </span>
                    )}
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">优先级：</span>
                  <span className="detail-value">
                    <span className={`badge ${PRIORITY_CLASS_MAP[selectedApp.priority] || ""}`}>
                      {PRIORITY_MAP[selectedApp.priority]}
                    </span>
                  </span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">截止日期：</span>
                  <span className="detail-value">{selectedApp.deadline}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">申请人：</span>
                  <span className="detail-value">{selectedApp.applicant_name}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">创建时间：</span>
                  <span className="detail-value">{selectedApp.created_at}</span>
                </div>
              </div>
            </div>

            <div className="detail-section">
              <div className="detail-section-title">客户信息</div>
              <div className="detail-grid">
                <div className="detail-item">
                  <span className="detail-label">客户姓名：</span>
                  <span className="detail-value">{selectedApp.customer_name}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">联系电话：</span>
                  <span className="detail-value">{selectedApp.customer_phone}</span>
                </div>
                <div className="detail-item" style={{ gridColumn: "span 2" }}>
                  <span className="detail-label">客户地址：</span>
                  <span className="detail-value">{selectedApp.customer_address}</span>
                </div>
              </div>
            </div>

            <div className="detail-section">
              <div className="detail-section-title">表具信息</div>
              <div className="detail-grid">
                <div className="detail-item">
                  <span className="detail-label">旧表编号：</span>
                  <span className="detail-value">{selectedApp.old_meter_no}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">新表编号：</span>
                  <span className="detail-value">{selectedApp.new_meter_no || "-"}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">表具类型：</span>
                  <span className="detail-value">{selectedApp.meter_type}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">施工队：</span>
                  <span className="detail-value">{selectedApp.construction_team || "-"}</span>
                </div>
                <div className="detail-item" style={{ gridColumn: "span 2" }}>
                  <span className="detail-label">更换原因：</span>
                  <span className="detail-value">{selectedApp.replacement_reason}</span>
                </div>
              </div>
            </div>

            <div className="detail-section">
              <div className="detail-section-title">进度信息</div>
              <div className="detail-grid">
                <div className="detail-item">
                  <span className="detail-label">受理人：</span>
                  <span className="detail-value">{selectedApp.accepted_by || "-"}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">受理时间：</span>
                  <span className="detail-value">{selectedApp.accepted_at || "-"}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">施工开始：</span>
                  <span className="detail-value">{selectedApp.construction_start_at || "-"}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">施工完成：</span>
                  <span className="detail-value">{selectedApp.construction_finish_at || "-"}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">验收人：</span>
                  <span className="detail-value">{selectedApp.inspector || "-"}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">验收结果：</span>
                  <span className="detail-value">{selectedApp.inspection_result || "-"}</span>
                </div>
              </div>
            </div>

            <div className="detail-section">
              <div className="detail-section-title">操作记录</div>
              <div className="timeline">
                {logs.map((log) => (
                  <div
                    key={log.id}
                    className={`timeline-item ${log.operation_type === "exception" ? "exception" : ""} ${log.operation_type === "correction" ? "correction" : ""}`}
                  >
                    <div className="timeline-dot"></div>
                    <div className="timeline-content">
                      <span className="timeline-operator">{log.operator_name}</span>
                      <span>{OPERATION_TYPE_MAP[log.operation_type] || log.operation_type}</span>
                      {log.from_status && log.to_status && log.from_status !== log.to_status && (
                        <span style={{ marginLeft: "8px", color: "#8c8c8c" }}>
                          （{STATUS_MAP[log.from_status]} → {STATUS_MAP[log.to_status]}）
                        </span>
                      )}
                      {log.exception_type && (
                        <span style={{ marginLeft: "8px", color: "#ff4d4f" }}>
                          【{EXCEPTION_TYPE_MAP[log.exception_type] || log.exception_type}】
                        </span>
                      )}
                      <div className="timeline-time">{log.created_at}</div>
                      {log.remark && (
                        <div className="timeline-remark">{log.remark}</div>
                      )}
                      {log.exception_reason && (
                        <div className="timeline-exception">异常原因：{log.exception_reason}</div>
                      )}
                      {log.correction_content && (
                        <div className="timeline-correction">补正内容：{log.correction_content}</div>
                      )}
                    </div>
                  </div>
                ))}
                {logs.length === 0 && <div style={{ color: "#bfbfbf" }}>暂无操作记录</div>}
              </div>
            </div>
          </>
        )}
      </Modal>

      <Modal
        title={getActionTitle()}
        open={actionModalOpen}
        onClose={() => {
          setActionModalOpen(false);
          setErrorMessage("");
          loadData();
          loadStatistics();
          if (detailModalOpen && selectedApp) {
            handleViewDetail(selectedApp);
          }
        }}
        onOk={handleAction}
        okText="确认"
        okDisabled={actionLoading}
      >
        {errorMessage && <div className="error-banner">{errorMessage}</div>}

        <div className="detail-section">
          <div className="detail-grid">
            <div className="detail-item">
              <span className="detail-label">申请编号：</span>
              <span className="detail-value">{selectedApp?.application_no}</span>
            </div>
            <div className="detail-item">
              <span className="detail-label">当前状态：</span>
              <span className="detail-value">
                <span className={`badge ${STATUS_CLASS_MAP[selectedApp?.status || ""] || ""}`}>
                  {STATUS_MAP[selectedApp?.status || ""]}
                </span>
              </span>
            </div>
          </div>
        </div>

        {actionType === "dispatch" && (
          <>
            <div className="form-group">
              <label className="form-label required">施工队</label>
              <select
                className="form-select"
                value={actionData.construction_team || ""}
                onChange={(e) => setActionData({ ...actionData, construction_team: e.target.value })}
              >
                <option value="">请选择施工队</option>
                <option value="施工一队">施工一队</option>
                <option value="施工二队">施工二队</option>
                <option value="施工三队">施工三队</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">新表编号</label>
              <input
                type="text"
                className="form-input"
                placeholder="请输入新表编号（可选）"
                value={actionData.new_meter_no || ""}
                onChange={(e) => setActionData({ ...actionData, new_meter_no: e.target.value })}
              />
            </div>
          </>
        )}

        {actionType === "finish_construction" && (
          <div className="form-group">
            <label className="form-label">新表编号</label>
            <input
              type="text"
              className="form-input"
              placeholder="请输入新表编号（可选）"
              value={actionData.new_meter_no || ""}
              onChange={(e) => setActionData({ ...actionData, new_meter_no: e.target.value })}
            />
          </div>
        )}

        {actionType === "correction" && (
          <div className="form-group">
            <label className="form-label required">补正内容</label>
            <textarea
              className="form-textarea"
              placeholder="请输入需要补正的材料或内容..."
              value={actionData.correction_content || ""}
              onChange={(e) => setActionData({ ...actionData, correction_content: e.target.value })}
            />
            <div className="form-hint">补正通知将留痕记录，客户可在通知中心查看</div>
          </div>
        )}

        {actionType === "exception" && (
          <>
            <div className="form-group">
              <label className="form-label required">异常类型</label>
              <select
                className="form-select"
                value={actionData.exception_type || ""}
                onChange={(e) => setActionData({ ...actionData, exception_type: e.target.value })}
              >
                <option value="">请选择异常类型</option>
                <option value="material">材料问题</option>
                <option value="permission">权限问题</option>
                <option value="deadline">时限问题</option>
                <option value="status">状态问题</option>
                <option value="other">其他问题</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label required">异常原因</label>
              <textarea
                className="form-textarea"
                placeholder="请详细描述异常原因..."
                value={actionData.exception_reason || ""}
                onChange={(e) => setActionData({ ...actionData, exception_reason: e.target.value })}
              />
            </div>
          </>
        )}

        {(actionType === "accept" || actionType === "inspect_pass" || actionType === "inspect_fail" || actionType === "finish_construction" || actionType === "dispatch") && (
          <div className="form-group">
            <label className="form-label">备注</label>
            <textarea
              className="form-textarea"
              placeholder="请输入备注信息（可选）"
              value={actionData.remark || ""}
              onChange={(e) => setActionData({ ...actionData, remark: e.target.value })}
            />
          </div>
        )}

        {actionLoading && <div style={{ textAlign: "center", color: "#8c8c8c" }}>处理中...</div>}
      </Modal>

      <Modal
        title={`批量操作结果${batchResults[0]?.batch_id ? `（批次：${batchResults[0].batch_id.substring(0, 13)}...）` : ""}`}
        open={batchResultModalOpen}
        onClose={() => {
          setBatchResultModalOpen(false);
          loadData();
          loadStatistics();
          if (detailModalOpen && selectedApp) {
            handleViewDetail(selectedApp);
          }
        }}
        width={650}
      >
        <div className="detail-section">
          <div className="detail-grid">
            <div className="detail-item">
              <span className="detail-label">批次ID：</span>
              <span className="detail-value" style={{ fontSize: "12px", color: "#666" }}>
                {batchResults[0]?.batch_id || "-"}
              </span>
            </div>
            <div className="detail-item">
              <span className="detail-label">总计：</span>
              <span className="detail-value">{batchResults.length} 条</span>
            </div>
            <div className="detail-item">
              <span className="detail-label">成功：</span>
              <span className="detail-value" style={{ color: "#52c41a" }}>
                {batchResults.filter((r) => r.success).length} 条
              </span>
            </div>
            <div className="detail-item">
              <span className="detail-label">失败：</span>
              <span className="detail-value" style={{ color: "#ff4d4f" }}>
                {batchResults.filter((r) => !r.success).length} 条
              </span>
            </div>
          </div>
        </div>

        <div className="section-title">
          审计追溯明细
          <span style={{ fontSize: "12px", color: "#888", marginLeft: "8px" }}>
            点击申请单号可跳转详情并查看操作记录
          </span>
        </div>
        <div style={{ maxHeight: "360px", overflowY: "auto", border: "1px solid #f0f0f0", borderRadius: "4px" }}>
          {batchResults.map((item) => (
            <div
              key={item.id}
              className={`batch-result-item ${item.success ? "success" : "failed"}`}
              style={{ padding: "12px 16px" }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "8px" }}>
                <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                  <span
                    style={{
                      fontWeight: "bold",
                      cursor: "pointer",
                      color: "#1890ff",
                      textDecoration: "underline",
                    }}
                    onClick={async () => {
                      const app = applications?.items?.find?.(
                        (a) => a.id === item.id || a.application_no === item.application_no
                      );
                      if (app) {
                        setBatchResultModalOpen(false);
                        setDetailModalOpen(false);
                        await new Promise((r) => setTimeout(r, 50));
                        handleViewDetail(app);
                        loadData();
                        loadStatistics();
                      }
                    }}
                    title="点击查看详情与操作记录"
                  >
                    🔗 {item.application_no}
                  </span>
                  <span style={{ fontSize: "12px", color: "#888" }}>
                    审计ID: {item.log_id?.substring(0, 8)}...
                    {item.status_summary && (
                      <span style={{ marginLeft: "12px" }}>
                        状态: {item.status_summary}
                      </span>
                    )}
                  </span>
                </div>
                <div style={{ textAlign: "right", display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "4px" }}>
                  <span
                    className={`badge ${item.success ? "status-completed" : "status-rejected"}`}
                    style={{
                      padding: "4px 10px",
                      fontSize: "13px",
                      background: item.success ? "transparent" : "#fff1f0",
                      border: item.success ? "1px solid #b7eb8f" : "1px solid #ffa39e",
                    }}
                  >
                    {item.success ? "✓ 处理成功" : "✗ 处理失败"}
                  </span>
                  {item.error_type && (
                    <span
                      className="badge"
                      style={{
                        padding: "2px 8px",
                        fontSize: "11px",
                        background: item.error_type === "deadline" ? "#fff7e6"
                          : item.error_type === "material" ? "#e6f7ff"
                          : item.error_type === "permission" ? "#f9f0ff"
                          : item.error_type === "status" ? "#fff0f6"
                          : "#f5f5f5",
                        border: item.error_type === "deadline" ? "1px solid #ffd591"
                          : item.error_type === "material" ? "1px solid #91d5ff"
                          : item.error_type === "permission" ? "1px solid #d3adf7"
                          : item.error_type === "status" ? "1px solid #ffadd2"
                          : "1px solid #d9d9d9",
                        color: item.error_type === "deadline" ? "#d46b08"
                          : item.error_type === "material" ? "#096dd9"
                          : item.error_type === "permission" ? "#531dab"
                          : item.error_type === "status" ? "#c41d7f"
                          : "#595959",
                      }}
                    >
                      {EXCEPTION_TYPE_MAP[item.error_type] || item.error_type}
                    </span>
                  )}
                </div>
              </div>
              {item.error_message && (
                <div
                  style={{
                    marginTop: "8px",
                    padding: "8px 12px",
                    background: "#fffbe6",
                    border: "1px solid #ffe58f",
                    borderRadius: "4px",
                    fontSize: "13px",
                    color: "#ad6800",
                  }}
                >
                  ⚠️ 失败原因：{item.error_message}
                </div>
              )}
            </div>
          ))}
        </div>
      </Modal>
    </Layout>
  );
}
