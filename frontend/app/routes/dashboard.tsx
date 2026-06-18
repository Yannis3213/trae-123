import type { ActionFunctionArgs, LoaderFunctionArgs, MetaFunction } from "@remix-run/node";
import { json, redirect } from "@remix-run/node";
import { Form, useLoaderData, useActionData, useNavigate, useNavigation } from "@remix-run/react";
import { useState, useEffect } from "react";
import type { InspectionOrder, MyQueue, SourceModule } from "~/api";
import { apiRequest } from "~/api";
import { requireUserSession, destroyUserSession } from "~/session.server";
import type { LoginResponse } from "~/api";

export const meta: MetaFunction = () => {
  return [
    { title: "冷链物流仓-月底集中处理温控巡检单系统 - 工作台" },
  ];
};

interface LoaderData {
  orders: InspectionOrder[];
  queue: MyQueue;
  user: LoginResponse["user"];
}

interface ActionData {
  error?: string;
  success?: string;
  createdId?: string;
}

export async function loader({ request }: LoaderFunctionArgs) {
  const { token, user } = await requireUserSession(request);

  const [orders, queue] = await Promise.all([
    apiRequest<InspectionOrder[]>("/inspection", token),
    apiRequest<MyQueue>("/inspection/queue/my", token),
  ]);

  return json<LoaderData>({ orders, queue, user });
}

export async function action({ request }: ActionFunctionArgs) {
  const formData = await request.formData();
  const intent = String(formData.get("intent") || "");

  if (intent === "logout") {
    return destroyUserSession(request);
  }

  if (intent === "create") {
    const { token, user } = await requireUserSession(request);

    const inspectionDate = String(formData.get("inspectionDate") || "");
    const warehouseName = String(formData.get("warehouseName") || "");
    const temperatureZone = String(formData.get("temperatureZone") || "");
    const targetTemperature = Number(formData.get("targetTemperature") || 0);
    const actualTemperatureStr = formData.get("actualTemperature");
    const actualTemperature = actualTemperatureStr ? Number(actualTemperatureStr) : undefined;
    const abnormalReason = formData.get("abnormalReason") ? String(formData.get("abnormalReason")) : undefined;
    const evidenceUrlsStr = String(formData.get("evidenceUrls") || "");
    const evidenceUrls = evidenceUrlsStr.split("\n").map((s) => s.trim()).filter(Boolean);
    const sourceModule = String(formData.get("sourceModule") || "") as SourceModule;

    if (!inspectionDate || !warehouseName || !temperatureZone || !targetTemperature || !sourceModule) {
      return json<ActionData>({ error: "请填写所有必填字段" }, { status: 400 });
    }

    try {
      const created = await apiRequest<InspectionOrder>("/inspection", token, {
        method: "POST",
        body: JSON.stringify({
          inspectionDate,
          warehouseName,
          temperatureZone,
          targetTemperature,
          actualTemperature,
          abnormalReason,
          evidenceUrls,
          sourceModule,
        }),
      });
      return json<ActionData>({ success: "巡检单创建成功", createdId: created.id });
    } catch (err: any) {
      return json<ActionData>({ error: err.message || "创建失败" }, { status: 400 });
    }
  }

  return json<ActionData>({ error: "未知操作" }, { status: 400 });
}

function getStatusTag(status: string) {
  const map: Record<string, string> = {
    "待审核": "tag-pending",
    "退回补正": "tag-correction",
    "审核通过": "tag-passed",
    "已同步": "tag-synced",
  };
  return map[status] || "tag-pending";
}

function getWarningTag(level: string) {
  const map: Record<string, string> = {
    "正常": "tag-warning-normal",
    "临期": "tag-warning-near",
    "逾期": "tag-warning-overdue",
  };
  return map[level] || "tag-warning-normal";
}

