import { useState, useEffect } from "preact/hooks";
import { apiCall, getUser, clearUser, ROLE_MAP } from "../utils/api.ts";

export default function ImportForm() {
  const [user, setUser] = useState<any>(null);
  const [file, setFile] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<any>(null);
  const [error, setError] = useState("");
  const [batches, setBatches] = useState<any[]>([]);

  useEffect(() => {
    const u = getUser();
    setUser(u);
    if (!u) {
      window.location.href = "/";
    } else if (u.role !== "teacher") {
      window.location.href = "/requisitions";
    }
  }, []);

  useEffect(() => {
    if (user) {
      fetchBatches();
    }
  }, [user]);

  const fetchBatches = async () => {
    try {
      const result = await apiCall("/import/batches?pageSize=5");
      if (result.success) {
        setBatches(result.data.list);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleDragOver = (e: DragEvent) => {
    e.preventDefault();
    setDragOver(true);
  };

  const handleDragLeave = () => {
    setDragOver(false);
  };

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const files = (e.dataTransfer as DataTransfer).files;
    if (files && files.length > 0) {
      setFile(files[0]);
      setImportResult(null);
      setError("");
    }
  };

  const handleFileChange = (e: Event) => {
    const input = e.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      setFile(input.files[0]);
      setImportResult(null);
      setError("");
    }
  };

  const handleImport = async () => {
    if (!file) {
      setError("请选择文件");
      return;
    }

    setImporting(true);
    setError("");

    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch(`${import.meta.env.VITE_API_BASE || "http://localhost:8009/api"}/import/requisitions`, {
        method: "POST",
        headers: {
          "x-user-id": String(user.id),
          "x-user-role": user.role,
        },
        body: formData,
      });

      const result = await response.json();

      if (result.success) {
        setImportResult(result.data);
        fetchBatches();
      } else {
        setError(result.message || "导入失败");
      }
    } catch (err) {
      setError("网络错误，请稍后重试");
    } finally {
      setImporting(false);
    }
  };

  const handleLogout = () => {
    clearUser();
    window.location.href = "/";
  };

  if (!user) return null;

  return (
    <div>
      <header className="header">
        <div className="header-content">
          <h1>📚 K12教材领用单系统</h1>
          <nav>
            <a href="/requisitions">领用单管理</a>
            <a href="/import" className="active">批量导入</a>
            <a href="/textbooks">教材库存</a>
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
          <h2 className="card-title">批量导入教材领用单</h2>

          <div className="alert alert-info">
            <strong>导入说明：</strong>
            <ul style={{ marginLeft: "20px", marginTop: "8px" }}>
              <li>支持 Excel (.xlsx) 格式文件</li>
              <li>系统会按班级自动分组生成领用单</li>
              <li>必填字段：班级、教材名称、数量</li>
              <li>可选字段：年级、学生人数、ISBN、科目</li>
            </ul>
          </div>

          <div
            className={`upload-area ${dragOver ? "dragover" : ""}`}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => (document.getElementById("fileInput") as HTMLInputElement)?.click()}
          >
            <div className="upload-icon">📁</div>
            <p style={{ marginBottom: "8px", fontWeight: "500" }}>
              点击选择文件或拖拽文件到此处
            </p>
            <p className="text-sm text-muted">支持 .xlsx 格式</p>
            <input
              id="fileInput"
              type="file"
              accept=".xlsx,.xls"
              style={{ display: "none" }}
              onChange={handleFileChange}
            />
          </div>

          {file && (
            <div style={{ marginTop: "16px", padding: "12px", background: "#f7fafc", borderRadius: "6px" }}>
              <div className="flex-between">
                <span>📄 {file.name}</span>
                <span className="text-sm text-muted">
                  {(file.size / 1024).toFixed(2)} KB
                </span>
              </div>
            </div>
          )}

          {error && <div className="alert alert-error" style={{ marginTop: "16px" }}>{error}</div>}

          {importResult && (
            <div className="alert alert-success" style={{ marginTop: "16px" }}>
              <strong>导入完成！</strong>
              <div style={{ marginTop: "8px" }}>
                <p>批次号: {importResult.batch_no}</p>
                <p>总计: {importResult.total} 条</p>
                <p className="text-success">成功: {importResult.success} 条</p>
                <p className="text-danger">失败: {importResult.fail} 条</p>
              </div>
              {importResult.results && importResult.results.length > 0 && (
                <div style={{ marginTop: "12px" }}>
                  <p style={{ fontWeight: "500", marginBottom: "8px" }}>详细结果：</p>
                  <div style={{ maxHeight: "200px", overflowY: "auto" }}>
                    {importResult.results.map((r: any, idx: number) => (
                      <div
                        key={idx}
                        style={{
                          padding: "8px",
                          borderBottom: "1px solid #e2e8f0",
                          fontSize: "13px",
                        }}
                      >
                        <span className={r.success ? "text-success" : "text-danger"}>
                          {r.success ? "✓" : "✗"}
                        </span>
                        <span style={{ marginLeft: "8px" }}>{r.row}</span>
                        {r.requisition_no && (
                          <span className="text-muted" style={{ marginLeft: "8px" }}>
                            ({r.requisition_no})
                          </span>
                        )}
                        {!r.success && r.message && (
                          <div className="text-danger text-sm" style={{ marginTop: "4px" }}>
                            原因: {r.message}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <div style={{ marginTop: "20px", textAlign: "center" }}>
            <button
              className="btn btn-primary btn-lg"
              onClick={handleImport}
              disabled={!file || importing}
              style={{ minWidth: "200px" }}
            >
              {importing ? "导入中..." : "开始导入"}
            </button>
          </div>
        </div>

        <div className="card">
          <h3 className="card-title">最近导入记录</h3>
          {batches.length === 0 ? (
            <div className="text-muted" style={{ padding: "20px", textAlign: "center" }}>
              暂无导入记录
            </div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>批次号</th>
                  <th>文件名</th>
                  <th>总数</th>
                  <th>成功</th>
                  <th>失败</th>
                  <th>导入时间</th>
                </tr>
              </thead>
              <tbody>
                {batches.map((batch) => (
                  <tr key={batch.id}>
                    <td style={{ fontWeight: "500" }}>{batch.batch_no}</td>
                    <td>{batch.filename}</td>
                    <td>{batch.total_count}</td>
                    <td className="text-success">{batch.success_count}</td>
                    <td className="text-danger">{batch.fail_count}</td>
                    <td className="text-sm text-muted">{batch.imported_at}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="card">
          <h3 className="card-title">示例模板</h3>
          <p className="text-muted" style={{ marginBottom: "12px" }}>
            请按照以下格式准备 Excel 文件：
          </p>
          <table>
            <thead>
              <tr>
                <th>年级</th>
                <th>班级</th>
                <th>学生人数</th>
                <th>教材名称</th>
                <th>ISBN</th>
                <th>科目</th>
                <th>数量</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>一年级</td>
                <td>1班</td>
                <td>45</td>
                <td>小学语文一年级上册</td>
                <td>9787107123456</td>
                <td>语文</td>
                <td>45</td>
              </tr>
              <tr>
                <td>一年级</td>
                <td>1班</td>
                <td>45</td>
                <td>小学数学一年级上册</td>
                <td>9787107123457</td>
                <td>数学</td>
                <td>45</td>
              </tr>
              <tr>
                <td>一年级</td>
                <td>2班</td>
                <td>42</td>
                <td>小学语文一年级上册</td>
                <td>9787107123456</td>
                <td>语文</td>
                <td>42</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
