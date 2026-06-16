import { useState, useEffect } from "preact/hooks";
import { apiCall, getUser, clearUser, ROLE_MAP } from "../utils/api.ts";

interface Textbook {
  id: number;
  name: string;
  isbn: string;
  subject: string;
  grade: string;
  stock: number;
}

interface Headteacher {
  id: number;
  name: string;
  campus: string;
}

interface FormItem {
  textbook_id: number;
  textbook_name: string;
  isbn: string;
  subject: string;
  quantity: number;
  stock: number;
}

interface AttachmentItem {
  id: string;
  type: "evidence" | "import";
  filename: string;
  original_name: string;
  remark?: string;
}

export default function RequisitionForm() {
  const [user, setUser] = useState<any>(null);
  const [textbooks, setTextbooks] = useState<Textbook[]>([]);
  const [headteachers, setHeadteachers] = useState<Headteacher[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [title, setTitle] = useState("");
  const [campus, setCampus] = useState("");
  const [grade, setGrade] = useState("");
  const [className, setClassName] = useState("");
  const [studentCount, setStudentCount] = useState(0);
  const [handlerId, setHandlerId] = useState<number | null>(null);
  const [dueDate, setDueDate] = useState("");
  const [remark, setRemark] = useState("");
  const [evidence, setEvidence] = useState("");
  const [items, setItems] = useState<FormItem[]>([]);
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [newAttachmentName, setNewAttachmentName] = useState("");
  const [newAttachmentType, setNewAttachmentType] = useState<"evidence" | "import">("evidence");

  const [showTextbookPicker, setShowTextbookPicker] = useState(false);
  const [pickerSearch, setPickerSearch] = useState("");

  useEffect(() => {
    const u = getUser();
    setUser(u);
    if (!u) {
      window.location.href = "/";
    } else if (u.role !== "teacher") {
      window.location.href = "/requisitions";
    } else {
      setCampus(u.campus || "");
      fetchTextbooks();
      fetchHeadteachers();
    }
  }, []);

  const fetchTextbooks = async () => {
    setLoading(true);
    try {
      const result = await apiCall("/textbooks?pageSize=200");
      if (result.success) {
        setTextbooks(result.data.list || result.data || []);
      }
    } finally {
      setLoading(false);
    }
  };

  const fetchHeadteachers = async () => {
    try {
      const result = await apiCall("/users/by-role/headteacher");
      if (result.success) {
        setHeadteachers(result.data);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const addTextbook = (tb: Textbook) => {
    const existing = items.find((i) => i.textbook_id === tb.id);
    if (existing) {
      setItems((prev) =>
        prev.map((i) =>
          i.textbook_id === tb.id ? { ...i, quantity: i.quantity + 1 } : i
        )
      );
    } else {
      setItems((prev) => [
        ...prev,
        {
          textbook_id: tb.id,
          textbook_name: tb.name,
          isbn: tb.isbn || "",
          subject: tb.subject || "",
          quantity: studentCount || 1,
          stock: tb.stock,
        },
      ]);
    }
    setShowTextbookPicker(false);
    setPickerSearch("");
  };

  const removeItem = (index: number) => {
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const updateItemQuantity = (index: number, qty: number) => {
    setItems((prev) =>
      prev.map((i, idx) => (idx === index ? { ...i, quantity: qty } : i))
    );
  };

  const addAttachment = () => {
    if (!newAttachmentName.trim()) return;
    const att: AttachmentItem = {
      id: Date.now().toString() + Math.random(),
      type: newAttachmentType,
      filename: newAttachmentName.trim(),
      original_name: newAttachmentName.trim(),
    };
    setAttachments((prev) => [...prev, att]);
    setNewAttachmentName("");
  };

  const removeAttachment = (id: string) => {
    setAttachments((prev) => prev.filter((a) => a.id !== id));
  };

  const handleSubmit = async () => {
    if (!title.trim()) {
      setError("请填写领用单标题");
      return;
    }
    if (!campus) {
      setError("请选择校区");
      return;
    }
    if (!grade) {
      setError("请选择年级");
      return;
    }
    if (!className.trim()) {
      setError("请填写班级");
      return;
    }
    if (!dueDate) {
      setError("请选择到期日期");
      return;
    }
    if (items.length === 0) {
      setError("请添加教材明细");
      return;
    }

    setSubmitting(true);
    setError("");

    try {
      const body = {
        title,
        campus,
        grade,
        class_name: className,
        student_count: studentCount,
        handler_id: handlerId,
        due_date: new Date(dueDate).toISOString(),
        remark,
        evidence,
        items: items.map((i) => ({
          textbook_id: i.textbook_id,
          textbook_name: i.textbook_name,
          isbn: i.isbn,
          subject: i.subject,
          grade,
          quantity: i.quantity,
        })),
        attachments: attachments.map((a) => ({
          type: a.type,
          filename: a.filename,
          original_name: a.original_name,
        })),
      };

      const result = await apiCall("/requisitions", {
        method: "POST",
        body: JSON.stringify(body),
      });

      if (result.success) {
        setSuccess("领用单创建成功！即将跳转到列表页...");
        setTimeout(() => {
          window.location.href = "/requisitions";
        }, 1500);
      } else {
        setError(result.message || "创建失败");
      }
    } catch (err) {
      setError("网络错误，请稍后重试");
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = () => {
    clearUser();
    window.location.href = "/";
  };

  if (!user) return null;

  const filteredTextbooks = textbooks.filter(
    (tb) =>
      !pickerSearch ||
      tb.name.includes(pickerSearch) ||
      (tb.isbn && tb.isbn.includes(pickerSearch)) ||
      (tb.subject && tb.subject.includes(pickerSearch))
  );

  const totalQuantity = items.reduce((s, i) => s + i.quantity, 0);

  return (
    <div>
      <header className="header">
        <div className="header-content">
          <h1>📚 K12教材领用单系统</h1>
          <nav>
            <a href="/requisitions">领用单管理</a>
            <a href="/import">批量导入</a>
            <a href="/textbooks">教材库存</a>
            <div className="user-info">
              <span className="role-badge">{ROLE_MAP[user.role]}</span>
              <span>{user.name}</span>
              <button
                onClick={handleLogout}
                className="btn btn-sm btn-outline"
                style={{ color: "white", borderColor: "rgba(255,255,255,0.5)" }}
              >
                退出
              </button>
            </div>
          </nav>
        </div>
      </header>

      <div className="container">
        <div className="card">
          <div className="flex-between mb-4">
            <h2 className="card-title" style={{ marginBottom: 0 }}>
              新建教材领用单
            </h2>
            <button
              className="btn btn-secondary"
              onClick={() => (window.location.href = "/requisitions")}
            >
              返回列表
            </button>
          </div>

          {error && (
            <div className="alert alert-error" style={{ marginBottom: "16px" }}>
              {error}
            </div>
          )}
          {success && (
            <div
              className="alert alert-success"
              style={{ marginBottom: "16px" }}
            >
              {success}
            </div>
          )}

          <h3 style={{ marginBottom: "12px", color: "#4a5568" }}>
            基本信息
          </h3>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">
                领用单标题 <span className="text-danger">*</span>
              </label>
              <input
                type="text"
                className="form-input"
                value={title}
                onInput={(e) =>
                  setTitle((e.target as HTMLInputElement).value)
                }
                placeholder="如：一年级1班秋季教材领用"
              />
            </div>
            <div className="form-group">
              <label className="form-label">
                校区 <span className="text-danger">*</span>
              </label>
              <select
                className="form-select"
                value={campus}
                onChange={(e) =>
                  setCampus((e.target as HTMLSelectElement).value)
                }
              >
                <option value="">请选择校区</option>
                <option value="朝阳校区">朝阳校区</option>
                <option value="海淀校区">海淀校区</option>
              </select>
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label">
                年级 <span className="text-danger">*</span>
              </label>
              <select
                className="form-select"
                value={grade}
                onChange={(e) =>
                  setGrade((e.target as HTMLSelectElement).value)
                }
              >
                <option value="">请选择年级</option>
                <option value="一年级">一年级</option>
                <option value="二年级">二年级</option>
                <option value="三年级">三年级</option>
                <option value="四年级">四年级</option>
                <option value="五年级">五年级</option>
                <option value="六年级">六年级</option>
                <option value="七年级">七年级</option>
                <option value="八年级">八年级</option>
                <option value="九年级">九年级</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">
                班级 <span className="text-danger">*</span>
              </label>
              <input
                type="text"
                className="form-input"
                value={className}
                onInput={(e) =>
                  setClassName((e.target as HTMLInputElement).value)
                }
                placeholder="如：1班"
              />
            </div>
            <div className="form-group">
              <label className="form-label">学生人数</label>
              <input
                type="number"
                className="form-input"
                value={studentCount}
                onInput={(e) =>
                  setStudentCount(parseInt((e.target as HTMLInputElement).value) || 0)
                }
                min={0}
              />
            </div>
            <div className="form-group">
              <label className="form-label">
                到期日期 <span className="text-danger">*</span>
              </label>
              <input
                type="date"
                className="form-input"
                value={dueDate}
                onInput={(e) =>
                  setDueDate((e.target as HTMLInputElement).value)
                }
              />
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label">指派班主任</label>
              <select
                className="form-select"
                value={handlerId || ""}
                onChange={(e) =>
                  setHandlerId(
                    (e.target as HTMLSelectElement).value
                      ? parseInt((e.target as HTMLSelectElement).value)
                      : null
                  )
                }
              >
                <option value="">请选择班主任</option>
                {headteachers.map((ht) => (
                  <option key={ht.id} value={ht.id}>
                    {ht.name} ({ht.campus})
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">证据材料</label>
              <input
                type="text"
                className="form-input"
                value={evidence}
                onInput={(e) =>
                  setEvidence((e.target as HTMLInputElement).value)
                }
                placeholder="证据链接或描述（可选）"
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">备注</label>
            <textarea
              className="form-textarea"
              value={remark}
              onInput={(e) =>
                setRemark((e.target as HTMLTextAreaElement).value)
              }
              placeholder="备注信息（可选）"
              style={{ minHeight: "60px" }}
            />
          </div>
        </div>

        <div className="card">
          <div className="flex-between mb-4">
            <h3 className="card-title" style={{ marginBottom: 0 }}>
              附件/证据明细 ({attachments.length} 项)
            </h3>
          </div>

          <div className="form-row" style={{ marginBottom: "16px" }}>
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">附件类型</label>
              <select
                className="form-select"
                value={newAttachmentType}
                onChange={(e) =>
                  setNewAttachmentType(
                    (e.target as HTMLSelectElement).value as "evidence" | "import"
                  )
                }
              >
                <option value="evidence">证据材料</option>
                <option value="import">导入文件</option>
              </select>
            </div>
            <div className="form-group" style={{ flex: 2 }}>
              <label className="form-label">文件名称</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  className="form-input"
                  value={newAttachmentName}
                  onInput={(e) =>
                    setNewAttachmentName((e.target as HTMLInputElement).value)
                  }
                  placeholder="如：领用申请表.pdf"
                  style={{ flex: 1 }}
                  onKeyDown={(e) => {
                    if ((e as KeyboardEvent).key === "Enter") {
                      (e as KeyboardEvent).preventDefault();
                      addAttachment();
                    }
                  }}
                />
                <button
                  className="btn btn-primary"
                  onClick={addAttachment}
                  disabled={!newAttachmentName.trim()}
                >
                  + 添加
                </button>
              </div>
            </div>
          </div>

          {attachments.length === 0 ? (
            <div
              style={{
                textAlign: "center",
                padding: "30px",
                color: "#a0aec0",
                border: "2px dashed #e2e8f0",
                borderRadius: "8px",
              }}
            >
              暂无附件，请添加相关证据或文件
            </div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th style={{ width: "120px" }}>类型</th>
                  <th>文件名称</th>
                  <th style={{ width: "100px" }}>操作</th>
                </tr>
              </thead>
              <tbody>
                {attachments.map((att) => (
                  <tr key={att.id}>
                    <td>
                      <span
                        className={`badge ${
                          att.type === "evidence"
                            ? "badge-success"
                            : "badge-info"
                        }`}
                      >
                        {att.type === "evidence" ? "证据材料" : "导入文件"}
                      </span>
                    </td>
                    <td>📄 {att.filename}</td>
                    <td>
                      <button
                        className="btn btn-sm btn-danger"
                        onClick={() => removeAttachment(att.id)}
                      >
                        删除
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="card">
          <div className="flex-between mb-4">
            <h3 className="card-title" style={{ marginBottom: 0 }}>
              教材明细 ({items.length} 项，共 {totalQuantity} 本)
            </h3>
            <button
              className="btn btn-primary"
              onClick={() => setShowTextbookPicker(true)}
            >
              + 选择教材
            </button>
          </div>

          {items.length === 0 ? (
            <div
              style={{
                textAlign: "center",
                padding: "40px",
                color: "#a0aec0",
              }}
            >
              请点击「选择教材」添加教材明细
            </div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>教材名称</th>
                  <th>ISBN</th>
                  <th>科目</th>
                  <th>当前库存</th>
                  <th>申请数量</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item, idx) => (
                  <tr key={idx}>
                    <td style={{ fontWeight: "500" }}>
                      {item.textbook_name}
                      {item.stock < item.quantity && (
                        <span
                          className="text-danger text-sm"
                          style={{ marginLeft: "8px" }}
                        >
                          (库存不足)
                        </span>
                      )}
                    </td>
                    <td>{item.isbn || "-"}</td>
                    <td>{item.subject || "-"}</td>
                    <td>
                      <span
                        className={
                          item.stock < item.quantity
                            ? "text-danger"
                            : "text-success"
                        }
                      >
                        {item.stock}
                      </span>
                    </td>
                    <td>
                      <input
                        type="number"
                        className="form-input"
                        style={{ width: "80px" }}
                        value={item.quantity}
                        min={1}
                        onInput={(e) =>
                          updateItemQuantity(
                            idx,
                            parseInt((e.target as HTMLInputElement).value) || 1
                          )
                        }
                      />
                    </td>
                    <td>
                      <button
                        className="btn btn-sm btn-danger"
                        onClick={() => removeItem(idx)}
                      >
                        删除
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <div style={{ marginTop: "20px", textAlign: "center" }}>
            <button
              className="btn btn-primary btn-lg"
              onClick={handleSubmit}
              disabled={submitting || items.length === 0}
              style={{ minWidth: "200px" }}
            >
              {submitting ? "提交中..." : "提交领用单"}
            </button>
          </div>
        </div>
      </div>

      {showTextbookPicker && (
        <div className="modal-overlay">
          <div className="modal" style={{ maxWidth: "700px" }}>
            <div className="modal-header">
              <h3 className="modal-title">选择教材</h3>
              <button
                className="modal-close"
                onClick={() => {
                  setShowTextbookPicker(false);
                  setPickerSearch("");
                }}
              >
                ×
              </button>
            </div>

            <div className="form-group">
              <input
                type="text"
                className="form-input"
                value={pickerSearch}
                onInput={(e) =>
                  setPickerSearch((e.target as HTMLInputElement).value)
                }
                placeholder="搜索教材名称、ISBN或科目..."
              />
            </div>

            <div style={{ maxHeight: "400px", overflowY: "auto" }}>
              <table>
                <thead>
                  <tr>
                    <th>教材名称</th>
                    <th>ISBN</th>
                    <th>科目</th>
                    <th>年级</th>
                    <th>库存</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTextbooks.map((tb) => (
                    <tr key={tb.id}>
                      <td style={{ fontWeight: "500" }}>{tb.name}</td>
                      <td>{tb.isbn || "-"}</td>
                      <td>{tb.subject || "-"}</td>
                      <td>{tb.grade || "-"}</td>
                      <td>
                        <span
                          className={tb.stock > 0 ? "text-success" : "text-danger"}
                        >
                          {tb.stock}
                        </span>
                      </td>
                      <td>
                        <button
                          className="btn btn-sm btn-primary"
                          onClick={() => addTextbook(tb)}
                        >
                          {items.find((i) => i.textbook_id === tb.id)
                            ? "+1"
                            : "添加"}
                        </button>
                      </td>
                    </tr>
                  ))}
                  {filteredTextbooks.length === 0 && (
                    <tr>
                      <td
                        colSpan={6}
                        style={{ textAlign: "center", color: "#a0aec0" }}
                      >
                        无匹配教材
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
