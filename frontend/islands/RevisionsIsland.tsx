import { useState, useEffect } from "preact/hooks";
import {
  getRevisionList,
  createRevision,
  batchUpdate,
  statusNames,
  statusColors,
  groupNames,
  KnowledgeRevision,
} from "../utils/api.ts";

export default function RevisionsIsland() {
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
  const [batchAction, setBatchAction] = useState("dispatch");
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

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedIds(revisions.map((r) => r.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelectOne = (id: number, checked: boolean) => {
    if (checked) {
      setSelectedIds([...selectedIds, id]);
    } else {
      setSelectedIds(selectedIds.filter((x) => x !== id));
    }
  };

  const handleCreate = async () => {
    if (!createForm.title) {
      showMessage("error", "请填写标题");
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
    } catch (err: any) {
      showMessage("error", "创建失败");
    }
  };

  const handleBatchAction = async () => {
    if (selectedIds.length === 0) {
      showMessage("error", "请至少选择一条记录");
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
          `批量操作完成：成功 ${result.data.success_count} 条，失败 ${result.data.fail_count} 条`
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
      showMessage("error", "批量操作失败");
    }
  };

  const canCreate = user?.role === "quality_supervisor";
  const canBatchDispatch = user?.role === "quality_supervisor";

  return (
    <div>
      {message && (
        <div class={`alert alert-${message.type}`} style="margin-bottom:16px;">
          {message.text}
        </div>
      )}

      <div class="stats-row">
        <div class="stat-card" onClick={() => setGroup("")}>
          <div class="stat-value">{stats.total || 0}</div>
          <div class="stat-label">全部</div>
        </div>
        <div class="stat-card" onClick={() => setGroup("pending")}>
          <div class="stat-value" style="color:#1890ff;">{stats.pending || 0}</div>
          <div class="stat-label">待派发</div>
        </div>
        <div class="stat-card" onClick={() => setGroup("processing")}>
          <div class="stat-value" style="color:#fa8c16;">{stats.processing || 0}</div>
          <div class="stat-label">处理中</div>
        </div>
        <div class="stat-card" onClick={() => setGroup("closed")}>
          <div class="stat-value" style="color:#52c41a;">{stats.closed || 0}</div>
          <div class="stat-label">已关闭</div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <span class="card-title">知识修订单列表</span>
          <div class="flex gap-8">
            {canBatchDispatch && selectedIds.length > 0 && (
              <button class="btn btn-sm btn-primary" onClick={() => setShowBatchModal(true)}>
                批量操作（{selectedIds.length}）
              </button>
            )}
            {canCreate && (
              <button class="btn btn-sm btn-primary" onClick={() => setShowCreateModal(true)}>
                + 新建修订单
              </button>
            )}
          </div>
        </div>

        <div class="filter-row">
          <div class="filter-item">
            <span class="filter-label">分组：</span>
            <select
              class="form-select"
              style="width:140px;"
              value={group}
              onChange={(e) => {
                setGroup((e.target as HTMLSelectElement).value);
                setPage(1);
              }}
            >
              <option value="">全部</option>
              <option value="pending">待派发</option>
              <option value="processing">处理中</option>
              <option value="closed">已关闭</option>
            </select>
          </div>
          <div class="filter-item">
            <span class="filter-label">分类：</span>
            <select
              class="form-select"
              style="width:140px;"
              value={category}
              onChange={(e) => {
                setCategory((e.target as HTMLSelectElement).value);
                setPage(1);
              }}
            >
              <option value="">全部</option>
              <option value="faq">常见问答</option>
              <option value="process">流程规范</option>
              <option value="product">产品知识</option>
              <option value="complaint">投诉处理</option>
            </select>
          </div>
          <div class="filter-item">
            <span class="filter-label">关键词：</span>
            <input
              type="text"
              class="form-input"
              style="width:200px;"
              placeholder="输入单据号/标题搜索"
              value={keyword}
              onInput={(e) => setKeyword((e.target as HTMLInputElement).value)}
            />
          </div>
          <button class="btn btn-sm btn-default" onClick={() => {
            setGroup(""); setKeyword(""); setCategory(""); setPage(1);
          }}>
            重置
          </button>
        </div>

        <table>
          <thead>
            <tr>
              <th style="width:40px;">
                <input
                  type="checkbox"
                  checked={selectedIds.length === revisions.length && revisions.length > 0}
                  onChange={(e) => handleSelectAll((e.target as HTMLInputElement).checked)}
                />
              </th>
              <th>单据号</th>
              <th>标题</th>
              <th>分类</th>
              <th>状态</th>
              <th>当前处理人</th>
              <th>优先级</th>
              <th>版本</th>
              <th>创建时间</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={10} style="text-align:center;padding:40px;">加载中...</td></tr>
            ) : revisions.length === 0 ? (
              <tr><td colSpan={10} style="text-align:center;padding:40px;color:#999;">暂无数据</td></tr>
            ) : revisions.map((r) => (
              <tr key={r.id}>
                <td>
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(r.id)}
                    onChange={(e) => handleSelectOne(r.id, (e.target as HTMLInputElement).checked)}
                  />
                </td>
                <td>{r.revision_no}</td>
                <td>{r.title}</td>
                <td>{r.category}</td>
                <td>
                  <span class="status-tag" style="background:{statusColors[r.status] || '#999'};">
                    {statusNames[r.status] || r.status}
                    {r.is_overdue && " ⏰"}
                  </span>
                </td>
                <td>{r.current_handler || "-"}</td>
                <td>{r.priority === "high" ? "高" : r.priority === "low" ? "低" : "中"}</td>
                <td>v{r.version}</td>
                <td>{r.created_at?.slice(0, 16)}</td>
                <td>
                  <a href={`/revisions/${r.id}`} class="link">查看</a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div class="pagination">
          <span class="text-gray text-sm">共 {total} 条</span>
          <button
            class="btn btn-sm btn-default"
            disabled={page <= 1}
            onClick={() => setPage(Math.max(1, page - 1))}
          >
            上一页
          </button>
          <span class="text-sm">第 {page} 页</span>
          <button
            class="btn btn-sm btn-default"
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
              <span class="modal-title">新建知识修订单</span>
              <button class="close-btn" onClick={() => setShowCreateModal(false)}>×</button>
            </div>
            <div class="modal-body">
              <div class="form-item">
                <label class="form-label">标题 *</label>
                <input
                  type="text"
                  class="form-input"
                  value={createForm.title}
                  onInput={(e) => setCreateForm({ ...createForm, title: (e.target as HTMLInputElement).value })}
                  placeholder="请输入修订单标题"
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
                  <option value="faq">常见问答</option>
                  <option value="process">流程规范</option>
                  <option value="product">产品知识</option>
                  <option value="complaint">投诉处理</option>
                </select>
              </div>
              <div class="form-item">
                <label class="form-label">优先级</label>
                <select
                  class="form-select"
                  value={createForm.priority}
                  onChange={(e) => setCreateForm({ ...createForm, priority: (e.target as HTMLSelectElement).value })}
                >
                  <option value="low">低</option>
                  <option value="medium">中</option>
                  <option value="high">高</option>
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
              <button class="btn btn-default" onClick={() => setShowCreateModal(false)}>取消</button>
              <button class="btn btn-primary" onClick={handleCreate}>创建</button>
            </div>
          </div>
        </div>
      )}

      {showBatchModal && (
        <div class="modal-overlay" onClick={() => setShowBatchModal(false)}>
          <div class="modal" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <span class="modal-title">批量操作（已选 {selectedIds.length} 条）</span>
              <button class="close-btn" onClick={() => setShowBatchModal(false)}>×</button>
            </div>
            <div class="modal-body">
              <div class="form-item">
                <label class="form-label">操作类型</label>
                <select
                  class="form-select"
                  value={batchAction}
                  onChange={(e) => setBatchAction((e.target as HTMLSelectElement).value)}
                >
                  <option value="dispatch">批量派发</option>
                  <option value="close">批量关闭</option>
                </select>
              </div>
              {batchAction === "dispatch" && (
                <div class="form-item">
                  <label class="form-label">派发给</label>
                  <input
                    type="text"
                    class="form-input"
                    value={batchHandler}
                    onInput={(e) => setBatchHandler((e.target as HTMLInputElement).value)}
                    placeholder="处理人用户名（如 cs001）"
                  />
                </div>
              )}
              <div class="form-item">
                <label class="form-label">操作意见</label>
                <textarea
                  class="form-textarea"
                  value={batchOpinion}
                  onInput={(e) => setBatchOpinion((e.target as HTMLTextAreaElement).value)}
                  placeholder="请输入批量操作意见"
                />
              </div>
              <div class="alert alert-info">
                批量操作允许部分成功，系统会逐条执行并记录失败原因。
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn btn-default" onClick={() => setShowBatchModal(false)}>取消</button>
              <button class="btn btn-primary" onClick={handleBatchAction}>执行</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