function OrderCard({ order }: { order: InspectionOrder }) {
  const navigate = useNavigate();
  return (
    <div
      className="card"
      style={{ padding: 16, cursor: "pointer", marginBottom: 12 }}
      onClick={() => navigate(`/orders/${order.id}`)}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 10 }}>
        <div style={{ fontSize: 14, fontWeight: 600, color: "#0f172a" }}>{order.orderNo}</div>
        <span className={`tag ${getStatusTag(order.status)}`}>{order.status}</span>
      </div>
      <div style={{ fontSize: 13, color: "#475569", marginBottom: 6 }}>
        {order.warehouseName} · {order.temperatureZone}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
        <span className={`tag ${getWarningTag(order.warningLevel)}`}>预警: {order.warningLevel}</span>
      </div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        <span className={`tag ${order.temperatureInspectionMatched ? "tag-match-yes" : "tag-match-no"}`}>
          温度巡检 {order.temperatureInspectionMatched ? "✓" : "✗"}
        </span>
        <span className={`tag ${order.deviationHandlingMatched ? "tag-match-yes" : "tag-match-no"}`}>
          偏差处置 {order.deviationHandlingMatched ? "✓" : "✗"}
        </span>
        <span className={`tag ${order.registrationMatched ? "tag-match-yes" : "tag-match-no"}`}>
          温控巡检单登记 {order.registrationMatched ? "✓" : "✗"}
        </span>
      </div>
    </div>
  );
}

function QueueColumn({ title, orders, color }: { title: string; orders: InspectionOrder[]; color: string }) {
  return (
    <div style={{ flex: 1, minWidth: 0 }}>
      <div style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "12px 16px",
        background: color,
        borderRadius: "8px 8px 0 0",
        border: "1px solid #e2e8f0",
        borderBottom: "none",
      }}>
        <span style={{ fontWeight: 600, fontSize: 14, color: "#0f172a" }}>{title}</span>
        <span style={{
          background: "#fff",
          padding: "2px 10px",
          borderRadius: 12,
          fontSize: 12,
          fontWeight: 600,
          color: "#475569",
        }}>
          {orders.length}
        </span>
      </div>
      <div style={{
        background: "#f8fafc",
        border: "1px solid #e2e8f0",
        borderRadius: "0 0 8px 8px",
        padding: 12,
        minHeight: 300,
        maxHeight: "calc(100vh - 380px)",
        overflowY: "auto",
      }}>
        {orders.length === 0 ? (
          <div className="empty-state" style={{ padding: "32px 16px" }}>暂无数据</div>
        ) : (
          orders.map((order) => <OrderCard key={order.id} order={order} />)
        )}
      </div>
    </div>
  );
}

