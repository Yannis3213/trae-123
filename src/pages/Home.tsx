import { createSignal, createEffect, For, Show } from "solid-js";
import { useNavigate } from "@solidjs/router";
import { api, clearToken } from "../lib/api";

interface User {
  id: number;
  username: string;
  name: string;
  role: string;
}

interface Assessment {
  id: number;
  student_name: string;
  student_id: string;
  grade: string;
  subject: string;
  assessment_name: string;
  assessment_date: string;
  due_date: string;
  score: number;
  suggestion: string;
  status: string;
  sign_status: string;
  abnormal_reason: string;
  correction_note: string;
  creator_name: string;
  handler_name: string;
  reviewer_name: string;
  created_at: string;
  handled_at: string | null;
  reviewed_at: string | null;
  attachments?: Attachment[];
  tracks?: ProcessTrack[];
}

interface Attachment {
  id: number;
  type: string;
  file_name: string;
  file_url: string;
  uploader_name: string;
  created_at: string;
}

interface ProcessTrack {
  id: number;
  action: string;
  operator_name: string;
  operator_role: string;
  remark: string;
  from_status: string;
  to_status: string;
  created_at: string;
}

interface BatchResultItem {
  id: number;
  student_name: string;
  student_id: string;
  assessment: string;
  from_status: string;
  to_status?: string;
  success: boolean;
  error_code?: string;
  message: string;
  detail?: string;
}

interface Stats {
  to_sign: number;
  abnormal: number;
  signed: number;
  total: number;
}

const statusMap: Record<string, string> = {
  pending: "待处理",
  normal: "正常",
  lack_material: "缺料",
  overdue: "逾期",
  returned: "退回",
  completed: "已完成",
};

const statusColorMap: Record<string, string> = {
  pending: "#9ca3af",
  normal: "#10b981",
  lack_material: "#f59e0b",
  overdue: "#ef4444",
  returned: "#e11d48",
  completed: "#059669",
};

const signStatusMap: Record<string, string> = {
  to_sign: "待签收",
  abnormal: "异常回传",
  signed: "签收完成",
};

const roleMap: Record<string, string> = {
  admin: "管理员",
  teacher: "教务老师",
  homeroom: "班主任",
  principal: "校区校长",
};

