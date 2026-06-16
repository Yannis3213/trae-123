import { useState, useEffect } from "preact/hooks";
import { apiCall, getUser, clearUser, ROLE_MAP } from "../utils/api.ts";

interface Textbook {
  id: number;
  isbn: string;
  name: string;
  subject: string;
  grade: string;
  publisher: string;
  price: number;
  stock: number;
  created_at: string;
}

export default function TextbookList() {
  const [list, setList] = useState<Textbook[]>([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [total, setTotal] = useState(0);
  const [user, setUser] = useState<any>(null);
  const [keyword, setKeyword] = useState("");
  const [subject, setSubject] = useState("");
  const [grade, setGrade] = useState("");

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
    }
  }, [page, keyword, subject, grade, user]);

  const fetchList = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
        keyword,
        subject,
        grade,
      });
      const result = await apiCall(`/textbooks?${params.toString()}`);
      if (result.success) {
        setList(result.data.list);
        setTotal(result.data.total);
      }
    } finally {
      setLoading(false);
    }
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
            <a href="/requisitions">领用单管理</a>
            {user.role === "teacher" && <a href="/import">批量导入</a>}
            <a href="/textbooks" className="active">教材库存</a>
            <div className="user-info">
              <span className="role-badge">{ROLE_MAP[user.role]}</span>
              <span>{user.name}</span>
              <button onClick={handleLogout} className="btn btn-sm btn-outline" style={{ color: "white", borderColor: "rgba(255,255,255,0.5)" }}>
                退出
              </button>
            </div>
          </nav>
        </div>
      </header>

      <div className="container">
        <div className="card">
          <div className="flex-between mb-4">
            <h2 className="card-title" style={{ marginBottom: 0 }}>教材库存</h2>
          </div>

          <div className="filter-bar">
            <div className="form-group">
              <label className="form-label">搜索</label>
              <input
                type="text"
                className="form-input"
                placeholder="教材名称/ISBN"
                value={keyword}
                onInput={(e) => {
                  setKeyword((e.target as HTMLInputElement).value);
                  setPage(1);
                }}
              />
            </div>
            <div className="form-group">
              <label className="form-label">科目</label>
              <select
                className="form-select"
                value={subject}
                onChange={(e) => {
                  setSubject((e.target as HTMLSelectElement).value);
                  setPage(1);
                }}
              >
                <option value="">全部科目</option>
                <option value="语文">语文</option>
                <option value="数学">数学</option>
                <option value="英语">英语</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">年级</label>
              <select
                className="form-select"
                value={grade}
                onChange={(e) => {
                  setGrade((e.target as HTMLSelectElement).value);
                  setPage(1);
                }}
              >
                <option value="">全部年级</option>
                <option value="一年级">一年级</option>
                <option value="二年级">二年级</option>
                <option value="三年级">三年级</option>
                <option value="七年级">七年级</option>
              </select>
            </div>
            <div className="filter-actions">
              <button
                className="btn btn-secondary"
                onClick={() => {
                  setKeyword("");
                  setSubject("");
                  setGrade("");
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
                  <th>教材名称</th>
                  <th>ISBN</th>
                  <th>科目</th>
                  <th>年级</th>
                  <th>出版社</th>
                  <th>价格</th>
                  <th>库存</th>
                </tr>
              </thead>
              <tbody>
                {list.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ textAlign: "center", padding: "40px", color: "#999" }}>
                      暂无数据
                    </td>
                  </tr>
                ) : (
                  list.map((item) => (
                    <tr key={item.id}>
                      <td style={{ fontWeight: "500" }}>{item.name}</td>
                      <td>{item.isbn || "-"}</td>
                      <td>{item.subject || "-"}</td>
                      <td>{item.grade || "-"}</td>
                      <td>{item.publisher || "-"}</td>
                      <td>¥{item.price?.toFixed(2) || "0.00"}</td>
                      <td>
                        <span className={item.stock < 50 ? "text-danger" : "text-success"} style={{ fontWeight: "500" }}>
                          {item.stock} 本
                        </span>
                        {item.stock < 50 && <span className="text-sm" style={{ marginLeft: "4px" }}>⚠库存低</span>}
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
