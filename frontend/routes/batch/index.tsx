import { useState, useEffect } from "preact/hooks";
import AppLayout from "../components/AppLayout.tsx";
import {
  getBatchList,
  batchImport,
  BatchImport,
  BatchOperation,
} from "../utils/api.ts";

export default function BatchPage() {
  const [imports, setImports] = useState<BatchImport[]>([]);
  const [operations, setOperations] = useState<BatchOperation[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState("imports");
  const [showImportModal, setShowImportModal] = useState(false);
  const [message, setMessage] = useState<{ type: string; text: string } | null>(null);

  const [importForm, setImportForm] = useState({
    source: "线下台账导入",
    remark: "",
    items: [
      { revision_no: "", title: "", category: "", description: "", status: "" },
      { revision_no: "", title: "", category: "", description: "", status: "" },
      { revision_no: "", title: "", category: "", description: "", status: "" },
    ],
  });

  const [user, setUser] = useState<any>(null);

  useEffect(() => {
    const userStr = localStorage.getItem("user");
    if (userStr) {
      setUser(JSON.parse(userStr));
    }
    fetchBatchData();
  }, []);

  const fetchBatchData = async () => {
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

  const handleBatchImport = async (e: Event) => {
    e.preventDefault();

    const validItems = importForm.items.filter((item) => item.title.trim() !== "");
    if (validItems.length === 0) {
      showMessage("error", "请至少填写一条有效数据");
      return;
    }

    try {
      const result = await batchImport({
        source: importForm.source,
        items: validItems,
        remark: importForm.remark,
      });
      if (result.code === 0) {
        showMessage(
          "success",
          `导入完成：成功 ${result.data?.success_count || 0} 条，失败 ${result.data?.fail_count || 0} 条`
        );
        setShowImportModal(false);
        fetchBatchData();
      } else {
        showMessage("error", result.message);
      }
    } catch (err) {
      showMessage("error", "导入失败");
    }
  };

  const addImportItem = () => {
    setImportForm({
      ...importForm,
      items: [
        ...importForm.items,
        { revision_no: "", title: "", category: "", description: "", status: "" },
      ],
    });
  };

  const removeImportItem = (index: number) => {
    if (importForm.items.length <= 1) return;
    const newItems = [...importForm.items];
    newItems.splice(index, 1);
    setImportForm({ ...importForm, items: newItems });
  };

  const updateImportItem = (index: number, field: string, value: string) => {
    const newItems = [...importForm.items];
    (newItems[index] as any)[field] = value;
    setImportForm({ ...importForm, items: newItems });
  };

  const getStatusBadge = (status: string) => {
    const colors: Record<string, string> = {
      pending: "#faad14",
      processing: "#1890ff",
      completed: "#52c41a",
      partial_success: "#fa8c16",
      failed: "#f5222d",
    };
    const names: Record<string, string> = {
      pending: "待处理",
      processing: "处理中",
      completed: "全部成功",
      partial_success: "部分成功",
      failed: "全部失败",
    };
    return (
      <span
        class="status-tag"
        style={`background: ${colors[status] || "#999"}`}
      >
        {names[status] || status}
      </span>
    );
  };

  const categories = ["售后服务", "会员服务", "物流配送", "财务管理", "产品信息", "服务规范"];

  return (
    <AppLayout activeMenu="batch">
      {message && (
        <div class={`alert alert-${message.type}`} style="margin-bottom: 16px;">
          {message.text}
        </div>
      )}

      <div class="card">
        <div class="card-header">
          <div class="card-title">批量管理</div>
          <div>
            {(user?.role === "quality_supervisor" || user?.role === "service_manager") && (
              <button
                class="btn btn-primary btn-sm"
                onClick={() => setShowImportModal(true)}
              >
                + 批量导入
              </button>
            )}
          </div>
        </div>

        <div class="tab-bar">
          <div
            class={`tab-item ${activeTab === "imports" ? "active" : ""}`}
            onClick={() => setActiveTab("imports")}
          >
            导入批次
          </div>
          <div
            class={`tab-item ${activeTab === "operations" ? "active" : ""}`}
            onClick={() => setActiveTab("operations")}
          >
            批量操作记录
          </div>
        </div>

        {activeTab === "imports" && (
          <div>
            {loading ? (
              <p>加载中...</p>
            ) : imports.length === 0 ? (
              <p class="text-gray">暂无导入记录</p>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>批次号</th>
                    <th>来源</th>
                    <th>总数</th>
                    <th>成功</th>
                    <th>失败</th>
                    <th>状态</th>
                    <th>导入人</th>
                    <th>导入时间</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {imports.map((batch) => (
                    <tr key={batch.id}>
                      <td class="text-sm">{batch.batch_no}</td>
                      <td class="text-sm">{batch.source}</td>
                      <td>{batch.total_count}</td>
                      <td style="color: #52c41a;">{batch.success_count}</td>
                      <td style="color: #f5222d;">{batch.fail_count}</td>
                      <td>{getStatusBadge(batch.status)}</td>
                      <td class="text-sm">{batch.imported_by}</td>
                      <td class="text-sm text-gray">
                        {batch.imported_at
                          ? new Date(batch.imported_at).toLocaleString("zh-CN")
                          : "-"}
                      </td>
                      <td>
                        <a href={`/batch/${batch.batch_no}`} class="link text-sm">
                          查看详情
                        </a>
                      </td>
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
                    <th>状态</th>
                    <th>操作人</th>
                    <th>时间</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {operations.map((op) => (
                    <tr key={op.id}>
                      <td class="text-sm">{op.batch_no}</td>
                      <td class="text-sm">{op.operation_type}</td>
                      <td>{op.total_count}</td>
                      <td style="color: #52c41a;">{op.success_count}</td>
                      <td style="color: #f5222d;">{op.fail_count}</td>
                      <td>{getStatusBadge(op.status)}</td>
                      <td class="text-sm">{op.operator}</td>
                      <td class="text-sm text-gray">
                        {new Date(op.created_at).toLocaleString("zh-CN")}
                      </td>
                      <td>
                        <a href={`/batch/${op.batch_no}`} class="link text-sm">
                          查看详情
                        </a>
                      </td>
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
          <div
            class="modal"
            style="width: 700px; max-width: 95%;"
            onClick={(e) => e.stopPropagation()}
          >
            <div class="modal-header">
              <div class="modal-title">批量导入知识修订单</div>
              <button class="close-btn" onClick={() => setShowImportModal(false)}>
                ×
              </button>
            </div>
            <form onSubmit={handleBatchImport}>
              <div class="modal-body">
                <div class="alert alert-info text-sm">
                  <strong>离线台账说明：</strong>
                  系统将检测重复回填、线上线下冲突和覆盖请求。重复单据号的记录将被拦截并标记为失败。
                </div>

                <div class="form-item">
                  <label class="form-label">来源</label>
                  <input
                    type="text"
                    class="form-input"
                    value={importForm.source}
                    onInput={(e) =>
                      setImportForm({
                        ...importForm,
                        source: (e.target as HTMLInputElement).value,
                      })
                    }
                  />
                </div>

                <div class="form-item">
                  <label class="form-label">备注</label>
                  <input
                    type="text"
                    class="form-input"
                    value={importForm.remark}
                    onInput={(e) =>
                      setImportForm({
                        ...importForm,
                        remark: (e.target as HTMLInputElement).value,
                      })
                    }
                    placeholder="请输入备注（可选）"
                  />
                </div>

                <div class="form-item">
                  <div class="flex-between mb-8">
                    <label class="form-label" style="margin-bottom: 0;">导入明细</label>
                    <button
                      type="button"
                      class="btn btn-default btn-sm"
                      onClick={addImportItem}
                    >
                      + 添加一行
                    </button>
                  </div>
                  <div style="max-height: 300px; overflow-y: auto; border: 1px solid #e8e8e8; border-radius: 4px;">
                    <table>
                      <thead>
                        <tr>
                          <th style="width: 40px;">#</th>
                          <th>单据号</th>
                          <th>标题</th>
                          <th>分类</th>
                          <th style="width: 50px;"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {importForm.items.map((item, index) => (
                          <tr key={index}>
                            <td class="text-sm">{index + 1}</td>
                            <td>
                              <input
                                type="text"
                                class="form-input"
                                style="width: 120px;"
                                placeholder="选填"
                                value={item.revision_no}
                                onInput={(e) =>
                                  updateImportItem(
                                    index,
                                    "revision_no",
                                    (e.target as HTMLInputElement).value
                                  )
                                }
                              />
                            </td>
                            <td>
                              <input
                                type="text"
                                class="form-input"
                                placeholder="标题"
                                value={item.title}
                                onInput={(e) =>
                                  updateImportItem(
                                    index,
                                    "title",
                                    (e.target as HTMLInputElement).value
                                  )
                                }
                              />
                            </td>
                            <td>
                              <select
                                class="form-select"
                                style="width: 100px;"
                                value={item.category}
                                onChange={(e) =>
                                  updateImportItem(
                                    index,
                                    "category",
                                    (e.target as HTMLSelectElement).value
                                  )
                                }
                              >
                                <option value="">选择</option>
                                {categories.map((c) => (
                                  <option value={c}>{c}</option>
                                ))}
                              </select>
                            </td>
                            <td>
                              <button
                                type="button"
                                class="btn btn-link btn-sm"
                                onClick={() => removeImportItem(index)}
                              >
                                删除
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div class="alert alert-warning text-sm">
                  <strong>提示：</strong>
                  <ul style="margin-left: 20px; margin-top: 4px;">
                    <li>单据号留空将自动生成</li>
                    <li>重复的单据号会被拦截，标记为导入失败</li>
                    <li>状态与系统初始状态不一致会被标记为冲突</li>
                  </ul>
                </div>
              </div>
              <div class="modal-footer">
                <button
                  type="button"
                  class="btn btn-default"
                  onClick={() => setShowImportModal(false)}
                >
                  取消
                </button>
                <button type="submit" class="btn btn-primary">
                  确认导入
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
