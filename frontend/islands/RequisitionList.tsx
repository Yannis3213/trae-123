import { useState, useEffect } from "preact/hooks";
import { apiCall, formatDate, getStatusClass, getStatusLabel, getUser, clearUser, ROLE_MAP } from "../utils/api.ts";

interface Requisition {
  id: number;
  requisition_no: string;
  title: string;
  campus: string;
  grade: string;
  class_name: string;
  status: string;
  status_label: string;
  submitter_name: string;
  handler_name: string;
  total_quantity: number;
  received_quantity: number;
  abnormal_quantity: number;
  backorder_quantity: number;
  submit_time: string;
  source: string;
  audit_remark: string;
}

interface Stats {
  pending: number;
  abnormal: number;
  completed: number;
  total: number;
}

export default function RequisitionList() {
  const [list, setList] = useState<Requisition[]>([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState<Stats>({ pending: 0, abnormal: 0, completed: 0, total: 0 });
  const [user, setUser] = useState<any>(null);

  const [filters, setFilters] = useState({
    status: "",
    keyword: "",
    campus: "",
    grade: "",
    source: "",
  });

  useEffect(() => {
    const u = getUser();
    setUser(u);
    if (!u) {
      window.location.href = "/";
    }
  }, []);

  useEffect(() => {
    if (user) {
      fetchList();
      fetchStats();
    }
  }, [page, filters, user]);

  const fetchList = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
        ...filters,
      });
      const result = await apiCall(`/requisitions?${params.toString()}`);
      if (result.success) {
        setList(result.data.list);
        setTotal(result.data.total);
      }
    } finally {
      setLoading(false);
    }
  };

  const fetchStats = async () => {
    try {
      const result = await apiCall("/stats/overview");
      if (result.success) {
        setStats({
          pending: result.data.requisition_count.pending || 0,
          abnormal: result.data.requisition_count.abnormal || 0,
          completed: result.data.requisition_count.completed || 0,
          total: result.data.requisition_count.total || 0,
        });
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleFilterChange = (key: string, value: string) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setPage(1);
  };

  const handleLogout = () => {
    clearUser();
    window.location.href = "/";
  };

  const totalPages = Math.ceil(total / pageSize);

  if (!user) return null;

  return (
    <div>
      <header className="header">
        <div className="header-content">
          <h1>📚 K12教材领用单系统</h1>
          <nav>
            <a href="/requisitions" className="active">领用单管理</a>
            {user.role === "teacher" && (
              <a href="/import">批量导入</a>
            )}
            <a href="/textbooks">教材库存</a>
            <div className="user-info">
              <span className="role-badge">{ROLE_MAP[user.role] || user.role}</span>
              <span>{user.name}</span>
              <button onClick={handleLogout} className="btn btn-sm btn-outline" style={{ color: "white", borderColor: "rgba(255,255,255,0.5)" }}>
                退出
              </button>
            </div>
          </nav>
        </div>
      </header>

      <div className="container">
        <div className="stat-cards">
          <div className="stat-card">
            <div className="stat-value">{stats.total}</div>
            <div className="stat-label">全部领用单</div>
          </div>
          <div className="stat-card warning">
            <div className="stat-value">{stats.pending}</div>
            <div className="stat-label">待签收</div>
          </div>
          <div className="stat-card danger">
            <div className="stat-value">{stats.abnormal}</div>
            <div className="stat-label">异常回传</div>
          </div>
          <div className="stat-card success">
            <div className="stat-value">{stats.completed}</div>
            <div className="stat-label">签收完成</div>
          </div>
        </div>

        <div className="card">
          <div className="flex-between mb-4">
            <h2 className="card-title" style={{ marginBottom: 0 }}>领用单列表</h2>
            {user.role === "teacher" && (
              <button
                className="btn btn-primary"
                onClick={() => window.location.href = "/requisitions/new"}
              >
                + 新建领用单
              </button>
            )}
          </div>

          <div className="filter-bar">
            <div className="form-group">
              <label className="form-label">状态筛选</label>
              <select
                className="form-select"
                value={filters.status}
                onChange={(e) => handleFilterChange("status", (e.target as HTMLSelectElement).value)}
              >
                <option value="">全部状态</option>
                <option value="pending">待签收</option>
                <option value="abnormal">异常回传</option>
                <option value="completed">签收完成</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">搜索</label>
              <input
                type="text"
                className="form-input"
                placeholder="单号/标题"
                value={filters.keyword}
                onInput={(e) => handleFilterChange("keyword", (e.target as HTMLInputElement).value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">年级</label>
              <select
                className="form-select"
                value={filters.grade}
                onChange={(e) => handleFilterChange("grade", (e.target as HTMLSelectElement).value)}
              >
                <option value="">全部年级</option>
                <option value="一年级">一年级</option>
                <option value="二年级">二年级</option>
                <option value="三年级">三年级</option>
                <option value="七年级">七年级</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">来源</label>
              <select
                className="form-select"
                value={filters.source}
                onChange={(e) => handleFilterChange("source", (e.target as HTMLSelectElement).value)}
              >
                <option value="">全部来源</option>
                <option value="manual">手动创建</option>
                <option value="import">批量导入</option>
              </select>
            </div>
            <div className="filter-actions">
              <button
                className="btn btn-secondary"
                onClick={() => {
                  setFilters({ status: "", keyword: "", campus: "", grade: "", source: "" });
                  setPage(1);
                }}
              >
                重置
              </button>
            </div>
          </div>

          {loading ? (
            <div style={{ textAlign: "center", padding: "40px" }}>加载中...</div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>领用单号</th>
                  <th>标题</th>
                  <th>校区/班级</th>
                  <th>数量</th>
                  <th>状态</th>
                  <th>提交人</th>
                  <th>处理人</th>
                  <th>提交时间</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {list.length === 0 ? (
                  <tr>
                    <td colSpan={9} style={{ textAlign: "center", padding: "40px", color: "#999" }}>
                      暂无数据
                    </td>
                  </tr>
                ) : (
                  list.map((item) => (
                    <tr key={item.id}>
                      <td style={{ fontWeight: "500" }}>{item.requisition_no}</td>
                      <td>{item.title}</td>
                      <td>
                        <div>{item.campus}</div>
                        <div className="text-sm text-muted">{item.grade} {item.class_name}</div>
                      </td>
                      <td>
                        <div>总数: {item.total_quantity}</div>
                        <div className="text-sm">
                          已收: <span className="text-success">{item.received_quantity}</span>
                          {item.abnormal_quantity > 0 && (
                            <span className="text-danger"> / 异 {item.abnormal_quantity}</span>
                          )}
                          {item.backorder_quantity > 0 && (
                            <span className="text-warning"> / 缺 {item.backorder_quantity}</span>
                          )}
                        </div>
                      </td>
                      <td>
                        <span className={`status-badge ${getStatusClass(item.status)}`}>
                          {getStatusLabel(item.status)}
                        </span>
                        {item.audit_remark && (
                          <div className="text-sm text-danger">⚠ 有审计备注</div>
                        )}
                      </td>
                      <td>{item.submitter_name}</td>
                      <td>{item.handler_name || "-"}</td>
                      <td className="text-sm">{formatDate(item.submit_time)}</td>
                      <td>
                        <button
                          className="btn btn-sm btn-primary"
                          onClick={() => window.location.href = `/requisitions/${item.id}`}
                        >
                          详情
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          <div className="pagination">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
            >
              上一页
            </button>
            {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => {
              let pageNum = i + 1;
              if (totalPages > 5 && page > 3) {
                pageNum = page - 2 + i;
              }
              if (pageNum > totalPages) return null;
              return (
                <button
                  key={pageNum}
                  className={page === pageNum ? "active" : ""}
                  onClick={() => setPage(pageNum)}
                >
                  {pageNum}
                </button>
              );
            })}
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
            >
              下一页
            </button>
            <span className="text-sm text-muted" style={{ marginLeft: "12px" }}>
              共 {total} 条
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
