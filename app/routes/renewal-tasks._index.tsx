import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "@remix-run/react";
import { useAuth } from "../utils/auth";
import { fetchRenewalTasks, createRenewalTask } from "../utils/api";
import { STATUS_CONFIG, PRIORITY_CONFIG, RENEWAL_TYPE_CONFIG, ROLE_CONFIG, getStatusActions } from "../utils/constants";

export default function RenewalTasksPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [tasks, setTasks] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(searchParams.get("create") === "1");

  const [filters, setFilters] = useState({
    status: searchParams.get("status") || "",
    renewal_type: searchParams.get("renewal_type") || "",
    priority: searchParams.get("priority") || "",
    keyword: searchParams.get("keyword") || "",
  });

  const [createForm, setCreateForm] = useState({
    member_name: "", member_phone: "", member_id: "",
    membership_type: "年卡", expiry_date: "", renewal_type: "提醒",
    priority: "中", deadline: "", comment: "",
  });
  const [createError, setCreateError] = useState("");

  useEffect(() => {
    loadTasks();
  }, [filters, page]);

  async function loadTasks() {
    setLoading(true);
    try {
      const params = { page: String(page), pageSize: "20" };
      if (filters.status) params.status = filters.status;
      if (filters.renewal_type) params.renewal_type = filters.renewal_type;
      if (filters.priority) params.priority = filters.priority;
      if (filters.keyword) params.keyword = filters.keyword;
      const data = await fetchRenewalTasks(params);
      setTasks(data.tasks || []);
      setTotal(data.total || 0);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  async function handleCreate(e) {
    e.preventDefault();
    setCreateError("");
    if (!createForm.member_name || !createForm.member_id) {
      setCreateError("会员姓名和会员编号为必填项");
      return;
    }
    try {
      const result = await createRenewalTask(createForm);
      setShowCreate(false);
      setCreateForm({ member_name: "", member_phone: "", member_id: "", membership_type: "年卡", expiry_date: "", renewal_type: "提醒", priority: "中", deadline: "", comment: "" });
      loadTasks();
    } catch (err) {
      setCreateError(err.message || "创建失败");
    }
  }

  function handleFilterChange(key, value) {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setPage(1);
  }

  const totalPages = Math.ceil(total / 20);
  const canCreate = ROLE_CONFIG[user?.role]?.canCreate;

  return (
    <div>
      <div className="page-header">
        <h1>续费任务</h1>
        {canCreate && (
          <button className="btn btn-primary" onClick={() => setShowCreate(true)}>+ 创建续费任务</button>
        )}
      </div>

      <div className="filter-bar">
        <div className="filter-item">
          <label>状态</label>
          <select value={filters.status} onChange={(e) => handleFilterChange("status", e.target.value)}>
            <option value="">全部</option>
            <option value="待派发">待派发</option>
            <option value="处理中">处理中</option>
            <option value="已关闭">已关闭</option>
          </select>
        </div>
        <div className="filter-item">
          <label>类型</label>
          <select value={filters.renewal_type} onChange={(e) => handleFilterChange("renewal_type", e.target.value)}>
            <option value="">全部</option>
            <option value="提醒">续费提醒</option>
            <option value="优惠">优惠审批</option>
            <option value="支付回写">支付回写</option>
          </select>
        </div>
        <div className="filter-item">
          <label>优先级</label>
          <select value={filters.priority} onChange={(e) => handleFilterChange("priority", e.target.value)}>
            <option value="">全部</option>
            <option value="高">高</option>
            <option value="中">中</option>
            <option value="低">低</option>
          </select>
        </div>
        <div className="filter-item">
          <label>搜索</label>
          <input
            type="text" placeholder="姓名/手机/会员号" value={filters.keyword}
            onChange={(e) => handleFilterChange("keyword", e.target.value)}
          />
        </div>
      </div>

      {loading ? (
        <div className="empty-state"><p>加载中...</p></div>
      ) : tasks.length === 0 ? (
        <div className="empty-state"><p>暂无续费任务</p></div>
      ) : (
        <div className="card" style={{ padding: 0, overflow: "auto" }}>
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>会员</th>
                <th>类型</th>
                <th>状态</th>
                <th>优先级</th>
                <th>责任人</th>
                <th>当前处理人</th>
                <th>截止时间</th>
                <th>异常标签</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {tasks.map((task) => (
                <tr key={task.id}>
                  <td>{task.id}</td>
                  <td>
                    <strong>{task.member_name}</strong>
                    <br />
                    <span style={{ fontSize: 11, color: "var(--text-secondary)" }}>{task.member_id}</span>
                  </td>
                  <td>
                    <span className="tag" style={{ color: RENEWAL_TYPE_CONFIG[task.renewal_type]?.color, background: RENEWAL_TYPE_CONFIG[task.renewal_type]?.bgColor }}>
                      {RENEWAL_TYPE_CONFIG[task.renewal_type]?.label || task.renewal_type}
                    </span>
                  </td>
                  <td>
                    <span className="status-tag" style={{ color: STATUS_CONFIG[task.status]?.color, background: STATUS_CONFIG[task.status]?.bgColor }}>
                      {task.status}
                    </span>
                  </td>
                  <td>
                    <span className="tag" style={{ color: PRIORITY_CONFIG[task.priority]?.color, background: PRIORITY_CONFIG[task.priority]?.bgColor }}>
                      {task.priority}
                    </span>
                  </td>
                  <td>{task.responsible_person || "-"}</td>
                  <td>{task.current_handler_name || task.current_handler || "-"}</td>
                  <td style={{ fontSize: 12 }}>{task.deadline || "-"}</td>
                  <td>
                    {(task.exception_tags || []).map((tag, i) => (
                      <span key={i} className="exception-tag">{tag}</span>
                    ))}
                    {(!task.exception_tags || task.exception_tags.length === 0) && <span style={{ color: "var(--text-secondary)", fontSize: 12 }}>-</span>}
                  </td>
                  <td>
                    <button className="btn btn-sm" onClick={() => navigate(`/renewal-tasks/${task.id}`)}>详情</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 && (
        <div style={{ display: "flex", gap: 8, justifyContent: "center", marginTop: 16, alignItems: "center" }}>
          <button className="btn btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>上一页</button>
          <span style={{ fontSize: 13, color: "var(--text-secondary)" }}>
            第 {page} / {totalPages} 页（共 {total} 条）
          </span>
          <button className="btn btn-sm" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>下一页</button>
        </div>
      )}

      {showCreate && (
        <div className="modal-overlay" onClick={() => setShowCreate(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ width: 600 }}>
            <h3>创建续费任务</h3>
            {createError && <div className="login-error">{createError}</div>}
            <form onSubmit={handleCreate}>
              <div className="form-row">
                <div className="form-group">
                  <label>会员姓名 *</label>
                  <input required value={createForm.member_name} onChange={(e) => setCreateForm({ ...createForm, member_name: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>会员编号 *</label>
                  <input required value={createForm.member_id} onChange={(e) => setCreateForm({ ...createForm, member_id: e.target.value })} />
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>手机号</label>
                  <input value={createForm.member_phone} onChange={(e) => setCreateForm({ ...createForm, member_phone: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>会籍类型</label>
                  <select value={createForm.membership_type} onChange={(e) => setCreateForm({ ...createForm, membership_type: e.target.value })}>
                    <option value="年卡">年卡</option>
                    <option value="季卡">季卡</option>
                    <option value="月卡">月卡</option>
                  </select>
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>到期日</label>
                  <input type="date" value={createForm.expiry_date} onChange={(e) => setCreateForm({ ...createForm, expiry_date: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>续费类型</label>
                  <select value={createForm.renewal_type} onChange={(e) => setCreateForm({ ...createForm, renewal_type: e.target.value })}>
                    <option value="提醒">续费提醒</option>
                    <option value="优惠">优惠审批</option>
                    <option value="支付回写">支付回写</option>
                  </select>
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>优先级</label>
                  <select value={createForm.priority} onChange={(e) => setCreateForm({ ...createForm, priority: e.target.value })}>
                    <option value="高">高</option>
                    <option value="中">中</option>
                    <option value="低">低</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>截止时间</label>
                  <input type="date" value={createForm.deadline} onChange={(e) => setCreateForm({ ...createForm, deadline: e.target.value })} />
                </div>
              </div>
              <div className="form-group">
                <label>备注</label>
                <textarea rows={2} value={createForm.comment} onChange={(e) => setCreateForm({ ...createForm, comment: e.target.value })} />
              </div>
              <div className="actions-bar">
                <button type="button" className="btn" onClick={() => setShowCreate(false)}>取消</button>
                <button type="submit" className="btn btn-primary">创建</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
