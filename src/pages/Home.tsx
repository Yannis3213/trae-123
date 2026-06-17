import { createSignal, createEffect, For, Show } from "solid-js";
import { api } from "../lib/api";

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

export default function Home(props: { onLogout: () => void }) {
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
    props.onLogout();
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
      return item.status === "returned" || item.sign_status === "to_sign";
    }
    return false;
  };

  const openHandleModal = (action: string) => {
    setHandleAction(action);
    setShowHandleModal(true);
  };

  const handleBatch = async (action: string, remark: string) => {
    setLoading(true);
    try {
      const res: any = await api.batchHandle(selectedIds(), action, remark);
      showMessage(
        `批量操作完成：成功 ${res.success_count} 条，失败 ${res.fail_count} 条`,
        res.success_count > 0 ? "success" : "error"
      );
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
    abnormalReason?: string
  ) => {
    setLoading(true);
    try {
      await api.handleAssessment(id, {
        action,
        remark,
        abnormal_reason: abnormalReason,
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
              共 {total()} 条，第 {page()}/{totalPages()} 页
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
                disabled={page() >= totalPages()}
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
              canHandle={canHandle()}
              canReview={canReview()}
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
          onSubmit={(remark) => handleBatch(handleAction(), remark)}
          loading={loading()}
        />
      </Show>
    </div>
  );
}

function DetailPanel(props: {
  detail: Assessment;
  user: User;
  onAction: (id: number, action: string, remark?: string, abnormalReason?: string) => void;
  onRefresh: () => void;
  canEdit: boolean;
  canHandle: boolean;
  canReview: boolean;
}) {
  const d = props.detail;
  const [showEdit, setShowEdit] = createSignal(false);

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
            <span style={detailStyles.value}>
              {d.score > 0 ? d.score : "未录入"}
            </span>
          </div>
        </div>
      </div>

      <div style={detailStyles.section}>
        <h4 style={detailStyles.sectionTitle}>学习建议</h4>
        <p style={detailStyles.suggestion}>
          {d.suggestion || "暂无学习建议"}
        </p>
      </div>

      {d.abnormal_reason && (
        <div style={{ ...detailStyles.section, background: "#fef2f2" }}>
          <h4 style={{ ...detailStyles.sectionTitle, color: "#dc2626" }}>
            异常原因
          </h4>
          <p style={{ ...detailStyles.suggestion, color: "#991b1b" }}>
            {d.abnormal_reason}
          </p>
        </div>
      )}

      {d.correction_note && (
        <div style={{ ...detailStyles.section, background: "#fffbeb" }}>
          <h4 style={{ ...detailStyles.sectionTitle, color: "#d97706" }}>
            补正说明
          </h4>
          <p style={{ ...detailStyles.suggestion, color: "#92400e" }}>
            {d.correction_note}
          </p>
        </div>
      )}

      <div style={detailStyles.section}>
        <h4 style={detailStyles.sectionTitle}>相关附件</h4>
        <div style={detailStyles.attachments}>
          {d.attachments && d.attachments.length > 0 ? (
            d.attachments.map((att) => (
              <div key={att.id} style={detailStyles.attachmentItem}>
                <span>📄 {att.file_name}</span>
                <span style={detailStyles.attType}>
                  {att.type === "enrollment"
                    ? "报名表"
                    : att.type === "score"
                    ? "成绩"
                    : "建议"}
                </span>
              </div>
            ))
          ) : (
            <p style={detailStyles.emptyText}>暂无附件</p>
          )}
        </div>
      </div>

      <div style={detailStyles.section}>
        <h4 style={detailStyles.sectionTitle}>处理轨迹</h4>
        <div style={detailStyles.timeline}>
          {d.tracks && d.tracks.length > 0 ? (
            d.tracks.map((track) => (
              <div key={track.id} style={detailStyles.trackItem}>
                <div style={detailStyles.trackDot}></div>
                <div style={detailStyles.trackContent}>
                  <div style={detailStyles.trackHeader}>
                    <span style={detailStyles.trackAction}>{track.action}</span>
                    <span style={detailStyles.trackTime}>
                      {new Date(track.created_at).toLocaleString("zh-CN")}
                    </span>
                  </div>
                  <div style={detailStyles.trackOperator}>
                    {track.operator_name} ({roleMap[track.operator_role] || track.operator_role})
                  </div>
                  {track.remark && (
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
        {props.canEdit && (
          <button style={detailStyles.primaryBtn}>编辑</button>
        )}
        {props.canHandle &&
          d.sign_status === "to_sign" &&
          d.status !== "completed" && (
            <>
              <button
                onClick={() =>
                  props.onAction(d.id, "approve")
                }
                style={detailStyles.successBtn}
              >
                通过
              </button>
              <button
                onClick={() => {
                  const reason = prompt("请输入退回原因：");
                  if (reason) {
                    props.onAction(d.id, "return", "", reason);
                  }
                }}
                style={detailStyles.warnBtn}
              >
                退回
              </button>
            </>
          )}
        {props.canReview && d.status === "completed" && d.sign_status !== "signed" && (
          <>
            <button
              onClick={() => props.onAction(d.id, "approve")}
              style={detailStyles.successBtn}
            >
              复核通过
            </button>
            <button
              onClick={() => {
                const reason = prompt("请输入退回原因：");
                if (reason) {
                  props.onAction(d.id, "return", "", reason);
                }
              }}
              style={detailStyles.warnBtn}
            >
              复核退回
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
          <h3>新建测评记录</h3>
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
              disabled={loading()}
              style={modalStyles.confirmBtn}
            >
              {loading() ? "提交中..." : "提交"}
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
  onSubmit: (remark: string) => void;
  loading: boolean;
}) {
  const [remark, setRemark] = createSignal("");
  const isReturn = props.action === "return";
  const title = props.action === "approve" ? "批量通过" : "批量退回";

  const handleSubmit = (e: Event) => {
    e.preventDefault();
    if (isReturn && !remark()) {
      alert("请输入退回原因");
      return;
    }
    props.onSubmit(remark());
  };

  return (
    <div style={modalStyles.overlay} onClick={props.onClose}>
      <div style={modalStyles.modal} onClick={(e) => e.stopPropagation()}>
        <div style={modalStyles.header}>
          <h3>{title}</h3>
          <button onClick={props.onClose} style={modalStyles.closeBtn}>
            ×
          </button>
        </div>
        <form onSubmit={handleSubmit} style={modalStyles.body}>
          <p style={{ marginBottom: "16px" }}>
            确定要{title}选中的 <strong>{props.count}</strong> 条记录吗？
          </p>
          {isReturn && (
            <div style={modalStyles.field}>
              <label style={modalStyles.label}>退回原因 *</label>
              <textarea
                value={remark()}
                onInput={(e) => setRemark(e.target.value)}
                style={{ ...modalStyles.input, minHeight: "80px" }}
                placeholder="请输入退回原因"
                rows={3}
                required
              />
            </div>
          )}
          {!isReturn && (
            <div style={modalStyles.field}>
              <label style={modalStyles.label}>备注</label>
              <textarea
                value={remark()}
                onInput={(e) => setRemark(e.target.value)}
                style={{ ...modalStyles.input, minHeight: "80px" }}
                placeholder="可选备注信息"
                rows={3}
              />
            </div>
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
              {props.loading ? "处理中..." : "确认"}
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
    background: "#f3f4f6",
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
    borderRadius: "6px",
    background: "#f3f4f6",
    color: "#6b7280",
    fontSize: "13px",
  },
  main: {
    flex: 1,
    display: "flex",
    gap: "16px",
    padding: "16px 24px",
    minHeight: 0,
  },
  content: {
    flex: 1,
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    minWidth: 0,
  },
  statsRow: {
    display: "grid",
    gridTemplateColumns: "repeat(4, 1fr)",
    gap: "12px",
  },
  statCard: {
    background: "#fff",
    borderRadius: "8px",
    padding: "16px 20px",
    border: "1px solid #e5e7eb",
  },
  statLabel: {
    fontSize: "13px",
    color: "#6b7280",
    marginBottom: "8px",
  },
  statValue: {
    fontSize: "28px",
    fontWeight: "bold",
  },
  filterBar: {
    background: "#fff",
    borderRadius: "8px",
    padding: "12px 16px",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "12px",
    border: "1px solid #e5e7eb",
  },
  filterLeft: {
    display: "flex",
    gap: "8px",
    alignItems: "center",
    flexWrap: "wrap",
  },
  filterRight: {
    display: "flex",
    gap: "8px",
    alignItems: "center",
  },
  filterSelect: {
    padding: "8px 12px",
    border: "1px solid #d1d5db",
    borderRadius: "6px",
    fontSize: "13px",
    background: "#fff",
    outline: "none",
  },
  searchInput: {
    padding: "8px 12px",
    border: "1px solid #d1d5db",
    borderRadius: "6px",
    fontSize: "13px",
    width: "220px",
    outline: "none",
  },
  searchBtn: {
    padding: "8px 16px",
    background: "#3b82f6",
    color: "#fff",
    borderRadius: "6px",
    fontSize: "13px",
  },
  resetBtn: {
    padding: "8px 16px",
    background: "#f3f4f6",
    color: "#6b7280",
    borderRadius: "6px",
    fontSize: "13px",
  },
  primaryBtn: {
    padding: "8px 16px",
    background: "#3b82f6",
    color: "#fff",
    borderRadius: "6px",
    fontSize: "13px",
    fontWeight: "500",
  },
  successBtn: {
    padding: "8px 16px",
    background: "#10b981",
    color: "#fff",
    borderRadius: "6px",
    fontSize: "13px",
    fontWeight: "500",
  },
  warnBtn: {
    padding: "8px 16px",
    background: "#f59e0b",
    color: "#fff",
    borderRadius: "6px",
    fontSize: "13px",
    fontWeight: "500",
  },
  batchBar: {
    background: "#fff",
    borderRadius: "8px",
    padding: "10px 16px",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    border: "1px solid #e5e7eb",
  },
  batchInfo: {
    fontSize: "13px",
    color: "#6b7280",
  },
  batchActions: {
    display: "flex",
    gap: "8px",
  },
  listContainer: {
    background: "#fff",
    borderRadius: "8px",
    border: "1px solid #e5e7eb",
    overflow: "hidden",
    flex: 1,
    overflowY: "auto",
  },
  table: {
    width: "100%",
    borderCollapse: "collapse",
    fontSize: "13px",
  },
  tableHeader: {
    background: "#f9fafb",
    position: "sticky",
    top: 0,
  },
  tableRow: {
    borderBottom: "1px solid #f3f4f6",
    cursor: "pointer",
    transition: "background 0.15s",
  },
  th: {
    padding: "12px",
    textAlign: "left",
    fontWeight: "500",
    color: "#6b7280",
    fontSize: "12px",
    borderBottom: "1px solid #e5e7eb",
  },
  td: {
    padding: "12px",
  },
  bold: {
    fontWeight: "500",
    color: "#1f2937",
  },
  statusTag: {
    display: "inline-block",
    padding: "2px 8px",
    borderRadius: "4px",
    fontSize: "11px",
    fontWeight: "500",
  },
  linkBtn: {
    color: "#3b82f6",
    background: "none",
    fontSize: "13px",
    padding: 0,
  },
  emptyRow: {
    textAlign: "center",
    padding: "40px",
    color: "#9ca3af",
  },
  pagination: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "12px 16px",
    background: "#fff",
    borderRadius: "8px",
    border: "1px solid #e5e7eb",
  },
  pageInfo: {
    fontSize: "13px",
    color: "#6b7280",
  },
  pageBtns: {
    display: "flex",
    gap: "8px",
  },
  pageBtn: {
    padding: "6px 14px",
    border: "1px solid #d1d5db",
    borderRadius: "6px",
    background: "#fff",
    fontSize: "13px",
    color: "#374151",
  },
  sidebar: {
    width: "380px",
    background: "#fff",
    borderRadius: "8px",
    border: "1px solid #e5e7eb",
    overflowY: "auto",
    flexShrink: 0,
  },
  sidebarEmpty: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    height: "100%",
    minHeight: "400px",
    color: "#9ca3af",
  },
  emptyIcon: {
    fontSize: "48px",
    marginBottom: "12px",
  },
  messageToast: {
    position: "fixed",
    top: "80px",
    left: "50%",
    transform: "translateX(-50%)",
    padding: "10px 20px",
    borderRadius: "8px",
    fontSize: "14px",
    zIndex: 1000,
    boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
    animation: "fadeIn 0.3s",
  },
};

const detailStyles = {
  wrapper: {
    padding: "20px",
    display: "flex",
    flexDirection: "column",
    gap: "16px",
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    paddingBottom: "12px",
    borderBottom: "1px solid #e5e7eb",
  },
  title: {
    fontSize: "16px",
    fontWeight: "600",
    color: "#1f2937",
    margin: 0,
  },
  status: {
    padding: "4px 10px",
    borderRadius: "4px",
    fontSize: "12px",
    fontWeight: "500",
  },
  section: {
    background: "#f9fafb",
    borderRadius: "8px",
    padding: "14px",
  },
  sectionTitle: {
    fontSize: "14px",
    fontWeight: "600",
    color: "#374151",
    marginBottom: "10px",
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: "10px",
  },
  item: {
    display: "flex",
    flexDirection: "column",
    gap: "2px",
  },
  label: {
    fontSize: "11px",
    color: "#9ca3af",
  },
  value: {
    fontSize: "13px",
    color: "#1f2937",
    fontWeight: "500",
  },
  suggestion: {
    fontSize: "13px",
    color: "#4b5563",
    lineHeight: "1.6",
  },
  attachments: {
    display: "flex",
    flexDirection: "column",
    gap: "6px",
  },
  attachmentItem: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "8px 10px",
    background: "#fff",
    borderRadius: "6px",
    border: "1px solid #e5e7eb",
    fontSize: "12px",
  },
  attType: {
    fontSize: "11px",
    color: "#6b7280",
    background: "#f3f4f6",
    padding: "2px 6px",
    borderRadius: "4px",
  },
  emptyText: {
    fontSize: "12px",
    color: "#9ca3af",
    fontStyle: "italic",
  },
  timeline: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
  },
  trackItem: {
    display: "flex",
    gap: "10px",
    position: "relative",
  },
  trackDot: {
    width: "10px",
    height: "10px",
    borderRadius: "50%",
    background: "#3b82f6",
    marginTop: "4px",
    flexShrink: 0,
  },
  trackContent: {
    flex: 1,
  },
  trackHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
  },
  trackAction: {
    fontSize: "13px",
    fontWeight: "600",
    color: "#1f2937",
  },
  trackTime: {
    fontSize: "11px",
    color: "#9ca3af",
  },
  trackOperator: {
    fontSize: "11px",
    color: "#6b7280",
    marginTop: "2px",
  },
  trackRemark: {
    fontSize: "12px",
    color: "#4b5563",
    marginTop: "4px",
    background: "#fff",
    padding: "6px 8px",
    borderRadius: "4px",
  },
  actionBar: {
    display: "flex",
    gap: "8px",
    paddingTop: "12px",
    borderTop: "1px solid #e5e7eb",
  },
  primaryBtn: {
    flex: 1,
    padding: "10px",
    background: "#3b82f6",
    color: "#fff",
    borderRadius: "6px",
    fontSize: "13px",
    fontWeight: "500",
  },
  successBtn: {
    flex: 1,
    padding: "10px",
    background: "#10b981",
    color: "#fff",
    borderRadius: "6px",
    fontSize: "13px",
    fontWeight: "500",
  },
  warnBtn: {
    flex: 1,
    padding: "10px",
    background: "#f59e0b",
    color: "#fff",
    borderRadius: "6px",
    fontSize: "13px",
    fontWeight: "500",
  },
};

const modalStyles = {
  overlay: {
    position: "fixed",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    background: "rgba(0,0,0,0.5)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 1000,
  },
  modal: {
    background: "#fff",
    borderRadius: "12px",
    width: "90%",
    maxWidth: "560px",
    maxHeight: "85vh",
    overflow: "auto",
  },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "16px 20px",
    borderBottom: "1px solid #e5e7eb",
  },
  closeBtn: {
    fontSize: "24px",
    color: "#9ca3af",
    background: "none",
    padding: 0,
    lineHeight: 1,
  },
  body: {
    padding: "20px",
  },
  grid2: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: "12px",
    marginBottom: "12px",
  },
  field: {
    marginBottom: "14px",
  },
  label: {
    display: "block",
    marginBottom: "6px",
    fontSize: "13px",
    color: "#4b5563",
    fontWeight: "500",
  },
  input: {
    width: "100%",
    padding: "9px 12px",
    border: "1px solid #d1d5db",
    borderRadius: "6px",
    fontSize: "13px",
    outline: "none",
    boxSizing: "border-box",
  },
  footer: {
    display: "flex",
    justifyContent: "flex-end",
    gap: "10px",
    marginTop: "20px",
    paddingTop: "16px",
    borderTop: "1px solid #e5e7eb",
  },
  cancelBtn: {
    padding: "9px 20px",
    background: "#f3f4f6",
    color: "#6b7280",
    borderRadius: "6px",
    fontSize: "13px",
  },
  confirmBtn: {
    padding: "9px 24px",
    background: "#3b82f6",
    color: "#fff",
    borderRadius: "6px",
    fontSize: "13px",
    fontWeight: "500",
  },
};