function StatsCard({ label, value, color, bg }: { label: string; value: number; color: string; bg: string }) {
  return (
    <div className="card" style={{ padding: 20, flex: 1 }}>
      <div style={{ fontSize: 13, color: "#64748b", marginBottom: 8 }}>{label}</div>
      <div style={{
        fontSize: 28,
        fontWeight: 700,
        color: color,
        background: bg,
        display: "inline-block",
        padding: "4px 16px",
        borderRadius: 8,
      }}>
        {value}
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { orders, queue, user } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const navigate = useNavigate();
  const navigation = useNavigation();
  const [activeTab, setActiveTab] = useState<string>("queue");

  const isWarehouseKeeper = user.role === "warehouse_keeper";

  const totalCount = orders.length;
  const pendingCount = queue.pending.length;
  const nearCount = orders.filter((o) => o.warningLevel === "临期").length;
  const overdueCount = orders.filter((o) => o.warningLevel === "逾期").length;

  useEffect(() => {
    if (actionData?.success && actionData.createdId) {
      const timer = setTimeout(() => {
        navigate(`/orders/${actionData.createdId}`);
      }, 800);
      return () => clearTimeout(timer);
    }
  }, [actionData, navigate]);

  return (
    <div style={{ minHeight: "100vh", background: "#f0f4f8" }}>
      <header style={{
        background: "linear-gradient(135deg, #1e3a8a 0%, #1e40af 100%)",
        padding: "16px 32px",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        boxShadow: "0 2px 8px rgba(0,0,0,0.1)",
      }}>
        <div style={{ color: "#fff", fontSize: 18, fontWeight: 600 }}>
          冷链物流仓-月底集中处理温控巡检单系统
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div style={{ textAlign: "right" }}>
            <div style={{ color: "#fff", fontSize: 14, fontWeight: 500 }}>{user.name}</div>
            <div style={{ color: "rgba(255,255,255,0.7)", fontSize: 12 }}>{user.title}</div>
          </div>
          <Form method="post">
            <input type="hidden" name="intent" value="logout" />
            <button type="submit" className="btn btn-secondary" style={{ background: "rgba(255,255,255,0.15)", color: "#fff", borderColor: "rgba(255,255,255,0.3)" }}>
              退出登录
            </button>
          </Form>
        </div>
      </header>

      <main style={{ padding: 24 }}>
        {actionData?.success && (
          <div className="alert alert-success">{actionData.success}</div>
        )}
        {actionData?.error && (
          <div className="alert alert-error">{actionData.error}</div>
        )}

        <div style={{ display: "flex", gap: 16, marginBottom: 24 }}>
          <StatsCard label="巡检单总数" value={totalCount} color="#1e40af" bg="#eff6ff" />
          <StatsCard label="待我处理" value={pendingCount} color="#92400e" bg="#fef3c7" />
          <StatsCard label="临期" value={nearCount} color="#92400e" bg="#fef3c7" />
          <StatsCard label="逾期" value={overdueCount} color="#991b1b" bg="#fee2e2" />
        </div>

        <div style={{
          display: "flex",
          gap: 4,
          borderBottom: "2px solid #e2e8f0",
          marginBottom: 24,
        }}>
          {[
            { key: "queue", label: "我的队列" },
            { key: "all", label: "全部巡检单" },
            ...(isWarehouseKeeper ? [{ key: "create", label: "新建巡检单" }] : []),
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              style={{
                padding: "12px 24px",
                border: "none",
                background: "transparent",
                fontSize: 15,
                fontWeight: activeTab === tab.key ? 600 : 400,
                color: activeTab === tab.key ? "#2563eb" : "#64748b",
                borderBottom: activeTab === tab.key ? "2px solid #2563eb" : "2px solid transparent",
                marginBottom: -2,
                cursor: "pointer",
                transition: "all 0.2s",
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === "queue" && (
          <div style={{ display: "flex", gap: 16 }}>
            <QueueColumn title="待处理" orders={queue.pending} color="#fef3c7" />
            <QueueColumn title="处理中" orders={queue.inProgress} color="#dbeafe" />
            <QueueColumn title="已完成" orders={queue.done} color="#dcfce7" />
          </div>
        )}

        {activeTab === "all" && (
          <div className="card" style={{ overflow: "auto" }}>
            <table className="table">
              <thead>
                <tr>
                  <th>单号</th>
                  <th>仓库</th>
                  <th>温区</th>
                  <th>目标温度</th>
                  <th>实际温度</th>
                  <th>状态</th>
                  <th>预警</th>
                  <th>三方核对</th>
                  <th>证据</th>
                  <th>责任人</th>
                  <th>到期日</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {orders.length === 0 ? (
                  <tr>
                    <td colSpan={12}>
                      <div className="empty-state">暂无巡检单数据</div>
                    </td>
                  </tr>
                ) : (
                  orders.map((order) => (
                    <tr
                      key={order.id}
                      style={{ cursor: "pointer" }}
                      onClick={() => navigate(`/orders/${order.id}`)}
                    >
                      <td style={{ fontWeight: 500 }}>{order.orderNo}</td>
                      <td>{order.warehouseName}</td>
                      <td>{order.temperatureZone}</td>
                      <td>{order.targetTemperature}℃</td>
                      <td>{order.actualTemperature !== undefined ? `${order.actualTemperature}℃` : "-"}</td>
                      <td>
                        <span className={`tag ${getStatusTag(order.status)}`}>{order.status}</span>
                      </td>
                      <td>
                        <span className={`tag ${getWarningTag(order.warningLevel)}`}>{order.warningLevel}</span>
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                          <span className={`tag ${order.temperatureInspectionMatched ? "tag-match-yes" : "tag-match-no"}`}>
                            {order.temperatureInspectionMatched ? "✓" : "✗"}
                          </span>
                          <span className={`tag ${order.deviationHandlingMatched ? "tag-match-yes" : "tag-match-no"}`}>
                            {order.deviationHandlingMatched ? "✓" : "✗"}
                          </span>
                          <span className={`tag ${order.registrationMatched ? "tag-match-yes" : "tag-match-no"}`}>
                            {order.registrationMatched ? "✓" : "✗"}
                          </span>
                        </div>
                      </td>
                      <td>{order.hasEvidence ? "有" : "无"}</td>
                      <td>{order.responsiblePerson || "-"}</td>
                      <td>{order.dueDate || "-"}</td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-primary"
                          style={{ padding: "4px 12px", fontSize: 12 }}
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/orders/${order.id}`);
                          }}
                        >
                          查看
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === "create" && isWarehouseKeeper && (
          <div className="card" style={{ padding: 24, maxWidth: 720 }}>
            <div className="section-title" style={{ marginBottom: 24 }}>新建巡检单</div>
            <Form method="post">
              <input type="hidden" name="intent" value="create" />

              <div className="form-row">
                <label className="label">巡检日期 <span style={{ color: "#dc2626" }}>*</span></label>
                <input type="date" name="inspectionDate" className="input" required />
              </div>

              <div className="form-row">
                <label className="label">仓库名称 <span style={{ color: "#dc2626" }}>*</span></label>
                <input type="text" name="warehouseName" className="input" placeholder="请输入仓库名称" required />
              </div>

              <div className="form-row">
                <label className="label">温区 <span style={{ color: "#dc2626" }}>*</span></label>
                <select name="temperatureZone" className="select" required>
                  <option value="">请选择温区</option>
                  <option value="冷藏区(2-8℃)">冷藏区(2-8℃)</option>
                  <option value="冷冻区(-18℃以下)">冷冻区(-18℃以下)</option>
                </select>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                <div className="form-row">
                  <label className="label">目标温度(℃) <span style={{ color: "#dc2626" }}>*</span></label>
                  <input type="number" name="targetTemperature" className="input" step="0.1" placeholder="例如: 5" required />
                </div>
                <div className="form-row">
                  <label className="label">实际温度(℃)</label>
                  <input type="number" name="actualTemperature" className="input" step="0.1" placeholder="选填" />
                </div>
              </div>

              <div className="form-row">
                <label className="label">来源模块 <span style={{ color: "#dc2626" }}>*</span></label>
                <select name="sourceModule" className="select" required>
                  <option value="">请选择来源模块</option>
                  <option value="温度巡检">温度巡检</option>
                  <option value="偏差处置">偏差处置</option>
                  <option value="温控巡检单登记">温控巡检单登记</option>
                </select>
              </div>

              <div className="form-row">
                <label className="label">异常原因</label>
                <textarea name="abnormalReason" className="textarea" rows={3} placeholder="选填，请描述异常情况" />
              </div>

              <div className="form-row">
                <label className="label">证据链接</label>
                <textarea name="evidenceUrls" className="textarea" rows={4} placeholder="每行一个URL，选填" />
              </div>

              <div style={{ display: "flex", gap: 12, marginTop: 24 }}>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={navigation.state === "submitting"}
                >
                  {navigation.state === "submitting" ? "提交中..." : "创建巡检单"}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setActiveTab("queue")}
                >
                  取消
                </button>
              </div>
            </Form>
          </div>
        )}
      </main>
    </div>
  );
}
