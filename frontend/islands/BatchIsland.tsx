import { useState, useEffect } from "preact/hooks";
import {
  getBatchList,
  batchImport,
  statusNames,
  type BatchImport,
  type BatchOperation,
} from "../utils/api.ts";

export default function BatchIsland() {
  const [activeTab, setActiveTab] = useState("imports");
  const [imports, setImports] = useState<BatchImport[]>([]);
  const [operations, setOperations] = useState<BatchOperation[]>([]);
  const [loading, setLoading] = useState(true);
  const [showImportModal, setShowImportModal] = useState(false);
  const [message, setMessage] = useState<{ type: string; text: string } | null>(null);

  const [source, setSource] = useState("offline");
  const [remark, setRemark] = useState("");
  const [items, setItems] = useState<{ title: string; category: string; description: string }[]>([
    { title: "", category: "", description: "" },
  ]);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      const result = await getBatchList();
      if (result.code === 0 && result.data) {
        setImports(result.data.imports || []);
        setOperations(result.data.operations || []);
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

  const addItem = () => {
    setItems([...items, { title: "", category: "", description: "" }]);
  };

  const removeItem = (idx: number) => {
    const newItems = items.filter((_, i) => i !== idx);
    setItems(newItems.length > 0 ? newItems : [{ title: "", category: "", description: "" }]);
  };

  const updateItem = (idx: number, field: string, value: string) => {
    const newItems = [...items];
    (newItems[idx] as any)[field] = value;
    setItems(newItems);
  };

  const handleImport = async () => {
    const validItems = items.filter((i) => i.title.trim() !== "");
    if (validItems.length === 0) {
      showMessage("error", "请至少填写一条有效数据（标题必填）");
      return;
    }
    setLoading(true);
    try {
      const result = await batchImport({
        source,
        items: validItems,
        remark,
      });
      if (result.code === 0) {
        showMessage(
          "success",
          `导入完成：批次 ${result.data.batch_no}，成功 ${result.data.success_count} 条，失败 ${result.data.fail_count} 条`
        );
        setShowImportModal(false);
        setSource("offline");
        setRemark("");
        setItems([{ title: "", category: "", description: "" }]);
        fetchData();
      } else {
        showMessage("error", result.message);
      }
    } catch (err) {
      showMessage("error", "导入失败");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      {message && (
        <div class={`alert alert-${message.type}`} style="margin-bottom:16px;">
          {message.text}
        </div>
      )}

      <div class="card">
        <div class="card-header">
          <span class="card-title">批量管理</span>
          <button class="btn btn-sm btn-primary" onClick={() => setShowImportModal(true)}>
            + 批量导入
          </button>
        </div>

        <div class="tab-bar">
          <div class={`tab-item ${activeTab === "imports" ? "active" : ""}`} onClick={() => setActiveTab("imports")}>
            导入批次
          </div>
          <div class={`tab-item ${activeTab === "operations" ? "active" : ""}`} onClick={() => setActiveTab("operations")}>
            批量操作记录
          </div>
        </div>

        {activeTab === "imports" && (
          <div>
            {loading ? (
              <p>加载中...</p>
            ) : imports.length === 0 ? (
              <p class="text-gray">暂无导入批次</p>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>批次号</th>
                    <th>来源</th>
                    <th>文件名/备注</th>
                    <th>总数</th>
                    <th>成功</th>
                    <th>失败</th>
                    <th>差异说明</th>
                    <th>导入人</th>
                    <th>导入时间</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {imports.map((b) => (
                    <tr key={b.id}>
                      <td>{b.batch_no}</td>
                      <td>{b.source}</td>
                      <td>{b.file_name || b.remark || "-"}</td>
                      <td>{b.total_count}</td>
                      <td style="color:#52c41a;">{b.success_count}</td>
                      <td style="color:#f5222d;">{b.fail_count}</td>
                      <td class="text-sm" style="max-width:200px;">{b.diff_summary || "-"}</td>
                      <td>{b.imported_by}</td>
                      <td>{b.created_at?.slice(0, 16)}</td>
                      <td><a href={`/batch/${b.batch_no}`} class="link">查看</a></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {activeTab === "operations" && (
          <div>
            {loading ? (
              <p>加载中...</p>
            ) : operations.length === 0 ? (
              <p class="text-gray">暂无批量操作记录</p>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>批次号</th>
                    <th>操作类型</th>
                    <th>总数</th>
                    <th>成功</th>
                    <th>失败</th>
                    <th>备注</th>
                    <th>操作人</th>
                    <th>时间</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {operations.map((o) => (
                    <tr key={o.id}>
                      <td>{o.batch_no}</td>
                      <td>{o.operation_type}</td>
                      <td>{o.total_count}</td>
                      <td style="color:#52c41a;">{o.success_count}</td>
                      <td style="color:#f5222d;">{o.fail_count}</td>
                      <td class="text-sm">{o.remark || "-"}</td>
                      <td>{o.operator_name || o.operator}</td>
                      <td>{o.created_at?.slice(0, 16)}</td>
                      <td><a href={`/batch/${o.batch_no}`} class="link">查看</a></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>

      {showImportModal && (
        <div class="modal-overlay" onClick={() => setShowImportModal(false)}>
          <div class="modal" style="width:700px;" onClick={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <span class="modal-title">批量导入知识修订单</span>
              <button class="close-btn" onClick={() => setShowImportModal(false)}>×</button>
            </div>
            <div class="modal-body">
              <div class="form-item">
                <label class="form-label">数据来源</label>
                <select class="form-select" value={source} onChange={(e) => setSource((e.target as HTMLSelectElement).value)}>
                  <option value="offline">离线台账</option>
                  <option value="excel">Excel 导入</option>
                  <option value="api">外部系统同步</option>
                </select>
              </div>
              <div class="form-item">
                <label class="form-label">批次备注</label>
                <input type="text" class="form-input" value={remark}
                  onInput={(e) => setRemark((e.target as HTMLInputElement).value)} placeholder="可选" />
              </div>
              <div class="form-item">
                <label class="form-label">
                  导入数据（支持批量填写，重复回填、线上线下冲突、覆盖请求会自动拦截）
                  <button class="btn btn-link" style="margin-left:8px;" onClick={addItem}>+ 添加一行</button>
                </label>
                <table>
                  <thead>
                    <tr>
                      <th style="width:40px;">#</th>
                      <th>标题 *</th>
                      <th>分类</th>
                      <th>描述</th>
                      <th style="width:50px;"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item, idx) => (
                      <tr key={idx}>
                        <td>{idx + 1}</td>
                        <td>
                          <input type="text" class="form-input" placeholder="标题" value={item.title}
                            onInput={(e) => updateItem(idx, "title", (e.target as HTMLInputElement).value)} />
                        </td>
                        <td>
                          <select class="form-select" value={item.category}
                            onChange={(e) => updateItem(idx, "category", (e.target as HTMLSelectElement).value)}>
                            <option value="">请选择</option>
                            <option value="faq">常见问答</option>
                            <option value="process">流程规范</option>
                            <option value="product">产品知识</option>
                            <option value="complaint">投诉处理</option>
                          </select>
                        </td>
                        <td>
                          <input type="text" class="form-input" placeholder="描述（可选）" value={item.description}
                            onInput={(e) => updateItem(idx, "description", (e.target as HTMLInputElement).value)} />
                        </td>
                        <td>
                          <button class="btn btn-link" onClick={() => removeItem(idx)}>删除</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div class="alert alert-info">
                系统会自动检测：重复回填、线上线下冲突、覆盖请求，这些都会被拦截并记录。
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn btn-default" onClick={() => setShowImportModal(false)}>取消</button>
              <button class="btn btn-primary" disabled={loading} onClick={handleImport}>
                {loading ? "导入中..." : "确认导入"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
