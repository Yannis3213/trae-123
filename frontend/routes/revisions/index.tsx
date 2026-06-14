import { useState, useEffect } from "preact/hooks";
import AppLayout from "../components/AppLayout.tsx";
import {
  getRevisionList,
  createRevision,
  batchUpdate,
  statusNames,
  statusColors,
  groupNames,
  KnowledgeRevision,
} from "../utils/api.ts";

export default function RevisionsPage() {
  const [revisions, setRevisions] = useState<KnowledgeRevision[]>([]);
  const [stats, setStats] = useState<any>({});
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [group, setGroup] = useState("");
  const [keyword, setKeyword] = useState("");
  const [category, setCategory] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize] = useState(10);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [batchAction, setBatchAction] = useState("");
  const [createForm, setCreateForm] = useState({
    title: "",
    category: "",
    description: "",
    priority: "medium",
  });
  const [batchOpinion, setBatchOpinion] = useState("");
  const [batchHandler, setBatchHandler] = useState("");
  const [user, setUser] = useState<any>(null);
  const [message, setMessage] = useState<{ type: string; text: string } | null>(null);

  useEffect(() => {
    const userStr = localStorage.getItem("user");
    if (userStr) {
      setUser(JSON.parse(userStr));
    }

    const params = new URLSearchParams(window.location.search);
    if (params.get("group")) {
      setGroup(params.get("group") || "");
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [group, keyword, category, page]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const result = await getRevisionList({
        group,
        keyword,
        category,
        page,
        page_size: pageSize,
      });
      if (result.code === 0 && result.data) {
        setRevisions(result.data.list);
        setStats(result.data.stats);
        setTotal(result.data.total);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const showMessage = (type: string, text: string) => {
    setMessage({ type, text });
    setTimeout(() => setMessage(null), 3000);
  };

  const handleSelectAll = (e: Event) => {
    const checked = (e.target as HTMLInputElement).checked;
    if (checked) {
      setSelectedIds(revisions.map((r) => r.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelect = (id: number, e: Event) => {
    const checked = (e.target as HTMLInputElement).checked;
    if (checked) {
      setSelectedIds([...selectedIds, id]);
    } else {
      setSelectedIds(selectedIds.filter((x) => x !== id));
    }
  };

  const handleCreate = async (e: Event) => {
    e.preventDefault();
    if (!createForm.title) {
      showMessage("error", "请输入标题");
      return;
    }

    try {
      const result = await createRevision(createForm);
      if (result.code === 0) {
        showMessage("success", "创建成功");
        setShowCreateModal(false);
        setCreateForm({ title: "", category: "", description: "", priority: "medium" });
        fetchData();
      } else {
        showMessage("error", result.message);
      }
    } catch (err) {
      showMessage("error", "创建失败");
    }
  };

  const handleBatchAction = async (e: Event) => {
    e.preventDefault();
    if (selectedIds.length === 0) {
      showMessage("error", "请先选择要操作的单据");
      return;
    }

    try {
      const result = await batchUpdate({
        ids: selectedIds,
        action: batchAction,
        opinion: batchOpinion,
        handler: batchHandler,
      });
      if (result.code === 0) {
        showMessage(
          "success",
          `批量操作完成：成功 ${result.data?.success_count || 0} 条，失败 ${result.data?.fail_count || 0} 条`
        );
        setShowBatchModal(false);
        setSelectedIds([]);
        setBatchOpinion("");
        setBatchHandler("");
        fetchData();
      } else {
        showMessage("error", result.message);
      }
    } catch (err) {
      showMessage("error", "操作失败");
    }
  };

  const openBatchModal = (action: string) => {
    if (selectedIds.length === 0) {
      showMessage("error", "请先选择要操作的单据");
      return;
    }
    setBatchAction(action);
    setShowBatchModal(true);
  };

  const categories = ["售后服务", "会员服务", "物流配送", "财务管理", "产品信息", "服务规范"];

  return (
    <AppLayout activeMenu="revisions">
      {message && (
        <div class={`alert alert-${message.type}`} style="margin-bottom: 16px;">
          {message.text}
        </div>
      )}

      <div class="stats-row">
        <div class="stat-card" onClick={() => { setGroup(""); setPage(1); }} style="cursor: pointer;">
          <div class="stat-value" style="color: #1890ff;">{stats.total || 0}</div>
          <div class="stat-label">全部单据</div>
        </div>
        <div
          class="stat-card"
          onClick={() => { setGroup("pending"); setPage(1); }}
          style={`cursor: pointer; ${group === "pending" ? "border: 2px solid #faad14;" : ""}`}
        >
          <div class="stat-value" style="color: #faad14;">{stats.pending || 0}</div>
          <div class="stat-label">待派发</div>
        </div>
        <div
          class="stat-card"
          onClick={() => { setGroup("processing"); setPage(1); }}
          style={`cursor: pointer; ${group === "processing" ? "border: 2px solid #52c41a;" : ""}`}
        >
          <div class="stat-value" style="color: #52c41a;">{stats.processing || 0}</div>
          <div class="stat-label">处理中</div>
        </div>
        <div
          class="stat-card"
          onClick={() => { setGroup("closed"); setPage(1); }}
          style={`cursor: pointer; ${group === "closed" ? "border: 2px solid #8c8c8c;" : ""}`}
        >
          <div class="stat-value" style="color: #8c8c8c;">{stats.closed || 0}</div>
          <div class="stat-label">已关闭</div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title">知识修订单列表</div>
          <div class="flex gap-8">
            {user?.role === "quality_supervisor" && (
              <button
                class="btn btn-primary btn-sm"
                onClick={() => setShowCreateModal(true)}
              >
                + 新建登记
              </button>
            )}
            {selectedIds.length > 0 && (
              <span class="text-sm text-gray">已选择 {selectedIds.length} 项</span>
            )}
          </div>
        </div>

        <div class="filter-row">
          <div class="filter-item">
            <span class="filter-label">分类：</span>
            <select
              class="form-input"
              style="width: 150px;"
              value={category}
              onChange={(e) => {
                setCategory((e.target as HTMLSelectElement).value);
                setPage(1);
              }}
            >
              <option value="">全部分类</option>
              {categories.map((c) => (
                <option value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div class="filter-item">
            <span class="filter-label">搜索：</span>
            <input
              type="text"
              class="form-input"
              style="width: 200px;"
              placeholder="单号/标题/描述"
              value={keyword}
              onInput={(e) => setKeyword((e.target as HTMLInputElement).value)}
              onKeyDown={(e) => {
                if ((e as KeyboardEvent).key === "Enter") {
                  setPage(1);
                }
              }}
            />
          </div>
          <button class="btn btn-default btn-sm" onClick={() => {
            setGroup("");
            setKeyword("");
            setCategory("");
            setPage(1);
          }}>
            重置
          </button>
        </div>

        {user?.role === "quality_supervisor" && (
          <div class="filter-row" style="margin-bottom: 12px;">
            <span class="text-sm text-gray">批量操作：</span>
            <button class="btn btn-default btn-sm" onClick={() => openBatchModal("dispatch")}>
              批量派发
            </button>
            <button class="btn btn-default btn-sm" onClick={() => openBatchModal("dispatch_revision")}>
              批量派发修订
            </button>
            <button class="btn btn-default btn-sm" onClick={() => openBatchModal("dispatch_confirm")}>
              批量提交确认
            </button>
          </div>
        )}

        <table>
          <thead>
            <tr>
              <th style="width: 40px;">
                <input
                  type="checkbox"
                  checked={selectedIds.length === revisions.length && revisions.length > 0}
                  onChange={handleSelectAll}
                />
              </th>
              <th>单据号</th>
              <th>标题</th>
              <th>分类</th>
              <th>状态</th>
              <th>当前处理人</th>
              <th>优先级</th>
              <th>创建时间</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colspan="9" style="text-align: center; padding: 40px;">加载中...</td>
              </tr>
            ) : revisions.length === 0 ? (
              <tr>
                <td colspan="9" style="text-align: center; padding: 40px; color: #999;">
                  暂无数据
                </td>
              </tr>
            ) : (
              revisions.map((r) => (
                <tr key={r.id}>
                  <td>
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(r.id)}
                      onChange={(e) => handleSelect(r.id, e)}
                    />
                  </td>
                  <td class="text-sm">{r.revision_no}</td>
                  <td>
                    <a href={`/revisions/${r.id}`} class="link">
                      {r.title}
                    </a>
                    {r.is_overdue && (
                      <span class="badge" style="margin-left: 8px;">逾期</span>
                    )}
                  </td>
                  <td class="text-sm">{r.category || "-"}</td>
                  <td>
                    <span
                      class="status-tag"
                      style={`background: ${statusColors[r.status] || "#999"}`}
                    >
                      {statusNames[r.status] || r.status}
                    </span>
                  </td>
                  <td class="text-sm">{r.current_handler || "-"}</td>
                  <td class="text-sm">
                    {r.priority === "high" ? "高" : r.priority === "low" ? "低" : "中"}
                  </td>
                  <td class="text-sm text-gray">
                    {new Date(r.created_at).toLocaleString("zh-CN")}
                  </td>
                  <td>
                    <a href={`/revisions/${r.id}`} class="link text-sm">
                      详情
                    </a>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        <div class="pagination">
          <span class="text-sm text-gray">共 {total} 条</span>
          <button
            class="btn btn-default btn-sm"
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
          >
            上一页
          </button>
          <span class="text-sm">第 {page} 页</span>
          <button
            class="btn btn-default btn-sm"
            disabled={page * pageSize >= total}
            onClick={() => setPage(page + 1)}
          >
            下一页
          </button>
        </div>
      </div>

      {showCreateModal && (
        <div class="modal-overlay" onClick={() => setShowCreateModal(false)}>
          <div class="modal" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <div class="modal-title">新建知识修订单登记</div>
              <button class="close-btn" onClick={() => setShowCreateModal(false)}>×</button>
            </div>
            <form onSubmit={handleCreate}>
              <div class="modal-body">
                <div class="form-item">
                  <label class="form-label">标题 <span style="color: red;">*</span></label>
                  <input
                    type="text"
                    class="form-input"
                    value={createForm.title}
                    onInput={(e) => setCreateForm({ ...createForm, title: (e.target as HTMLInputElement).value })}
                    placeholder="请输入标题"
                  />
                </div>
                <div class="form-item">
                  <label class="form-label">分类</label>
                  <select
                    class="form-select"
                    value={createForm.category}
                    onChange={(e) => setCreateForm({ ...createForm, category: (e.target as HTMLSelectElement).value })}
                  >
                    <option value="">请选择</option>
                    {categories.map((c) => (
                      <option value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div class="form-item">
                  <label class="form-label">优先级</label>
                  <select
                    class="form-select"
                    value={createForm.priority}
                    onChange={(e) => setCreateForm({ ...createForm, priority: (e.target as HTMLSelectElement).value })}
                  >
                    <option value="high">高</option>
                    <option value="medium">中</option>
                    <option value="low">低</option>
                  </select>
                </div>
                <div class="form-item">
                  <label class="form-label">描述</label>
                  <textarea
                    class="form-textarea"
                    value={createForm.description}
                    onInput={(e) => setCreateForm({ ...createForm, description: (e.target as HTMLTextAreaElement).value })}
                    placeholder="请输入问题描述"
                  />
                </div>
              </div>
              <div class="modal-footer">
                <button type="button" class="btn btn-default" onClick={() => setShowCreateModal(false)}>
                  取消
                </button>
                <button type="submit" class="btn btn-primary">
                  创建
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showBatchModal && (
        <div class="modal-overlay" onClick={() => setShowBatchModal(false)}>
          <div class="modal" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <div class="modal-title">批量操作</div>
              <button class="close-btn" onClick={() => setShowBatchModal(false)}>×</button>
            </div>
            <form onSubmit={handleBatchAction}>
              <div class="modal-body">
                <div class="alert alert-info">
                  已选择 {selectedIds.length} 条单据进行
                  {batchAction === "dispatch" && " 派发至知识库反馈"}
                  {batchAction === "dispatch_revision" && " 派发至内容修订"}
                  {batchAction === "dispatch_confirm" && " 提交发布确认"}
                  ，操作将逐条执行，可能部分成功。
                </div>
                {batchAction === "dispatch" && (
                  <div class="form-item">
                    <label class="form-label">处理人</label>
                    <input
                      type="text"
                      class="form-input"
                      value={batchHandler}
                      onInput={(e) => setBatchHandler((e.target as HTMLInputElement).value)}
                      placeholder="请输入客服坐席用户名，如 cs001"
                    />
                  </div>
                )}
                <div class="form-item">
                  <label class="form-label">处理意见</label>
                  <textarea
                    class="form-textarea"
                    value={batchOpinion}
                    onInput={(e) => setBatchOpinion((e.target as HTMLTextAreaElement).value)}
                    placeholder="请输入处理意见（可选）"
                  />
                </div>
              </div>
              <div class="modal-footer">
                <button type="button" class="btn btn-default" onClick={() => setShowBatchModal(false)}>
                  取消
                </button>
                <button type="submit" class="btn btn-primary">
                  确认批量操作
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