export default function Home() {
  const navigate = useNavigate();
  const [user, setUser] = createSignal<User | null>(null);
  const [assessments, setAssessments] = createSignal<Assessment[]>([]);
  const [stats, setStats] = createSignal<Stats>({
    to_sign: 0,
    abnormal: 0,
    signed: 0,
    total: 0,
  });
  const [selectedId, setSelectedId] = createSignal<number | null>(null);
  const [selectedDetail, setSelectedDetail] = createSignal<Assessment | null>(
    null
  );
  const [selectedIds, setSelectedIds] = createSignal<number[]>([]);

  const [signStatus, setSignStatus] = createSignal("");
  const [status, setStatus] = createSignal("");
  const [grade, setGrade] = createSignal("");
  const [subject, setSubject] = createSignal("");
  const [keyword, setKeyword] = createSignal("");
  const [page, setPage] = createSignal(1);
  const [total, setTotal] = createSignal(0);

  const [showCreateModal, setShowCreateModal] = createSignal(false);
  const [showHandleModal, setShowHandleModal] = createSignal(false);
  const [handleAction, setHandleAction] = createSignal("");
  const [showBatchResult, setShowBatchResult] = createSignal(false);
  const [batchResults, setBatchResults] = createSignal<BatchResultItem[]>([]);
  const [batchSummary, setBatchSummary] = createSignal({ success: 0, fail: 0, total: 0, action: "" });
  const [showEditModal, setShowEditModal] = createSignal(false);
  const [showCorrectionModal, setShowCorrectionModal] = createSignal(false);
  const [loading, setLoading] = createSignal(false);
  const [message, setMessage] = createSignal({ text: "", type: "" });

  createEffect(() => {
    const userStr = localStorage.getItem("user");
    if (userStr) {
      setUser(JSON.parse(userStr));
    }
  });

  createEffect(() => {
    if (user()) {
      loadData();
      loadStats();
    }
  });

  const loadData = async () => {
    try {
      const res: any = await api.getAssessments({
        sign_status: signStatus(),
        status: status(),
        grade: grade(),
        subject: subject(),
        keyword: keyword(),
        page: page(),
        page_size: 10,
      });
      setAssessments(res.items);
      setTotal(res.total);
    } catch (err: any) {
      showMessage(err.message, "error");
    }
  };

  const loadStats = async () => {
    try {
      const res: any = await api.getAssessmentStats();
      setStats(res);
    } catch (err) {
      console.error(err);
    }
  };

  const loadDetail = async (id: number) => {
    try {
      const res: any = await api.getAssessmentDetail(id);
      setSelectedDetail(res);
    } catch (err) {
      console.error(err);
    }
  };

  const showMessage = (text: string, type: string = "success") => {
    setMessage({ text, type });
    setTimeout(() => setMessage({ text: "", type: "" }), 3000);
  };

  const handleSelect = (id: number) => {
    setSelectedId(id);
    loadDetail(id);
  };

  const handleCheckbox = (id: number, checked: boolean) => {
    if (checked) {
      setSelectedIds([...selectedIds(), id]);
    } else {
      setSelectedIds(selectedIds().filter((i) => i !== id));
    }
  };

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedIds(assessments().map((a) => a.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleLogout = () => {
    clearToken();
    localStorage.removeItem("user");
    navigate("/login");
  };

  const roleAccounts = [
    { username: "teacher1", name: "李老师", role: "teacher", label: "教务老师" },
    { username: "homeroom1", name: "王班主任", role: "homeroom", label: "班主任" },
    { username: "principal1", name: "张校长", role: "principal", label: "校区校长" },
    { username: "admin", name: "系统管理员", role: "admin", label: "管理员" },
  ];

  const switchRole = async (username: string) => {
    try {
      const res: any = await api.login(username, "123456");
      localStorage.setItem("token", res.token);
      localStorage.setItem("user", JSON.stringify(res.user));
      setUser(res.user);
      setSelectedId(null);
      setSelectedDetail(null);
      setSelectedIds([]);
      loadData();
      loadStats();
    } catch (err: any) {
      showMessage(err.message, "error");
    }
  };

  const handleTabClick = (tab: string) => {
    if (tab === "to_sign") {
      setSignStatus("to_sign");
    } else if (tab === "abnormal") {
      setSignStatus("abnormal");
    } else if (tab === "signed") {
      setSignStatus("signed");
    } else {
      setSignStatus("");
    }
    setPage(1);
    loadData();
  };

  const canCreate = () => {
    const u = user();
    return u && (u.role === "teacher" || u.role === "admin");
  };

  const canHandle = () => {
    const u = user();
    return u && (u.role === "homeroom" || u.role === "admin");
  };

  const canReview = () => {
    const u = user();
    return u && (u.role === "principal" || u.role === "admin");
  };

  const canEdit = (item: Assessment) => {
    const u = user();
    if (!u) return false;
    if (u.role === "admin") return true;
    if (u.role === "teacher") {
      return item.status === "returned" || item.status === "lack_material" || item.sign_status === "to_sign";
    }
    return false;
  };

  const canCorrect = (item: Assessment) => {
    const u = user();
    if (!u) return false;
    if (u.role === "admin") return true;
    if (u.role === "teacher") {
      return item.status === "returned" || item.status === "lack_material";
    }
    return false;
  };

  const openHandleModal = (action: string) => {
    setHandleAction(action);
    setShowHandleModal(true);
  };

  const handleBatch = async (action: string, data: {
    remark?: string;
    score?: number;
    suggestion?: string;
    abnormal_reason?: string;
  }) => {
    setLoading(true);
    try {
      const res: any = await api.batchHandle(selectedIds(), action, data);
      setBatchResults(res.results);
      setBatchSummary({
        success: res.success_count,
        fail: res.fail_count,
        total: res.total,
        action: res.action,
      });
      setShowBatchResult(true);
      setShowHandleModal(false);
      setSelectedIds([]);
      loadData();
      loadStats();
      if (selectedId()) {
        loadDetail(selectedId()!);
      }
    } catch (err: any) {
      showMessage(err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const handleSingleAction = async (
    id: number,
    action: string,
    remark?: string,
    abnormalReason?: string,
    suggestion?: string,
    score?: number
  ) => {
    setLoading(true);
    try {
      await api.handleAssessment(id, {
        action,
        remark,
        abnormal_reason: abnormalReason,
        suggestion,
        score,
      });
      showMessage("操作成功", "success");
      loadData();
      loadStats();
      loadDetail(id);
    } catch (err: any) {
      showMessage(err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateAssessment = async (id: number, data: any) => {
    setLoading(true);
    try {
      await api.updateAssessment(id, data);
      showMessage("更新成功", "success");
      setShowEditModal(false);
      setShowCorrectionModal(false);
      loadData();
      loadStats();
      if (selectedId()) {
        loadDetail(selectedId()!);
      }
    } catch (err: any) {
      showMessage(err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const totalPages = () => Math.ceil(total() / 10);

  return (
    <div style={styles.app}>
      <header style={styles.header}>
        <div style={styles.headerLeft}>
          <h1 style={styles.logo}>📚 K12测评记录系统</h1>
          <span style={styles.subtitle}>月底集中处理</span>
        </div>
        <div style={styles.headerRight}>
          <span style={styles.roleLabel}>切换角色：</span>
          <select
            value={user()?.username || ""}
            onChange={(e) => switchRole(e.target.value)}
            style={styles.roleSelect}
          >
            {roleAccounts.map((acc) => (
              <option value={acc.username}>
                {acc.label} - {acc.name}
              </option>
            ))}
          </select>
          <button onClick={handleLogout} style={styles.logoutBtn}>
            退出
          </button>
        </div>
      </header>

      <div style={styles.main}>
        <div style={styles.content}>
          <div style={styles.statsRow}>
            <div
              style={{
                ...styles.statCard,
                borderLeft: "4px solid #3b82f6",
                cursor: "pointer",
                background: signStatus() === "to_sign" ? "#eff6ff" : "#fff",
              }}
              onClick={() => handleTabClick("to_sign")}
            >
              <div style={styles.statLabel}>待签收</div>
              <div style={{ ...styles.statValue, color: "#3b82f6" }}>
                {stats().to_sign}
              </div>
            </div>
            <div
              style={{
                ...styles.statCard,
                borderLeft: "4px solid #f59e0b",
                cursor: "pointer",
                background: signStatus() === "abnormal" ? "#fffbeb" : "#fff",
              }}
              onClick={() => handleTabClick("abnormal")}
            >
              <div style={styles.statLabel}>异常回传</div>
              <div style={{ ...styles.statValue, color: "#f59e0b" }}>
                {stats().abnormal}
              </div>
            </div>
            <div
              style={{
                ...styles.statCard,
                borderLeft: "4px solid #10b981",
                cursor: "pointer",
                background: signStatus() === "signed" ? "#ecfdf5" : "#fff",
              }}
              onClick={() => handleTabClick("signed")}
            >
              <div style={styles.statLabel}>签收完成</div>
              <div style={{ ...styles.statValue, color: "#10b981" }}>
                {stats().signed}
              </div>
            </div>
            <div
              style={{
                ...styles.statCard,
                borderLeft: "4px solid #6b7280",
                cursor: "pointer",
                background: signStatus() === "" ? "#f3f4f6" : "#fff",
              }}
              onClick={() => handleTabClick("all")}
            >
              <div style={styles.statLabel}>全部</div>
              <div style={{ ...styles.statValue, color: "#6b7280" }}>
                {stats().total}
              </div>
            </div>
          </div>

          <div style={styles.filterBar}>
            <div style={styles.filterLeft}>
              <select
                value={grade()}
                onChange={(e) => setGrade(e.target.value)}
                style={styles.filterSelect}
              >
                <option value="">全部年级</option>
                <option value="一年级">一年级</option>
                <option value="二年级">二年级</option>
                <option value="三年级">三年级</option>
                <option value="四年级">四年级</option>
                <option value="五年级">五年级</option>
                <option value="六年级">六年级</option>
              </select>
              <select
                value={subject()}
                onChange={(e) => setSubject(e.target.value)}
                style={styles.filterSelect}
              >
                <option value="">全部科目</option>
                <option value="语文">语文</option>
                <option value="数学">数学</option>
                <option value="英语">英语</option>
                <option value="科学">科学</option>
              </select>
              <select
                value={status()}
                onChange={(e) => setStatus(e.target.value)}
                style={styles.filterSelect}
              >
                <option value="">全部状态</option>
                <option value="normal">正常</option>
                <option value="lack_material">缺料</option>
                <option value="overdue">逾期</option>
                <option value="returned">退回</option>
                <option value="completed">已完成</option>
              </select>
              <input
                type="text"
                placeholder="搜索学生姓名/学号/测评名称"
                value={keyword()}
                onInput={(e) => setKeyword(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    setPage(1);
                    loadData();
                  }
                }}
                style={styles.searchInput}
              />
              <button onClick={() => {
                setPage(1);
                loadData();
              }} style={styles.searchBtn}>
                搜索
              </button>
              <button
                onClick={() => {
                  setGrade("");
                  setSubject("");
                  setStatus("");
                  setKeyword("");
                  setPage(1);
                  loadData();
                }}
                style={styles.resetBtn}
              >
                重置
              </button>
            </div>
            <div style={styles.filterRight}>
              {canCreate() && (
                <button
                  onClick={() => setShowCreateModal(true)}
                  style={styles.primaryBtn}
                >
                  + 新建测评记录
                </button>
              )}
            </div>
          </div>

          <div style={styles.batchBar}>
            <span style={styles.batchInfo}>
              已选择 <strong style={{ color: "#3b82f6" }}>{selectedIds().length}</strong> 项
            </span>
            <div style={styles.batchActions}>
              {(canHandle() || canReview()) && selectedIds().length > 0 && (
                <>
                  <button
                    onClick={() => openHandleModal("approve")}
                    style={styles.successBtn}
                  >
                    批量通过
                  </button>
                  <button
                    onClick={() => openHandleModal("return")}
                    style={styles.warnBtn}
                  >
                    批量退回
                  </button>
                </>
              )}
            </div>
          </div>

          <div style={styles.listContainer}>
            <table style={styles.table}>
              <thead>
                <tr style={styles.tableHeader}>
                  <th style={{ width: "40px" }}>
                    <input
                      type="checkbox"
                      checked={
                        selectedIds().length > 0 &&
                        selectedIds().length === assessments().length
                      }
                      onChange={(e) => handleSelectAll(e.target.checked)}
                    />
                  </th>
                  <th>学生姓名</th>
                  <th>学号</th>
                  <th>年级</th>
                  <th>科目</th>
                  <th>测评名称</th>
                  <th>测评日期</th>
                  <th>截止日期</th>
                  <th>成绩</th>
                  <th>状态</th>
                  <th>分组</th>
                  <th>创建人</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                <For each={assessments()}>
                  {(item) => (
                    <tr
                      style={{
                        ...styles.tableRow,
                        background:
                          selectedId() === item.id ? "#eff6ff" : "#fff",
                      }}
                      onClick={() => handleSelect(item.id)}
                    >
                      <td onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={selectedIds().includes(item.id)}
                          onChange={(e) =>
                            handleCheckbox(item.id, e.target.checked)
                          }
                        />
                      </td>
                      <td style={styles.bold}>{item.student_name}</td>
                      <td>{item.student_id}</td>
                      <td>{item.grade}</td>
                      <td>{item.subject}</td>
                      <td>{item.assessment_name}</td>
                      <td>{item.assessment_date}</td>
                      <td>{item.due_date}</td>
                      <td>
                        {item.score > 0 ? item.score : "-"}
                      </td>
                      <td>
                        <span
                          style={{
                            ...styles.statusTag,
                            background: statusColorMap[item.status] + "20",
                            color: statusColorMap[item.status],
                          }}
                        >
                          {statusMap[item.status]}
                        </span>
                      </td>
                      <td>{signStatusMap[item.sign_status]}</td>
                      <td>{item.creator_name}</td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={() => handleSelect(item.id)}
                          style={styles.linkBtn}
                        >
                          详情
                        </button>
                      </td>
                    </tr>
                  )}
                </For>
                {assessments().length === 0 && (
                  <tr>
                    <td colSpan={13} style={styles.emptyRow}>
                      暂无数据
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div style={styles.pagination}>
            <span style={styles.pageInfo}>
              共 {total()} 条，第 {page()}/{totalPages() || 1} 页
            </span>
            <div style={styles.pageBtns}>
              <button
                disabled={page() <= 1}
                onClick={() => {
                  setPage(page() - 1);
                  loadData();
                }}
                style={styles.pageBtn}
              >
                上一页
              </button>
              <button
                disabled={page() >= totalPages() || totalPages() === 0}
                onClick={() => {
                  setPage(page() + 1);
                  loadData();
                }}
                style={styles.pageBtn}
              >
                下一页
              </button>
            </div>
          </div>
        </div>

        <div style={styles.sidebar}>
          <Show when={selectedDetail()}>
            <DetailPanel
              detail={selectedDetail()!}
              user={user()!}
              onAction={handleSingleAction}
              onRefresh={() => {
                loadData();
                loadStats();
                if (selectedId()) loadDetail(selectedId()!);
              }}
              canEdit={canEdit(selectedDetail()!)}
              canCorrect={canCorrect(selectedDetail()!)}
              canHandle={canHandle()}
              canReview={canReview()}
              onOpenEdit={() => setShowEditModal(true)}
              onOpenCorrection={() => setShowCorrectionModal(true)}
            />
          </Show>
          <Show when={!selectedDetail()}>
            <div style={styles.sidebarEmpty}>
              <div style={styles.emptyIcon}>📋</div>
              <p>点击列表查看详情</p>
            </div>
          </Show>
        </div>
      </div>

      {message().text && (
        <div
          style={{
            ...styles.messageToast,
            background: message().type === "error" ? "#fef2f2" : "#ecfdf5",
            color: message().type === "error" ? "#dc2626" : "#059669",
          }}
        >
          {message().text}
        </div>
      )}

      <Show when={showCreateModal()}>
        <CreateModal
          onClose={() => setShowCreateModal(false)}
          onSuccess={() => {
            setShowCreateModal(false);
            loadData();
            loadStats();
            showMessage("创建成功", "success");
          }}
        />
      </Show>

      <Show when={showHandleModal()}>
        <HandleModal
          action={handleAction()}
          count={selectedIds().length}
          onClose={() => setShowHandleModal(false)}
          onSubmit={(data) => handleBatch(handleAction(), data)}
          loading={loading()}
        />
      </Show>

      <Show when={showBatchResult()}>
        <BatchResultModal
          results={batchResults()}
          summary={batchSummary()}
          onClose={() => setShowBatchResult(false)}
        />
      </Show>

      <Show when={showEditModal() && selectedDetail()}>
        <EditModal
          detail={selectedDetail()!}
          onClose={() => setShowEditModal(false)}
          onSubmit={(data) => handleUpdateAssessment(selectedDetail()!.id, data)}
          loading={loading()}
        />
      </Show>

      <Show when={showCorrectionModal() && selectedDetail()}>
        <CorrectionModal
          detail={selectedDetail()!}
          onClose={() => setShowCorrectionModal(false)}
          onSubmit={(data) => handleUpdateAssessment(selectedDetail()!.id, data)}
          loading={loading()}
        />
      </Show>
    </div>
  );
}

function DetailPanel(props: {
  detail: Assessment;
  user: User;
  onAction: (id: number, action: string, remark?: string, abnormalReason?: string, suggestion?: string, score?: number) => void;
  onRefresh: () => void;
  canEdit: boolean;
  canCorrect: boolean;
  canHandle: boolean;
  canReview: boolean;
  onOpenEdit: () => void;
  onOpenCorrection: () => void;
}) {
  const d = props.detail;

  return (
    <div style={detailStyles.wrapper}>
      <div style={detailStyles.header}>
        <h3 style={detailStyles.title}>测评记录详情</h3>
        <span
          style={{
            ...detailStyles.status,
            background: statusColorMap[d.status] + "20",
            color: statusColorMap[d.status],
          }}
        >
          {statusMap[d.status]}
        </span>
      </div>

      <div style={detailStyles.section}>
        <h4 style={detailStyles.sectionTitle}>基本信息</h4>
        <div style={detailStyles.grid}>
          <div style={detailStyles.item}>
            <span style={detailStyles.label}>学生姓名</span>
            <span style={detailStyles.value}>{d.student_name}</span>
          </div>
          <div style={detailStyles.item}>
            <span style={detailStyles.label}>学号</span>
            <span style={detailStyles.value}>{d.student_id}</span>
          </div>
          <div style={detailStyles.item}>
            <span style={detailStyles.label}>年级</span>
            <span style={detailStyles.value}>{d.grade}</span>
          </div>
          <div style={detailStyles.item}>
            <span style={detailStyles.label}>科目</span>
            <span style={detailStyles.value}>{d.subject}</span>
          </div>
          <div style={detailStyles.item}>
            <span style={detailStyles.label}>测评名称</span>
            <span style={detailStyles.value}>{d.assessment_name}</span>
          </div>
          <div style={detailStyles.item}>
            <span style={detailStyles.label}>测评日期</span>
            <span style={detailStyles.value}>{d.assessment_date}</span>
          </div>
          <div style={detailStyles.item}>
            <span style={detailStyles.label}>截止日期</span>
            <span style={detailStyles.value}>{d.due_date}</span>
          </div>
          <div style={detailStyles.item}>
            <span style={detailStyles.label}>成绩</span>
            <span style={{
              ...detailStyles.value,
              color: d.score > 0 ? (d.score >= 90 ? "#059669" : d.score >= 60 ? "#3b82f6" : "#ef4444") : "#9ca3af",
              fontWeight: 600,
            }}>
              {d.score > 0 ? d.score : "未录入"}
            </span>
          </div>
        </div>
        <div style={detailStyles.metaRow}>
          <div style={detailStyles.metaItem}>
            <span style={detailStyles.label}>创建人</span>
            <span>{d.creator_name || "-"}</span>
          </div>
          <div style={detailStyles.metaItem}>
            <span style={detailStyles.label}>处理人</span>
            <span>{d.handler_name || "-"}</span>
          </div>
          <div style={detailStyles.metaItem}>
            <span style={detailStyles.label}>复核人</span>
            <span>{d.reviewer_name || "-"}</span>
          </div>
        </div>
      </div>

      <div style={{ ...detailStyles.section, background: "#f0fdf4" }}>
        <h4 style={{ ...detailStyles.sectionTitle, color: "#059669" }}>
          📝 学习建议
        </h4>
        <p style={detailStyles.suggestion}>
          {d.suggestion || <span style={{ color: "#9ca3af", fontStyle: "italic" }}>暂无学习建议（班主任处理时需要填写）</span>}
        </p>
      </div>

      {d.abnormal_reason && (
        <div style={{ ...detailStyles.section, background: "#fef2f2" }}>
          <h4 style={{ ...detailStyles.sectionTitle, color: "#dc2626" }}>
            ⚠️ 异常原因
          </h4>
          <p style={{ ...detailStyles.suggestion, color: "#991b1b" }}>
            {d.abnormal_reason}
          </p>
        </div>
      )}

      {d.correction_note && (
        <div style={{ ...detailStyles.section, background: "#fffbeb" }}>
          <h4 style={{ ...detailStyles.sectionTitle, color: "#d97706" }}>
            ✏️ 补正说明
          </h4>
          <p style={{ ...detailStyles.suggestion, color: "#92400e" }}>
            {d.correction_note}
          </p>
        </div>
      )}

      <div style={detailStyles.section}>
        <h4 style={detailStyles.sectionTitle}>
          📎 相关附件 <span style={{ fontSize: 11, color: "#9ca3af", fontWeight: 400 }}>({d.attachments?.length || 0})</span>
        </h4>
        <div style={detailStyles.attachments}>
          {d.attachments && d.attachments.length > 0 ? (
            d.attachments.map((att) => (
              <div key={att.id} style={detailStyles.attachmentItem}>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span>{att.type === "enrollment" ? "📋" : att.type === "score" ? "📊" : "💡"}</span>
                  <span>{att.file_name}</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span style={detailStyles.attType}>
                    {att.type === "enrollment"
                      ? "报名表"
                      : att.type === "score"
                      ? "成绩"
                      : "建议"}
                  </span>
                  <span style={{ fontSize: 10, color: "#9ca3af" }}>{att.uploader_name}</span>
                </div>
              </div>
            ))
          ) : (
            <p style={detailStyles.emptyText}>暂无附件</p>
          )}
        </div>
      </div>

      <div style={detailStyles.section}>
        <h4 style={detailStyles.sectionTitle}>
          🕐 处理轨迹 <span style={{ fontSize: 11, color: "#9ca3af", fontWeight: 400 }}>({d.tracks?.length || 0})</span>
        </h4>
        <div style={detailStyles.timeline}>
          {d.tracks && d.tracks.length > 0 ? (
            d.tracks.map((track) => (
              <div key={track.id} style={detailStyles.trackItem}>
                <div style={detailStyles.trackDot}></div>
                <div style={detailStyles.trackContent}>
                  <div style={detailStyles.trackHeader}>
                    <span style={detailStyles.trackAction}>{track.action}</span>
                    <span style={detailStyles.trackTime}>
                      {new Date(track.created_at).toLocaleString("zh-CN", {
                        month: "2-digit",
                        day: "2-digit",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                  <div style={detailStyles.trackOperator}>
                    {track.operator_name} ({roleMap[track.operator_role] || track.operator_role})
                  </div>
                  {track.remark && track.remark.trim() !== "" && (
                    <div style={detailStyles.trackRemark}>{track.remark}</div>
                  )}
                </div>
              </div>
            ))
          ) : (
            <p style={detailStyles.emptyText}>暂无处理轨迹</p>
          )}
        </div>
      </div>

      <div style={detailStyles.actionBar}>
        {props.canCorrect && (
          <button
            onClick={props.onOpenCorrection}
            style={{ ...detailStyles.primaryBtn, background: "#f59e0b" }}
          >
            ✏️ 教务补正
          </button>
        )}
        {props.canEdit && !props.canCorrect && (
          <button onClick={props.onOpenEdit} style={detailStyles.primaryBtn}>
            编辑
          </button>
        )}
        {props.canHandle &&
          d.sign_status === "to_sign" &&
          d.status !== "completed" && (
            <>
              <button
                onClick={() => {
                  const sug = prompt("请输入/确认学习建议（必填）：", d.suggestion || "");
                  if (sug === null || sug.trim() === "") return;
                  const sc = prompt("请输入成绩：", d.score > 0 ? String(d.score) : "");
                  const scoreVal = sc ? parseFloat(sc) : 0;
                  props.onAction(d.id, "approve", "", "", sug.trim(), scoreVal);
                }}
                style={detailStyles.successBtn}
              >
                ✅ 通过
              </button>
              <button
                onClick={() => {
                  const reason = prompt("请输入退回原因（必填）：");
                  if (reason && reason.trim()) {
                    props.onAction(d.id, "return", "", reason.trim());
                  }
                }}
                style={detailStyles.warnBtn}
              >
                ⏪ 退回
              </button>
            </>
          )}
        {props.canReview && d.status === "completed" && d.sign_status !== "signed" && (
          <>
            <button
              onClick={() => props.onAction(d.id, "approve")}
              style={detailStyles.successBtn}
            >
              ✅ 复核通过
            </button>
            <button
              onClick={() => {
                const reason = prompt("请输入复核退回原因（必填）：");
                if (reason && reason.trim()) {
                  props.onAction(d.id, "return", "", reason.trim());
                }
              }}
              style={detailStyles.warnBtn}
            >
              ⏪ 复核退回
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function CreateModal(props: {
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [form, setForm] = createSignal({
    student_name: "",
    student_id: "",
    grade: "三年级",
    subject: "数学",
    assessment_name: "",
    assessment_date: "",
    due_date: "",
    score: 0,
    suggestion: "",
  });
  const [loading, setLoading] = createSignal(false);

  const handleSubmit = async (e: Event) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api.createAssessment(form());
      props.onSuccess();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={modalStyles.overlay} onClick={props.onClose}>
      <div style={modalStyles.modal} onClick={(e) => e.stopPropagation()}>
        <div style={modalStyles.header}>
          <h3>📝 新建测评记录（教务登记）</h3>
          <button onClick={props.onClose} style={modalStyles.closeBtn}>
            ×
          </button>
        </div>
        <form onSubmit={handleSubmit} style={modalStyles.body}>
          <div style={modalStyles.grid2}>
            <div style={modalStyles.field}>
              <label style={modalStyles.label}>学生姓名 *</label>
              <input
                type="text"
                required
                value={form().student_name}
                onInput={(e) =>
                  setForm({ ...form(), student_name: e.target.value })
                }
                style={modalStyles.input}
              />
            </div>
            <div style={modalStyles.field}>
              <label style={modalStyles.label}>学号 *</label>
              <input
                type="text"
                required
                value={form().student_id}
                onInput={(e) =>
                  setForm({ ...form(), student_id: e.target.value })
                }
                style={modalStyles.input}
              />
            </div>
            <div style={modalStyles.field}>
              <label style={modalStyles.label}>年级 *</label>
              <select
                value={form().grade}
                onChange={(e) => setForm({ ...form(), grade: e.target.value })}
                style={modalStyles.input}
              >
                <option value="一年级">一年级</option>
                <option value="二年级">二年级</option>
                <option value="三年级">三年级</option>
                <option value="四年级">四年级</option>
                <option value="五年级">五年级</option>
                <option value="六年级">六年级</option>
              </select>
            </div>
            <div style={modalStyles.field}>
              <label style={modalStyles.label}>科目 *</label>
              <select
                value={form().subject}
                onChange={(e) =>
                  setForm({ ...form(), subject: e.target.value })
                }
                style={modalStyles.input}
              >
                <option value="语文">语文</option>
                <option value="数学">数学</option>
                <option value="英语">英语</option>
                <option value="科学">科学</option>
              </select>
            </div>
            <div style={modalStyles.field}>
              <label style={modalStyles.label}>测评名称 *</label>
              <input
                type="text"
                required
                value={form().assessment_name}
                onInput={(e) =>
                  setForm({ ...form(), assessment_name: e.target.value })
                }
                style={modalStyles.input}
              />
            </div>
            <div style={modalStyles.field}>
              <label style={modalStyles.label}>成绩 (入口登记)</label>
              <input
                type="number"
                value={form().score || ""}
                onInput={(e) =>
                  setForm({
                    ...form(),
                    score: parseFloat(e.target.value) || 0,
                  })
                }
                style={modalStyles.input}
              />
            </div>
            <div style={modalStyles.field}>
              <label style={modalStyles.label}>测评日期 *</label>
              <input
                type="date"
                required
                value={form().assessment_date}
                onInput={(e) =>
                  setForm({ ...form(), assessment_date: e.target.value })
                }
                style={modalStyles.input}
              />
            </div>
            <div style={modalStyles.field}>
              <label style={modalStyles.label}>截止日期 *</label>
              <input
                type="date"
                required
                value={form().due_date}
                onInput={(e) =>
                  setForm({ ...form(), due_date: e.target.value })
                }
                style={modalStyles.input}
              />
            </div>
          </div>
          <div style={modalStyles.field}>
            <label style={modalStyles.label}>学习建议（建议处理时再填写）</label>
            <textarea
              value={form().suggestion}
              onInput={(e) =>
                setForm({ ...form(), suggestion: e.target.value })
              }
              style={{ ...modalStyles.input, minHeight: "80px" }}
              rows={3}
            />
          </div>
          <div style={{ ...modalStyles.tip, background: "#eff6ff", color: "#1e40af" }}>
            💡 提示：教务登记时先录入报名信息，成绩和建议可后续通过"编辑"或班主任处理时补充
          </div>
          <div style={modalStyles.footer}>
            <button
              type="button"
              onClick={props.onClose}
              style={modalStyles.cancelBtn}
            >
              取消
            </button>
            <button
              type="submit"
              disabled={loading()}
              style={modalStyles.confirmBtn}
            >
              {loading() ? "提交中..." : "提交登记"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function HandleModal(props: {
  action: string;
  count: number;
  onClose: () => void;
  onSubmit: (data: { remark?: string; score?: number; suggestion?: string; abnormal_reason?: string }) => void;
  loading: boolean;
}) {
  const [remark, setRemark] = createSignal("");
  const [score, setScore] = createSignal("");
  const [suggestion, setSuggestion] = createSignal("");
  const [abnormalReason, setAbnormalReason] = createSignal("");
  const isReturn = props.action === "return";
  const title = props.action === "approve" ? "✅ 批量通过" : "⏪ 批量退回";

  const handleSubmit = (e: Event) => {
    e.preventDefault();
    if (isReturn && !abnormalReason()) {
      alert("请输入退回原因");
      return;
    }
    props.onSubmit({
      remark: remark(),
      score: score() ? parseFloat(score()) : undefined,
      suggestion: suggestion() || undefined,
      abnormal_reason: abnormalReason() || undefined,
    });
  };

  return (
    <div style={modalStyles.overlay} onClick={props.onClose}>
      <div style={{ ...modalStyles.modal, maxWidth: "560px" }} onClick={(e) => e.stopPropagation()}>
        <div style={modalStyles.header}>
          <div>
            <h3 style={{ margin: 0, ...modalStyles.headerTitle }}>{title}</h3>
            <p style={{ margin: "4px 0 0 0", ...modalStyles.headerSub }}>
              已选择 <strong style={{ color: "#3b82f6" }}>{props.count}</strong> 条记录
            </p>
          </div>
          <button onClick={props.onClose} style={modalStyles.closeBtn}>
            ×
          </button>
        </div>
        <form onSubmit={handleSubmit} style={modalStyles.body}>
          {isReturn ? (
            <>
              <div style={{ ...modalStyles.warnBar, marginBottom: "16px" }}>
                ⚠️ 批量退回后会进入异常回传，教务老师需要逐一补正。
              </div>
              <div style={modalStyles.fieldFull}>
                <label style={modalStyles.label}>
                  退回原因<span style={modalStyles.required}>*</span>
                </label>
                <textarea
                  value={abnormalReason()}
                  onInput={(e) => setAbnormalReason((e.target as HTMLTextAreaElement).value)}
                  style={modalStyles.textarea}
                  placeholder="请输入退回原因，会同步写入每条记录的异常原因字段"
                  rows={3}
                  required
                />
              </div>
              <div style={modalStyles.fieldFull}>
                <label style={modalStyles.label}>备注（可选）</label>
                <textarea
                  value={remark()}
                  onInput={(e) => setRemark((e.target as HTMLTextAreaElement).value)}
                  style={modalStyles.textarea}
                  placeholder="可选：补充说明"
                  rows={2}
                />
              </div>
            </>
          ) : (
            <>
              <div style={{ ...modalStyles.tipBar, marginBottom: "16px" }}>
                ℹ️ 可统一补录成绩和学习建议，系统会逐条校验。已有成绩/建议的记录会保留原值，逾期、缺料等异常记录会自动拦截。
              </div>
              <div style={modalStyles.grid2}>
                <div style={modalStyles.field}>
                  <label style={modalStyles.label}>补录成绩</label>
                  <input
                    type="number"
                    value={score()}
                    onInput={(e) => setScore((e.target as HTMLInputElement).value)}
                    style={modalStyles.input}
                    placeholder="0-100，留空不修改"
                    min="0"
                    max="100"
                    step="0.5"
                  />
                </div>
                <div style={modalStyles.field}>
                  <label style={modalStyles.label}> &nbsp;</label>
                  <div style={{ fontSize: "12px", color: "#6b7280", lineHeight: 1.5, paddingTop: "2px" }}>
                    系统会逐行校验：成绩缺失或为0会拦截并返回 <code style={{ background: "#f3f4f6", padding: "2px 6px", borderRadius: "4px" }}>LACK_SCORE</code>
                  </div>
                </div>
              </div>
              <div style={modalStyles.fieldFull}>
                <label style={modalStyles.label}>补录学习建议</label>
                <textarea
                  value={suggestion()}
                  onInput={(e) => setSuggestion((e.target as HTMLTextAreaElement).value)}
                  style={modalStyles.textarea}
                  placeholder="请输入统一的学习建议，留空则使用各记录已有内容。建议为空的记录会被拦截并返回 LACK_SUGGESTION"
                  rows={4}
                />
              </div>
              <div style={modalStyles.fieldFull}>
                <label style={modalStyles.label}>备注（可选）</label>
                <textarea
                  value={remark()}
                  onInput={(e) => setRemark((e.target as HTMLTextAreaElement).value)}
                  style={modalStyles.textarea}
                  placeholder="可选：操作备注，会写入处理轨迹"
                  rows={2}
                />
              </div>
            </>
          )}
          <div style={modalStyles.footer}>
            <button
              type="button"
              onClick={props.onClose}
              style={modalStyles.cancelBtn}
            >
              取消
            </button>
            <button
              type="submit"
              disabled={props.loading}
              style={{
                ...modalStyles.confirmBtn,
                background: isReturn ? "#f59e0b" : "#10b981",
              }}
            >
              {props.loading ? "处理中..." : "确认执行"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function BatchResultModal(props: {
  results: BatchResultItem[];
  summary: { success: number; fail: number; total: number; action: string };
  onClose: () => void;
}) {
  const { results, summary } = props;
  const failItems = results.filter(r => !r.success);
  const successItems = results.filter(r => r.success);
  const actionText = summary.action === "approve" ? "通过" : "退回";

  return (
    <div style={modalStyles.overlay} onClick={props.onClose}>
      <div style={{ ...modalStyles.modal, maxWidth: "720px" }} onClick={(e) => e.stopPropagation()}>
        <div style={modalStyles.header}>
          <h3>📊 批量{actionText}结果详情</h3>
          <button onClick={props.onClose} style={modalStyles.closeBtn}>
            ×
          </button>
        </div>
        <div style={{
          ...modalStyles.body,
          maxHeight: "65vh",
          overflowY: "auto",
        }}>
          <div style={{
            display: "grid",
            gridTemplateColumns: "repeat(3, 1fr)",
            gap: 12,
            marginBottom: 16,
          }}>
            <div style={{
              padding: "14px",
              borderRadius: 8,
              background: "#eff6ff",
              borderLeft: "4px solid #3b82f6",
            }}>
              <div style={{ fontSize: 12, color: "#6b7280" }}>处理总数</div>
              <div style={{ fontSize: 24, fontWeight: 700, color: "#3b82f6" }}>{summary.total}</div>
            </div>
            <div style={{
              padding: "14px",
              borderRadius: 8,
              background: "#ecfdf5",
              borderLeft: "4px solid #10b981",
            }}>
              <div style={{ fontSize: 12, color: "#6b7280" }}>成功 ✅</div>
              <div style={{ fontSize: 24, fontWeight: 700, color: "#10b981" }}>{summary.success}</div>
            </div>
            <div style={{
              padding: "14px",
              borderRadius: 8,
              background: "#fef2f2",
              borderLeft: "4px solid #ef4444",
            }}>
              <div style={{ fontSize: 12, color: "#6b7280" }}>失败 ❌</div>
              <div style={{ fontSize: 24, fontWeight: 700, color: "#ef4444" }}>{summary.fail}</div>
            </div>
          </div>

          {failItems.length > 0 && (
            <>
              <h4 style={{ margin: "8px 0 10px", color: "#991b1b", fontSize: 14 }}>
                ❌ 失败明细 ({failItems.length}条，可定位到每条)
              </h4>
              <div style={{
                border: "1px solid #fecaca",
                borderRadius: 8,
                overflow: "hidden",
                marginBottom: 16,
              }}>
                <For each={failItems}>
                  {(r) => (
                    <div style={{
                      padding: "10px 14px",
                      background: "#fef2f2",
                      borderBottom: "1px solid #fee2e2",
                      display: "grid",
                      gridTemplateColumns: "auto 1fr auto",
                      gap: 12,
                      alignItems: "start",
                    }}>
                      <div style={{
                        width: 6,
                        height: "100%",
                        minHeight: 40,
                        background: "#ef4444",
                        borderRadius: 3,
                      }}></div>
                      <div>
                        <div style={{ fontWeight: 600, color: "#1f2937" }}>
                          {r.student_name}（{r.student_id}）- {r.assessment}
                        </div>
                        <div style={{ fontSize: 12, color: "#6b7280", marginTop: 2 }}>
                          原状态: {r.from_status}
                        </div>
                        <div style={{
                          marginTop: 6,
                          fontSize: 13,
                          color: "#991b1b",
                        }}>
                          <span style={{
                            display: "inline-block",
                            padding: "1px 6px",
                            background: "#fee2e2",
                            borderRadius: 4,
                            fontSize: 11,
                            fontWeight: 600,
                            marginRight: 6,
                          }}>
                            {r.error_code}
                          </span>
                          {r.message}
                        </div>
                        {r.detail && (
                          <div style={{ fontSize: 12, color: "#b91c1c", marginTop: 4 }}>
                            💡 {r.detail}
                          </div>
                        )}
                      </div>
                      <div style={{
                        fontSize: 11,
                        color: "#ef4444",
                        fontWeight: 700,
                      }}>
                        #ID {r.id}
                      </div>
                    </div>
                  )}
                </For>
              </div>
            </>
          )}

          {successItems.length > 0 && (
            <>
              <h4 style={{ margin: "8px 0 10px", color: "#065f46", fontSize: 14 }}>
                ✅ 成功明细 ({successItems.length}条)
              </h4>
              <div style={{
                border: "1px solid #a7f3d0",
                borderRadius: 8,
                overflow: "hidden",
              }}>
                <For each={successItems}>
                  {(r) => (
                    <div style={{
                      padding: "10px 14px",
                      background: "#f0fdf4",
                      borderBottom: "1px solid #dcfce7",
                      display: "grid",
                      gridTemplateColumns: "auto 1fr auto",
                      gap: 12,
                      alignItems: "center",
                    }}>
                      <div style={{
                        width: 6,
                        height: 24,
                        background: "#10b981",
                        borderRadius: 3,
                      }}></div>
                      <div>
                        <div style={{ fontWeight: 600, color: "#1f2937" }}>
                          {r.student_name}（{r.student_id}）- {r.assessment}
                        </div>
                        <div style={{ fontSize: 12, color: "#6b7280", marginTop: 2 }}>
                          状态流转: {r.from_status} → {r.to_status}
                        </div>
                      </div>
                      <div style={{ fontSize: 12, color: "#059669", fontWeight: 600 }}>
                        ✓ {r.message}
                      </div>
                    </div>
                  )}
                </For>
              </div>
            </>
          )}
        </div>
        <div style={modalStyles.footer}>
          <button onClick={props.onClose} style={modalStyles.confirmBtn}>
            我知道了
          </button>
        </div>
      </div>
    </div>
  );
}

function EditModal(props: {
  detail: Assessment;
  onClose: () => void;
  onSubmit: (data: any) => void;
  loading: boolean;
}) {
  const d = props.detail;
  const [form, setForm] = createSignal({
    student_name: d.student_name,
    student_id: d.student_id,
    grade: d.grade,
    subject: d.subject,
    assessment_name: d.assessment_name,
    assessment_date: d.assessment_date,
    due_date: d.due_date,
    score: d.score,
    suggestion: d.suggestion,
  });
  const [loading, setLoading] = createSignal(false);

  const handleSubmit = (e: Event) => {
    e.preventDefault();
    props.onSubmit(form());
  };

  return (
    <div style={modalStyles.overlay} onClick={props.onClose}>
      <div style={modalStyles.modal} onClick={(e) => e.stopPropagation()}>
        <div style={modalStyles.header}>
          <h3>✏️ 编辑测评记录</h3>
          <button onClick={props.onClose} style={modalStyles.closeBtn}>
            ×
          </button>
        </div>
        <form onSubmit={handleSubmit} style={modalStyles.body}>
          <div style={modalStyles.grid2}>
            <div style={modalStyles.field}>
              <label style={modalStyles.label}>学生姓名</label>
              <input
                type="text"
                value={form().student_name}
                onInput={(e) =>
                  setForm({ ...form(), student_name: e.target.value })
                }
                style={modalStyles.input}
              />
            </div>
            <div style={modalStyles.field}>
              <label style={modalStyles.label}>学号</label>
              <input
                type="text"
                value={form().student_id}
                onInput={(e) =>
                  setForm({ ...form(), student_id: e.target.value })
                }
                style={modalStyles.input}
              />
            </div>
            <div style={modalStyles.field}>
              <label style={modalStyles.label}>年级</label>
              <select
                value={form().grade}
                onChange={(e) => setForm({ ...form(), grade: e.target.value })}
                style={modalStyles.input}
              >
                <option value="一年级">一年级</option>
                <option value="二年级">二年级</option>
                <option value="三年级">三年级</option>
                <option value="四年级">四年级</option>
                <option value="五年级">五年级</option>
                <option value="六年级">六年级</option>
              </select>
            </div>
            <div style={modalStyles.field}>
              <label style={modalStyles.label}>科目</label>
              <select
                value={form().subject}
                onChange={(e) =>
                  setForm({ ...form(), subject: e.target.value })
                }
                style={modalStyles.input}
              >
                <option value="语文">语文</option>
                <option value="数学">数学</option>
                <option value="英语">英语</option>
                <option value="科学">科学</option>
              </select>
            </div>
            <div style={modalStyles.field}>
              <label style={modalStyles.label}>测评名称</label>
              <input
                type="text"
                value={form().assessment_name}
                onInput={(e) =>
                  setForm({ ...form(), assessment_name: e.target.value })
                }
                style={modalStyles.input}
              />
            </div>
            <div style={modalStyles.field}>
              <label style={modalStyles.label}>成绩</label>
              <input
                type="number"
                value={form().score || ""}
                onInput={(e) =>
                  setForm({
                    ...form(),
                    score: parseFloat(e.target.value) || 0,
                  })
                }
                style={modalStyles.input}
              />
            </div>
            <div style={modalStyles.field}>
              <label style={modalStyles.label}>测评日期</label>
              <input
                type="date"
                value={form().assessment_date}
                onInput={(e) =>
                  setForm({ ...form(), assessment_date: e.target.value })
                }
                style={modalStyles.input}
              />
            </div>
            <div style={modalStyles.field}>
              <label style={modalStyles.label}>截止日期</label>
              <input
                type="date"
                value={form().due_date}
                onInput={(e) =>
                  setForm({ ...form(), due_date: e.target.value })
                }
                style={modalStyles.input}
              />
            </div>
          </div>
          <div style={modalStyles.field}>
            <label style={modalStyles.label}>学习建议</label>
            <textarea
              value={form().suggestion}
              onInput={(e) =>
                setForm({ ...form(), suggestion: e.target.value })
              }
              style={{ ...modalStyles.input, minHeight: "80px" }}
              rows={3}
            />
          </div>
          <div style={modalStyles.footer}>
            <button
              type="button"
              onClick={props.onClose}
              style={modalStyles.cancelBtn}
            >
              取消
            </button>
            <button
              type="submit"
              disabled={props.loading || loading()}
              style={modalStyles.confirmBtn}
            >
              {props.loading || loading() ? "提交中..." : "保存"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function CorrectionModal(props: {
  detail: Assessment;
  onClose: () => void;
  onSubmit: (data: any) => void;
  loading: boolean;
}) {
  const d = props.detail;
  const isLack = d.status === "lack_material";
  const [form, setForm] = createSignal({
    score: d.score,
    suggestion: d.suggestion,
    correction_note: "",
    student_name: d.student_name,
    student_id: d.student_id,
    assessment_name: d.assessment_name,
  });

  const handleSubmit = (e: Event) => {
    e.preventDefault();
    if (!form().correction_note.trim()) {
      alert("请务必填写补正说明，说明您补正了哪些内容！");
      return;
    }
    props.onSubmit(form());
  };

  return (
    <div style={modalStyles.overlay} onClick={props.onClose}>
      <div style={modalStyles.modal} onClick={(e) => e.stopPropagation()}>
        <div style={{
          ...modalStyles.header,
          background: "#fffbeb",
          borderBottom: "1px solid #fde68a",
        }}>
          <h3>✏️ 教务补正 {isLack ? "（缺料补正）" : "（退回补正）"}</h3>
          <button onClick={props.onClose} style={modalStyles.closeBtn}>
            ×
          </button>
        </div>
        <form onSubmit={handleSubmit} style={modalStyles.body}>
          {d.abnormal_reason && (
            <div style={{
              ...modalStyles.tip,
              background: "#fef2f2",
              color: "#991b1b",
              marginBottom: 16,
            }}>
              ⚠️ <strong>异常原因：</strong>{d.abnormal_reason}
            </div>
          )}

          <div style={{
            ...modalStyles.tip,
            background: "#eff6ff",
            color: "#1e40af",
            marginBottom: 16,
          }}>
            💡 请根据异常原因补正以下信息，完成后会重新回到"待签收"队列由班主任重新处理
          </div>

          <div style={modalStyles.grid2}>
            <div style={modalStyles.field}>
              <label style={modalStyles.label}>学生姓名</label>
              <input
                type="text"
                value={form().student_name}
                onInput={(e) =>
                  setForm({ ...form(), student_name: e.target.value })
                }
                style={modalStyles.input}
              />
            </div>
            <div style={modalStyles.field}>
              <label style={modalStyles.label}>学号</label>
              <input
                type="text"
                value={form().student_id}
                onInput={(e) =>
                  setForm({ ...form(), student_id: e.target.value })
                }
                style={modalStyles.input}
              />
            </div>
            <div style={modalStyles.field}>
              <label style={modalStyles.label}>测评名称</label>
              <input
                type="text"
                value={form().assessment_name}
                onInput={(e) =>
                  setForm({ ...form(), assessment_name: e.target.value })
                }
                style={modalStyles.input}
              />
            </div>
            <div style={modalStyles.field}>
              <label style={{ ...modalStyles.label, color: "#d97706" }}>成绩 *</label>
              <input
                type="number"
                value={form().score || ""}
                onInput={(e) =>
                  setForm({
                    ...form(),
                    score: parseFloat(e.target.value) || 0,
                  })
                }
                style={{ ...modalStyles.input, borderColor: "#fbbf24" }}
                placeholder="如成绩有误请更正"
              />
            </div>
          </div>
          <div style={modalStyles.field}>
            <label style={{ ...modalStyles.label, color: "#d97706" }}>学习建议 *</label>
            <textarea
              value={form().suggestion}
              onInput={(e) =>
                setForm({ ...form(), suggestion: e.target.value })
              }
              style={{ ...modalStyles.input, minHeight: "100px", borderColor: "#fbbf24" }}
              rows={4}
              placeholder="请补充或更正学习建议"
            />
          </div>
          <div style={modalStyles.field}>
            <label style={{ ...modalStyles.label, color: "#dc2626", fontWeight: 600 }}>
              补正说明 * <span style={{ fontWeight: 400, fontSize: 12 }}>（必填，留痕保存）</span>
            </label>
            <textarea
              value={form().correction_note}
              onInput={(e) =>
                setForm({ ...form(), correction_note: e.target.value })
              }
              style={{ ...modalStyles.input, minHeight: "90px", borderColor: "#fca5a5", background: "#fffbeb" }}
              rows={4}
              required
              placeholder="请详细说明您补正了哪些内容，例如：成绩从68更正为86分；补充了阅读专项训练建议..."
            />
          </div>
          <div style={modalStyles.footer}>
            <button
              type="button"
              onClick={props.onClose}
              style={modalStyles.cancelBtn}
            >
              取消
            </button>
            <button
              type="submit"
              disabled={props.loading}
              style={{ ...modalStyles.confirmBtn, background: "#f59e0b" }}
            >
              {props.loading ? "提交中..." : "提交补正"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

const styles = {
  app: {
    minHeight: "100vh",
    display: "flex",
    flexDirection: "column",
    background: "#f5f7fa",
  },
  header: {
    height: "60px",
    background: "#fff",
    borderBottom: "1px solid #e5e7eb",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "0 24px",
    position: "sticky",
    top: 0,
    zIndex: 100,
  },
  headerLeft: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
  },
  logo: {
    fontSize: "20px",
    fontWeight: "bold",
    color: "#1f2937",
    margin: 0,
  },
  subtitle: {
    fontSize: "13px",
    color: "#6b7280",
    background: "#eff6ff",
    padding: "4px 10px",
    borderRadius: "4px",
  },
  headerRight: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
  },
  roleLabel: {
    fontSize: "13px",
    color: "#6b7280",
  },
  roleSelect: {
    padding: "6px 12px",
    border: "1px solid #d1d5db",
    borderRadius: "6px",
    fontSize: "13px",
    background: "#fff",
    outline: "none",
  },
  logoutBtn: {
    padding: "6px 16px",
    background: "#fee2e2",
    color: "#dc2626",
    border: "1px solid #fecaca",
    borderRadius: "6px",
    fontSize: "13px",
    cursor: "pointer",
  },
  main: {
    flex: 1,
    display: "flex",
    padding: "20px 24px",
    gap: "20px",
    maxWidth: "1800px",
    margin: "0 auto",
    width: "100%",
    boxSizing: "border-box",
  },
  content: {
    flex: 1,
    minWidth: 0,
  },
  statsRow: {
    display: "grid",
    gridTemplateColumns: "repeat(3, 1fr)",
    gap: "16px",
    marginBottom: "20px",
  },
  statCard: { background: "#fff", padding: "20px", borderRadius: "12px", border: "1px solid #e5e7eb" },
  statHeader: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: "12px",
  },
  statLabel: {
    fontSize: "14px",
    color: "#6b7280",
    fontWeight: 500,
  },
  statIcon: {
    fontSize: "24px",
  },
  statNumber: (color: string) => ({
    fontSize: "32px",
    fontWeight: "bold",
    color,
    marginBottom: "4px",
  }),
  statSub: {
    fontSize: "12px",
    color: "#9ca3af",
  },
  filterBar: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    marginBottom: "16px",
    flexWrap: "wrap",
  },
  filterGroup: {
    display: "flex",
    gap: "8px",
  },
  filterChip: (active: boolean, color: string) => ({
    padding: "6px 14px",
    borderRadius: "20px",
    border: active ? `1px solid ${color}` : "1px solid #d1d5db",
    background: active ? `${color}11` : "#fff",
    color: active ? color : "#4b5563",
    fontSize: "13px",
    cursor: "pointer",
    fontWeight: active ? 600 : 400,
  }),
  searchInput: {
    flex: 1,
    minWidth: "200px",
    padding: "8px 14px",
    border: "1px solid #d1d5db",
    borderRadius: "8px",
    fontSize: "13px",
    outline: "none",
    background: "#fff",
  },
  createBtn: {
    padding: "8px 18px",
    background: "#3b82f6",
    color: "#fff",
    border: "none",
    borderRadius: "8px",
    fontSize: "13px",
    fontWeight: 500,
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    gap: "6px",
  },
  batchBar: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    marginBottom: "12px",
    padding: "10px 14px",
    background: "#fff",
    borderRadius: "8px",
    border: "1px solid #e5e7eb",
  },
  batchInfo: {
    fontSize: "13px",
    color: "#4b5563",
  },
  batchActions: {
    display: "flex",
    gap: "8px",
    marginLeft: "auto",
  },
  batchBtn: (color: string, disabled: boolean) => ({
    padding: "6px 14px",
    background: disabled ? "#e5e7eb" : color,
    color: disabled ? "#9ca3af" : "#fff",
    border: "none",
    borderRadius: "6px",
    fontSize: "12px",
    cursor: disabled ? "not-allowed" : "pointer",
    fontWeight: 500,
  }),
  tableWrap: {
    background: "#fff",
    borderRadius: "12px",
    border: "1px solid #e5e7eb",
    overflow: "hidden",
  },
  table: {
    width: "100%",
    borderCollapse: "collapse",
  },
  th: {
    padding: "12px 16px",
    textAlign: "left",
    background: "#f9fafb",
    borderBottom: "1px solid #e5e7eb",
    fontSize: "12px",
    fontWeight: 600,
    color: "#6b7280",
    whiteSpace: "nowrap",
  },
  td: {
    padding: "14px 16px",
    borderBottom: "1px solid #f3f4f6",
    fontSize: "13px",
    color: "#1f2937",
  },
  tr: (selected: boolean) => ({
    cursor: "pointer",
    background: selected ? "#eff6ff" : "#fff",
    transition: "background 0.15s",
  }),
  statusBadge: (status: string) => {
    const map: Record<string, { bg: string; color: string; text: string }> = {
      pending: { bg: "#f3f4f6", color: "#6b7280", text: "待创建" },
      normal: { bg: "#dbeafe", color: "#1d4ed8", text: "正常" },
      lack_material: { bg: "#fef3c7", color: "#b45309", text: "缺料" },
      overdue: { bg: "#fee2e2", color: "#dc2626", text: "逾期" },
      returned: { bg: "#fce7f3", color: "#be185d", text: "退回" },
      completed: { bg: "#dcfce7", color: "#15803d", text: "已完成" },
    };
    const s = map[status] || map.pending;
    return {
      display: "inline-block",
      padding: "3px 10px",
      borderRadius: "12px",
      background: s.bg,
      color: s.color,
      fontSize: "12px",
      fontWeight: 500,
    };
  },
  groupBadge: (group: string) => {
    const map: Record<string, { bg: string; color: string; text: string }> = {
      to_sign: { bg: "#dbeafe", color: "#1d4ed8", text: "待签收" },
      abnormal: { bg: "#fee2e2", color: "#dc2626", text: "异常回传" },
      signed: { bg: "#dcfce7", color: "#15803d", text: "签收完成" },
    };
    const g = map[group] || map.to_sign;
    return {
      display: "inline-block",
      padding: "3px 10px",
      borderRadius: "12px",
      background: g.bg,
      color: g.color,
      fontSize: "12px",
      fontWeight: 500,
    };
  },
  pagination: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "14px 16px",
    borderTop: "1px solid #f3f4f6",
  },
  pageInfo: {
    fontSize: "13px",
    color: "#6b7280",
  },
  pageBtns: {
    display: "flex",
    gap: "6px",
  },
  pageBtn: (active: boolean, disabled: boolean) => ({
    padding: "6px 12px",
    borderRadius: "6px",
    border: disabled ? "1px solid #f3f4f6" : active ? "1px solid #3b82f6" : "1px solid #d1d5db",
    background: disabled ? "#f9fafb" : active ? "#3b82f6" : "#fff",
    color: disabled ? "#d1d5db" : active ? "#fff" : "#4b5563",
    fontSize: "12px",
    cursor: disabled ? "not-allowed" : "pointer",
  }),
  sidebar: {
    width: "440px",
    flexShrink: 0,
    display: "flex",
    flexDirection: "column",
  },
  sidebarPlaceholder: {
    background: "#fff",
    borderRadius: "12px",
    border: "1px dashed #d1d5db",
    padding: "60px 24px",
    textAlign: "center",
  },
  placeholderIcon: {
    fontSize: "48px",
    marginBottom: "16px",
  },
  placeholderText: {
    fontSize: "14px",
    color: "#6b7280",
    lineHeight: 1.6,
  },
  checkbox: {
    width: "16px",
    height: "16px",
    cursor: "pointer",
  },
  emptyCell: {
    padding: "40px",
    textAlign: "center",
    color: "#9ca3af",
    fontSize: "14px",
  },
  messageToast: (type: string) => {
    const colors: Record<string, string> = {
      success: "#10b981",
      error: "#ef4444",
      info: "#3b82f6",
      warning: "#f59e0b",
    };
    return {
      position: "fixed" as const,
      top: "80px",
      right: "24px",
      padding: "12px 20px",
      background: colors[type] || colors.info,
      color: "#fff",
      borderRadius: "8px",
      zIndex: 9999,
      boxShadow: "0 4px 16px rgba(0,0,0,0.15)",
      fontSize: "14px",
      maxWidth: "360px",
    };
  },
  statValue: { fontSize: "28px", fontWeight: "bold" },
  filterLeft: { display: "flex", gap: "8px", flexWrap: "wrap", flex: 1 },
  filterRight: { display: "flex", gap: "8px" },
  filterSelect: { padding: "8px 12px", border: "1px solid #d1d5db", borderRadius: "8px", fontSize: "13px", outline: "none", background: "#fff" },
  searchBtn: { padding: "8px 16px", background: "#3b82f6", color: "#fff", border: "none", borderRadius: "8px", fontSize: "13px", cursor: "pointer" },
  resetBtn: { padding: "8px 16px", background: "#fff", color: "#4b5563", border: "1px solid #d1d5db", borderRadius: "8px", fontSize: "13px", cursor: "pointer" },
  primaryBtn: { padding: "8px 18px", background: "#3b82f6", color: "#fff", border: "none", borderRadius: "8px", fontSize: "13px", fontWeight: 500, cursor: "pointer" },
  successBtn: { padding: "6px 14px", background: "#10b981", color: "#fff", border: "none", borderRadius: "6px", fontSize: "12px", cursor: "pointer", fontWeight: 500 },
  warnBtn: { padding: "6px 14px", background: "#f59e0b", color: "#fff", border: "none", borderRadius: "6px", fontSize: "12px", cursor: "pointer", fontWeight: 500 },
  listContainer: { background: "#fff", borderRadius: "12px", border: "1px solid #e5e7eb", overflow: "auto" },
  tableHeader: { background: "#f9fafb" },
  tableRow: { borderBottom: "1px solid #f3f4f6", cursor: "pointer", transition: "background 0.15s" },
  bold: { fontWeight: 600 },
  statusTag: { display: "inline-block", padding: "3px 10px", borderRadius: "12px", fontSize: "12px", fontWeight: 500 },
  linkBtn: { padding: "4px 10px", background: "transparent", color: "#3b82f6", border: "none", fontSize: "13px", cursor: "pointer" },
  emptyRow: { padding: "40px", textAlign: "center" as const, color: "#9ca3af", fontSize: "14px" },
  sidebarEmpty: { background: "#fff", borderRadius: "12px", border: "1px dashed #d1d5db", padding: "60px 24px", textAlign: "center" as const, color: "#9ca3af" },
  emptyIcon: { fontSize: "48px", marginBottom: "16px" },
};

const detailStyles = {
  wrapper: {
    background: "#fff",
    borderRadius: "12px",
    border: "1px solid #e5e7eb",
    height: "fit-content",
    maxHeight: "calc(100vh - 140px)",
    overflowY: "auto" as const,
  },
  header: {
    padding: "20px 24px",
    borderBottom: "1px solid #f3f4f6",
    display: "flex",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: "12px",
  },
  title: {
    fontSize: "18px",
    fontWeight: "bold",
    color: "#1f2937",
    margin: 0,
    marginBottom: "6px",
  },
  subtitle: {
    fontSize: "13px",
    color: "#6b7280",
    display: "flex",
    alignItems: "center",
    gap: "12px",
    flexWrap: "wrap",
  },
  closeBtn: {
    width: "28px",
    height: "28px",
    borderRadius: "6px",
    border: "1px solid #e5e7eb",
    background: "#fff",
    cursor: "pointer",
    fontSize: "16px",
    color: "#6b7280",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  section: {
    padding: "18px 24px",
    borderBottom: "1px solid #f3f4f6",
  },
  sectionTitle: {
    fontSize: "13px",
    fontWeight: 600,
    color: "#374151",
    marginBottom: "14px",
    display: "flex",
    alignItems: "center",
    gap: "6px",
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(2, 1fr)",
    gap: "12px 20px",
  },
  grid3: {
    display: "grid",
    gridTemplateColumns: "repeat(3, 1fr)",
    gap: "12px",
  },
  item: {
    display: "flex",
    flexDirection: "column" as const,
    gap: "4px",
  },
  itemLabel: {
    fontSize: "12px",
    color: "#9ca3af",
  },
  itemValue: {
    fontSize: "14px",
    color: "#1f2937",
    fontWeight: 500,
  },
  scoreColor: (score: number) => ({
    fontSize: "16px",
    fontWeight: "bold",
    color: score >= 90 ? "#15803d" : score >= 60 ? "#1d4ed8" : "#dc2626",
  }),
  suggestion: {
    background: "#f0fdf4",
    border: "1px solid #bbf7d0",
    borderRadius: "8px",
    padding: "14px",
    fontSize: "14px",
    color: "#166534",
    lineHeight: 1.7,
    whiteSpace: "pre-wrap" as const,
  },
  abnormalBox: {
    background: "#fef2f2",
    border: "1px solid #fecaca",
    borderRadius: "8px",
    padding: "14px",
    marginBottom: "12px",
  },
  abnormalTitle: {
    fontSize: "12px",
    fontWeight: 600,
    color: "#dc2626",
    marginBottom: "6px",
  },
  abnormalText: {
    fontSize: "13px",
    color: "#991b1b",
    lineHeight: 1.6,
  },
  correctionBox: {
    background: "#fff7ed",
    border: "1px solid #fed7aa",
    borderRadius: "8px",
    padding: "14px",
  },
  correctionTitle: {
    fontSize: "12px",
    fontWeight: 600,
    color: "#c2410c",
    marginBottom: "6px",
  },
  correctionText: {
    fontSize: "13px",
    color: "#9a3412",
    lineHeight: 1.6,
  },
  attachmentList: {
    display: "flex",
    flexDirection: "column" as const,
    gap: "8px",
  },
  attachmentItem: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    padding: "10px 12px",
    background: "#f9fafb",
    borderRadius: "8px",
    border: "1px solid #f3f4f6",
  },
  attachmentIcon: {
    fontSize: "20px",
  },
  attachmentInfo: {
    flex: 1,
    minWidth: 0,
  },
  attachmentName: {
    fontSize: "13px",
    color: "#1f2937",
    fontWeight: 500,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap" as const,
  },
  attachmentMeta: {
    fontSize: "11px",
    color: "#9ca3af",
    marginTop: "2px",
  },
  timeline: {
    position: "relative" as const,
    paddingLeft: "24px",
  },
  timelineItem: {
    position: "relative" as const,
    paddingBottom: "18px",
    borderLeft: "2px solid #e5e7eb",
    paddingLeft: "18px",
  },
  timelineDot: (color: string) => ({
    position: "absolute" as const,
    left: "-7px",
    top: "0",
    width: "12px",
    height: "12px",
    borderRadius: "50%",
    background: color,
    border: "2px solid #fff",
    boxShadow: `0 0 0 2px ${color}33`,
  }),
  timelineTime: {
    fontSize: "11px",
    color: "#9ca3af",
    marginBottom: "4px",
  },
  timelineContent: {
    fontSize: "13px",
    color: "#1f2937",
    lineHeight: 1.5,
  },
  timelineAction: {
    display: "inline-block",
    padding: "2px 8px",
    borderRadius: "4px",
    fontSize: "11px",
    fontWeight: 500,
    marginRight: "6px",
  },
  timelineRemark: {
    marginTop: "4px",
    padding: "8px 12px",
    background: "#f9fafb",
    borderRadius: "6px",
    fontSize: "12px",
    color: "#4b5563",
    lineHeight: 1.5,
  },
  timelineCountBadge: {
    display: "inline-block",
    padding: "2px 8px",
    background: "#eff6ff",
    color: "#1d4ed8",
    borderRadius: "10px",
    fontSize: "11px",
    fontWeight: 500,
    marginLeft: "6px",
  },
  actionBar: {
    padding: "16px 24px",
    display: "flex",
    gap: "10px",
    flexWrap: "wrap",
    position: "sticky" as const,
    bottom: 0,
    background: "#fff",
    borderTop: "1px solid #f3f4f6",
  },
  actionBtn: (color: string, disabled: boolean) => ({
    flex: 1,
    minWidth: "120px",
    padding: "10px 16px",
    background: disabled ? "#e5e7eb" : color,
    color: disabled ? "#9ca3af" : "#fff",
    border: "none",
    borderRadius: "8px",
    fontSize: "13px",
    fontWeight: 500,
    cursor: disabled ? "not-allowed" : "pointer",
  }),
  editBtn: {
    padding: "10px 16px",
    background: "#fff",
    color: "#4b5563",
    border: "1px solid #d1d5db",
    borderRadius: "8px",
    fontSize: "13px",
    cursor: "pointer",
    fontWeight: 500,
    display: "flex",
    alignItems: "center",
    gap: "6px",
  },
  metaBox: {
    display: "flex",
    gap: "12px",
    flexWrap: "wrap",
  },
  metaItem: {
    flex: 1,
    minWidth: "100px",
    background: "#f9fafb",
    padding: "10px 12px",
    borderRadius: "8px",
  },
  metaLabel: {
    fontSize: "11px",
    color: "#9ca3af",
    marginBottom: "4px",
  },
  metaValue: {
    fontSize: "13px",
    color: "#1f2937",
    fontWeight: 500,
  },
  status: { display: "inline-block", padding: "4px 12px", borderRadius: "12px", fontSize: "13px", fontWeight: 500 },
  label: { fontSize: "12px", color: "#9ca3af" },
  value: { fontSize: "14px", color: "#1f2937", fontWeight: 500 },
  metaRow: { display: "flex", gap: "12px", flexWrap: "wrap", marginTop: "12px" },
  attachments: { display: "flex", flexDirection: "column" as const, gap: "8px" },
  attType: { display: "inline-block", padding: "2px 8px", borderRadius: "4px", fontSize: "11px", fontWeight: 500, background: "#eff6ff", color: "#1d4ed8" },
  emptyText: { fontSize: "13px", color: "#9ca3af", textAlign: "center" as const, padding: "16px" },
  trackItem: { position: "relative" as const, paddingBottom: "18px", borderLeft: "2px solid #e5e7eb", paddingLeft: "18px" },
  trackContent: { fontSize: "13px", color: "#1f2937" },
  trackHeader: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" },
  trackAction: { display: "inline-block", padding: "2px 8px", borderRadius: "4px", fontSize: "11px", fontWeight: 500, background: "#eff6ff", color: "#1d4ed8", marginRight: "6px" },
  trackTime: { fontSize: "11px", color: "#9ca3af" },
  trackOperator: { fontSize: "12px", color: "#6b7280", marginBottom: "4px" },
  trackRemark: { marginTop: "4px", padding: "8px 12px", background: "#f9fafb", borderRadius: "6px", fontSize: "12px", color: "#4b5563", lineHeight: 1.5 },
  trackDot: { position: "absolute" as const, left: "-7px", top: "0", width: "12px", height: "12px", borderRadius: "50%", background: "#3b82f6", border: "2px solid #fff", boxShadow: "0 0 0 2px #3b82f633" },
  primaryBtn: { flex: 1, padding: "10px 16px", background: "#3b82f6", color: "#fff", border: "none", borderRadius: "8px", fontSize: "13px", fontWeight: 500, cursor: "pointer" },
  successBtn: { flex: 1, padding: "10px 16px", background: "#10b981", color: "#fff", border: "none", borderRadius: "8px", fontSize: "13px", fontWeight: 500, cursor: "pointer" },
  warnBtn: { flex: 1, padding: "10px 16px", background: "#f59e0b", color: "#fff", border: "none", borderRadius: "8px", fontSize: "13px", fontWeight: 500, cursor: "pointer" },
};

const modalStyles = {
  overlay: {
    position: "fixed" as const,
    inset: 0,
    background: "rgba(0,0,0,0.45)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 1000,
    padding: "20px",
  },
  modal: {
    background: "#fff",
    borderRadius: "14px",
    width: "100%",
    maxWidth: "640px",
    maxHeight: "85vh",
    display: "flex",
    flexDirection: "column" as const,
    boxShadow: "0 20px 60px rgba(0,0,0,0.2)",
  },
  modalWide: {
    background: "#fff",
    borderRadius: "14px",
    width: "100%",
    maxWidth: "760px",
    maxHeight: "85vh",
    display: "flex",
    flexDirection: "column" as const,
    boxShadow: "0 20px 60px rgba(0,0,0,0.2)",
  },
  header: {
    padding: "20px 24px",
    borderBottom: "1px solid #f3f4f6",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerTitle: {
    fontSize: "17px",
    fontWeight: "bold",
    color: "#1f2937",
    margin: 0,
  },
  headerSub: {
    fontSize: "12px",
    color: "#6b7280",
    marginTop: "4px",
  },
  closeBtn: {
    width: "32px",
    height: "32px",
    borderRadius: "8px",
    border: "none",
    background: "#f3f4f6",
    cursor: "pointer",
    fontSize: "18px",
    color: "#6b7280",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },
  body: {
    padding: "24px",
    overflowY: "auto" as const,
    flex: 1,
  },
  tipBar: {
    padding: "12px 14px",
    borderRadius: "8px",
    background: "#eff6ff",
    border: "1px solid #bfdbfe",
    marginBottom: "20px",
    fontSize: "13px",
    color: "#1e40af",
    lineHeight: 1.6,
  },
  warnBar: {
    padding: "12px 14px",
    borderRadius: "8px",
    background: "#fffbeb",
    border: "1px solid #fde68a",
    marginBottom: "20px",
    fontSize: "13px",
    color: "#92400e",
    lineHeight: 1.6,
  },
  dangerBar: {
    padding: "12px 14px",
    borderRadius: "8px",
    background: "#fef2f2",
    border: "1px solid #fecaca",
    marginBottom: "20px",
    fontSize: "13px",
    color: "#991b1b",
    lineHeight: 1.6,
  },
  grid2: {
    display: "grid",
    gridTemplateColumns: "repeat(2, 1fr)",
    gap: "14px 20px",
    marginBottom: "18px",
  },
  field: {
    display: "flex",
    flexDirection: "column" as const,
    gap: "6px",
  },
  fieldFull: {
    display: "flex",
    flexDirection: "column" as const,
    gap: "6px",
    marginBottom: "14px",
  },
  label: {
    fontSize: "13px",
    fontWeight: 500,
    color: "#374151",
  },
  required: {
    color: "#dc2626",
    marginLeft: "2px",
  },
  input: {
    padding: "10px 12px",
    border: "1px solid #d1d5db",
    borderRadius: "8px",
    fontSize: "13px",
    outline: "none",
    background: "#fff",
    width: "100%",
    boxSizing: "border-box" as const,
  },
  textarea: {
    padding: "10px 12px",
    border: "1px solid #d1d5db",
    borderRadius: "8px",
    fontSize: "13px",
    outline: "none",
    background: "#fff",
    width: "100%",
    minHeight: "90px",
    resize: "vertical" as const,
    fontFamily: "inherit",
    boxSizing: "border-box" as const,
  },
  select: {
    padding: "10px 12px",
    border: "1px solid #d1d5db",
    borderRadius: "8px",
    fontSize: "13px",
    outline: "none",
    background: "#fff",
    width: "100%",
    boxSizing: "border-box" as const,
  },
  numberInput: {
    padding: "10px 12px",
    border: "1px solid #d1d5db",
    borderRadius: "8px",
    fontSize: "13px",
    outline: "none",
    background: "#fff",
    width: "100%",
    boxSizing: "border-box" as const,
  },
  infoRow: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    padding: "10px 12px",
    background: "#f9fafb",
    borderRadius: "8px",
    marginBottom: "12px",
  },
  infoLabel: {
    fontSize: "12px",
    color: "#6b7280",
    minWidth: "70px",
  },
  infoValue: {
    fontSize: "13px",
    color: "#1f2937",
    fontWeight: 500,
  },
  footer: {
    padding: "16px 24px",
    borderTop: "1px solid #f3f4f6",
    display: "flex",
    justifyContent: "flex-end",
    gap: "10px",
  },
  cancelBtn: {
    padding: "10px 22px",
    background: "#fff",
    color: "#4b5563",
    border: "1px solid #d1d5db",
    borderRadius: "8px",
    fontSize: "13px",
    cursor: "pointer",
    fontWeight: 500,
  },
  confirmBtn: {
    padding: "10px 22px",
    background: "#3b82f6",
    color: "#fff",
    border: "none",
    borderRadius: "8px",
    fontSize: "13px",
    cursor: "pointer",
    fontWeight: 500,
  },
  summaryCards: {
    display: "grid",
    gridTemplateColumns: "repeat(3, 1fr)",
    gap: "12px",
    marginBottom: "24px",
  },
  summaryCard: (color: string) => ({
    padding: "16px",
    borderRadius: "10px",
    border: `1px solid ${color}33`,
    background: `${color}08`,
    textAlign: "center" as const,
  }),
  summaryNum: (color: string) => ({
    fontSize: "28px",
    fontWeight: "bold",
    color,
    marginBottom: "4px",
  }),
  summaryLabel: {
    fontSize: "12px",
    color: "#6b7280",
  },
  sectionDivider: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    margin: "20px 0 14px 0",
  },
  sectionDividerText: (color: string) => ({
    fontSize: "13px",
    fontWeight: 600,
    color,
  }),
  sectionDividerLine: {
    flex: 1,
    height: "1px",
    background: "#f3f4f6",
  },
  failItem: {
    padding: "14px",
    borderRadius: "10px",
    border: "1px solid #fecaca",
    background: "#fef2f2",
    marginBottom: "10px",
  },
  failHeader: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: "8px",
    flexWrap: "wrap",
    gap: "8px",
  },
  failLeft: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    flexWrap: "wrap",
  },
  errorCodeBadge: {
    padding: "3px 10px",
    borderRadius: "6px",
    background: "#dc2626",
    color: "#fff",
    fontSize: "11px",
    fontWeight: 600,
    fontFamily: "monospace",
  },
  failName: {
    fontSize: "14px",
    fontWeight: 600,
    color: "#1f2937",
  },
  failMeta: {
    fontSize: "12px",
    color: "#6b7280",
  },
  failIdBadge: {
    padding: "3px 10px",
    borderRadius: "6px",
    background: "#fff",
    border: "1px solid #fecaca",
    color: "#991b1b",
    fontSize: "11px",
    fontWeight: 500,
  },
  failMessage: {
    fontSize: "13px",
    color: "#991b1b",
    marginBottom: "6px",
    lineHeight: 1.5,
  },
  failDetail: {
    padding: "8px 12px",
    borderRadius: "6px",
    background: "#fff",
    border: "1px solid #fee2e2",
    fontSize: "12px",
    color: "#7f1d1d",
    lineHeight: 1.6,
  },
  successItem: {
    padding: "12px 14px",
    borderRadius: "10px",
    border: "1px solid #bbf7d0",
    background: "#f0fdf4",
    marginBottom: "8px",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: "8px",
  },
  successLeft: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    flexWrap: "wrap",
  },
  successIcon: {
    fontSize: "18px",
    color: "#15803d",
  },
  successName: {
    fontSize: "13px",
    fontWeight: 500,
    color: "#166534",
  },
  successMeta: {
    fontSize: "12px",
    color: "#6b7280",
  },
  flowArrow: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    fontSize: "12px",
    color: "#15803d",
  },
  resultScroll: {
    maxHeight: "400px",
    overflowY: "auto" as const,
    paddingRight: "4px",
  },
  loginPage: {
    minHeight: "100vh",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
    padding: "20px",
  },
  loginCard: {
    background: "#fff",
    borderRadius: "16px",
    padding: "40px 36px",
    width: "100%",
    maxWidth: "420px",
    boxShadow: "0 20px 60px rgba(0,0,0,0.2)",
  },
  loginLogo: {
    textAlign: "center" as const,
    marginBottom: "8px",
    fontSize: "40px",
  },
  loginTitle: {
    fontSize: "22px",
    fontWeight: "bold",
    color: "#1f2937",
    textAlign: "center" as const,
    margin: 0,
    marginBottom: "6px",
  },
  loginSubtitle: {
    fontSize: "13px",
    color: "#6b7280",
    textAlign: "center" as const,
    marginBottom: "32px",
  },
  loginField: {
    marginBottom: "18px",
  },
  loginLabel: {
    display: "block",
    fontSize: "13px",
    fontWeight: 500,
    color: "#374151",
    marginBottom: "8px",
  },
  loginInput: {
    width: "100%",
    padding: "12px 14px",
    border: "1px solid #d1d5db",
    borderRadius: "8px",
    fontSize: "14px",
    outline: "none",
    boxSizing: "border-box" as const,
  },
  loginBtn: {
    width: "100%",
    padding: "12px",
    background: "#3b82f6",
    color: "#fff",
    border: "none",
    borderRadius: "8px",
    fontSize: "15px",
    fontWeight: 600,
    cursor: "pointer",
    marginTop: "12px",
  },
  loginDemo: {
    marginTop: "24px",
    padding: "16px",
    background: "#f9fafb",
    borderRadius: "10px",
    border: "1px solid #f3f4f6",
  },
  loginDemoTitle: {
    fontSize: "12px",
    fontWeight: 600,
    color: "#6b7280",
    marginBottom: "10px",
  },
  loginDemoList: {
    display: "flex",
    flexDirection: "column" as const,
    gap: "8px",
  },
  loginDemoItem: {
    padding: "8px 10px",
    background: "#fff",
    borderRadius: "6px",
    border: "1px solid #f3f4f6",
    fontSize: "12px",
    color: "#4b5563",
    cursor: "pointer",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
  },
  demoBadge: {
    padding: "2px 8px",
    borderRadius: "4px",
    fontSize: "11px",
    fontWeight: 500,
  },
  tip: { padding: "12px 14px", borderRadius: "8px", background: "#f9fafb", border: "1px solid #e5e7eb", marginBottom: "16px", fontSize: "13px", color: "#374151", lineHeight: 1.6 },
};