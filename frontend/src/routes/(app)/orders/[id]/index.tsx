import { component$, useSignal, useTask$, $ } from "@builder.io/qwik";
import { type DocumentHead, useNavigate, useLocation } from "@builder.io/qwik-city";
import {
  getOrderDetail,
  transitionOrder,
  updateOrder,
  uploadAttachment,
  deleteAttachment,
  type InspectionOrderDetail,
  type Attachment,
} from "~/lib/api";
import {
  getStatusLabel,
  getStatusClass,
  getMaterialStatusLabel,
  getMaterialStatusClass,
  formatDate,
  getStoredUser,
  getAvailableTransitions,
  isAnomalyOrder,
  canHandleStatus,
} from "~/lib/auth";

export default component$(() => {
  const nav = useNavigate();
  const loc = useLocation();
  const orderId = parseInt(loc.params.id);
  const user = useSignal(getStoredUser());

  const order = useSignal<InspectionOrderDetail | null>(null);
  const loading = useSignal(true);
  const error = useSignal("");
  const successMsg = useSignal("");
  const showTransitionModal = useSignal(false);
  const targetStatus = useSignal("");
  const transitionRemark = useSignal("");
  const transitionAnomalyReason = useSignal("");
  const isEditing = useSignal(false);
  const editForm = useSignal({
    equipment_name: "",
    equipment_code: "",
    location: "",
    inspector: "",
    anomaly_type: "",
    anomaly_description: "",
    material_status: "正常",
  });
  const showUploadModal = useSignal(false);
  const uploadEvidenceType = useSignal("巡检照片");
  const uploadFile = useSignal<File | null>(null);
  const uploadLoading = useSignal(false);

  const loadOrder = $(async () => {
    loading.value = true;
    error.value = "";
    try {
      order.value = await getOrderDetail(orderId);
      if (order.value) {
        editForm.value = {
          equipment_name: order.value.equipment_name,
          equipment_code: order.value.equipment_code,
          location: order.value.location,
          inspector: order.value.inspector,
          anomaly_type: order.value.anomaly_type || "",
          anomaly_description: order.value.anomaly_description || "",
          material_status: order.value.material_status,
        };
      }
    } catch (e: any) {
      error.value = e.message;
    } finally {
      loading.value = false;
    }
  });

  useTask$(() => {
    loadOrder();
  });

  const openTransition = $(async (status: string) => {
    targetStatus.value = status;
    transitionRemark.value = "";
    transitionAnomalyReason.value = "";
    showTransitionModal.value = true;
  });

  const executeTransition = $(async () => {
    if (!order.value) return;

    if (orderIsAnomaly && targetStatus.value === "复核中" && !transitionAnomalyReason.value.trim()) {
      error.value = "异常单据推进必须填写异常原因";
      setTimeout(() => (error.value = ""), 3000);
      return;
    }

    try {
      const result = await transitionOrder(
        orderId,
        targetStatus.value,
        {
          remark: transitionRemark.value || undefined,
          version: order.value.version,
          anomaly_reason: transitionAnomalyReason.value || undefined,
        }
      );

      if (result.success) {
        successMsg.value = result.message;
        showTransitionModal.value = false;
        await loadOrder();
        setTimeout(() => (successMsg.value = ""), 3000);
      } else {
        if (result.order) {
          order.value = { ...order.value, ...result.order, attachments: order.value.attachments, processing_records: order.value.processing_records };
        }
        error.value = result.message;
        setTimeout(() => (error.value = ""), 5000);
      }
    } catch (e: any) {
      error.value = e.message;
      setTimeout(() => (error.value = ""), 3000);
    }
  });

  const saveEdit = $(async () => {
    if (!order.value) return;

    try {
      await updateOrder(
        orderId,
        {
          equipment_name: editForm.value.equipment_name,
          equipment_code: editForm.value.equipment_code,
          location: editForm.value.location,
          inspector: editForm.value.inspector,
          anomaly_type: editForm.value.anomaly_type || undefined,
          anomaly_description: editForm.value.anomaly_description || undefined,
          material_status: editForm.value.material_status,
        },
        order.value.version
      );
      successMsg.value = "保存成功";
      isEditing.value = false;
      await loadOrder();
      setTimeout(() => (successMsg.value = ""), 3000);
    } catch (e: any) {
      error.value = e.message;
      setTimeout(() => (error.value = ""), 3000);
    }
  });

  const cancelEdit = $(() => {
    if (order.value) {
      editForm.value = {
        equipment_name: order.value.equipment_name,
        equipment_code: order.value.equipment_code,
        location: order.value.location,
        inspector: order.value.inspector,
        anomaly_type: order.value.anomaly_type || "",
        anomaly_description: order.value.anomaly_description || "",
        material_status: order.value.material_status,
      };
    }
    isEditing.value = false;
  });

  const openUpload = $((evidenceType: string) => {
    uploadEvidenceType.value = evidenceType;
    uploadFile.value = null;
    showUploadModal.value = true;
  });

  const handleFileSelect = $((e: Event) => {
    const target = e.target as HTMLInputElement;
    if (target.files && target.files[0]) {
      uploadFile.value = target.files[0];
    }
  });

  const executeUpload = $(async () => {
    if (!order.value || !uploadFile.value) return;

    uploadLoading.value = true;
    error.value = "";

    try {
      const file = uploadFile.value;
      const reader = new FileReader();

      const fileData = await new Promise<string>((resolve, reject) => {
        reader.onload = () => {
          const base64 = (reader.result as string).split(",")[1];
          resolve(base64);
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      await uploadAttachment({
        order_id: orderId,
        file_name: file.name,
        file_type: file.type,
        file_size: file.size,
        file_data: fileData,
        evidence_type: uploadEvidenceType.value,
        expected_version: order.value.version,
      });

      successMsg.value = "上传成功";
      showUploadModal.value = false;
      uploadFile.value = null;
      await loadOrder();
      setTimeout(() => (successMsg.value = ""), 3000);
    } catch (e: any) {
      error.value = e.message;
      setTimeout(() => (error.value = ""), 3000);
    } finally {
      uploadLoading.value = false;
    }
  });

  const handleDeleteAttachment = $(async (attachmentId: number) => {
    if (!confirm("确定要删除该附件吗？")) return;

    try {
      await deleteAttachment(attachmentId);
      successMsg.value = "删除成功";
      await loadOrder();
      setTimeout(() => (successMsg.value = ""), 3000);
    } catch (e: any) {
      error.value = e.message;
      setTimeout(() => (error.value = ""), 3000);
    }
  });

  if (loading.value) {
    return <div class="container"><p>加载中...</p></div>;
  }

  if (!order.value) {
    return <div class="container"><div class="alert alert-error">未找到该巡检单</div></div>;
  }

  const availableTransitions = user.value
    ? getAvailableTransitions(user.value.role, order.value.status, order.value)
    : [];
  const canHandle = user.value
    ? canHandleStatus(user.value.role, order.value.status, order.value.current_handler)
    : false;
  const canEdit = order.value.status === "待补正" && canHandle;
  const orderIsAnomaly = isAnomalyOrder(order.value);

  return (
    <div>
      <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px;">
        <div>
          <button class="btn btn-secondary" onClick$={() => nav("/orders")}>
            ← 返回列表
          </button>
        </div>
        <div style="display: flex; gap: 8px;">
          {canEdit && !isEditing.value && (
            <button class="btn btn-secondary" onClick$={() => (isEditing.value = true)}>
              ✏️ 编辑
            </button>
          )}
          {availableTransitions.map((status) => (
            <button
              key={status}
              class={`btn ${status === "待补正" ? "btn-warning" : status === "办结" ? "btn-success" : "btn-primary"}`}
              onClick$={() => openTransition(status)}
              disabled={!canHandle}
            >
              {status === "待补正" ? "↩️ 退回补正" : status === "办结" ? "✅ 办结" : `➡️ 推进到${status}`}
            </button>
          ))}
          <button class="btn btn-secondary" onClick$={loadOrder}>
            🔄 刷新
          </button>
        </div>
      </div>

      {error.value && <div class="alert alert-error">{error.value}</div>}
      {successMsg.value && <div class="alert alert-success">{successMsg.value}</div>}

      <div class="card">
        <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 20px;">
          <div>
            <h2 style="font-size: 18px; font-weight: 600; margin-bottom: 8px;">
              {isEditing.value ? "编辑巡检单" : "巡检单详情"}
            </h2>
            <div style="font-family: monospace; font-size: 14px; color: #64748b;">
              {order.value.order_no}
            </div>
          </div>
          <div style="display: flex; gap: 12px; align-items: center;">
            <span class={getStatusClass(order.value.status, order.value.is_overdue)}>
              {order.value.is_overdue ? "逾期" : getStatusLabel(order.value.status)}
            </span>
            <span class={getMaterialStatusClass(order.value.material_status)}>
              {getMaterialStatusLabel(order.value.material_status)}
            </span>
          </div>
        </div>

        {isEditing.value ? (
          <div>
            <div class="detail-grid">
              <div class="form-group">
                <label class="form-label">器械名称</label>
                <input
                  type="text"
                  class="form-input"
                  value={editForm.value.equipment_name}
                  onInput$={(e) => (editForm.value.equipment_name = (e.target as HTMLInputElement).value)}
                />
              </div>
              <div class="form-group">
                <label class="form-label">器械编号</label>
                <input
                  type="text"
                  class="form-input"
                  value={editForm.value.equipment_code}
                  onInput$={(e) => (editForm.value.equipment_code = (e.target as HTMLInputElement).value)}
                />
              </div>
              <div class="form-group">
                <label class="form-label">位置</label>
                <input
                  type="text"
                  class="form-input"
                  value={editForm.value.location}
                  onInput$={(e) => (editForm.value.location = (e.target as HTMLInputElement).value)}
                />
              </div>
              <div class="form-group">
                <label class="form-label">巡检人</label>
                <input
                  type="text"
                  class="form-input"
                  value={editForm.value.inspector}
                  onInput$={(e) => (editForm.value.inspector = (e.target as HTMLInputElement).value)}
                />
              </div>
              <div class="form-group">
                <label class="form-label">异常类型</label>
                <input
                  type="text"
                  class="form-input"
                  placeholder="如：异响、磨损、缺料等"
                  value={editForm.value.anomaly_type}
                  onInput$={(e) => (editForm.value.anomaly_type = (e.target as HTMLInputElement).value)}
                />
              </div>
              <div class="form-group">
                <label class="form-label">材料状态</label>
                <select
                  class="form-select"
                  value={editForm.value.material_status}
                  onChange$={(e) => (editForm.value.material_status = (e.target as HTMLSelectElement).value)}
                >
                  <option value="正常">正常</option>
                  <option value="缺料">缺料</option>
                </select>
              </div>
            </div>
            <div class="form-group">
              <label class="form-label">异常描述</label>
              <textarea
                class="form-textarea"
                rows={3}
                value={editForm.value.anomaly_description}
                onInput$={(e) => (editForm.value.anomaly_description = (e.target as HTMLTextAreaElement).value)}
              />
            </div>
            <div style="display: flex; gap: 8px; justify-content: flex-end; margin-top: 20px;">
              <button class="btn btn-secondary" onClick$={cancelEdit}>
                取消
              </button>
              <button class="btn btn-primary" onClick$={saveEdit}>
                保存
              </button>
            </div>
          </div>
        ) : (
          <>
            <div class="detail-grid">
              <div class="detail-item">
                <label>器械名称</label>
                <div class="value">{order.value.equipment_name}</div>
              </div>
              <div class="detail-item">
                <label>器械编号</label>
                <div class="value">{order.value.equipment_code}</div>
              </div>
              <div class="detail-item">
                <label>位置</label>
                <div class="value">{order.value.location}</div>
              </div>
              <div class="detail-item">
                <label>巡检人</label>
                <div class="value">{order.value.inspector}</div>
              </div>
              <div class="detail-item">
                <label>巡检日期</label>
                <div class="value">{formatDate(order.value.inspection_date)}</div>
              </div>
              <div class="detail-item">
                <label>当前处理人</label>
                <div class="value">{order.value.current_handler}</div>
              </div>
              <div class="detail-item">
                <label>创建人</label>
                <div class="value">{order.value.created_by}</div>
              </div>
              <div class="detail-item">
                <label>版本号</label>
                <div class="value">v{order.value.version}</div>
              </div>
              {order.value.deadline && (
                <div class="detail-item">
                  <label>截止日期</label>
                  <div class="value">{formatDate(order.value.deadline)}</div>
                </div>
              )}
              {order.value.import_batch_no && (
                <>
                  <div class="detail-item">
                    <label>导入批次号</label>
                    <div class="value" style="font-family: monospace;">{order.value.import_batch_no}</div>
                  </div>
                  <div class="detail-item">
                    <label>数据来源</label>
                    <div class="value">{order.value.import_source}</div>
                  </div>
                </>
              )}
            </div>

            {order.value.anomaly_type && (
              <div class="detail-item" style="background: #fef2f2;">
                <label style="color: #991b1b;">异常类型</label>
                <div class="value">{order.value.anomaly_type}</div>
              </div>
            )}
            {order.value.anomaly_description && (
              <div class="form-group">
                <label class="form-label">异常描述</label>
                <div style="padding: 12px; background: #f8fafc; border-radius: 8px;">
                  {order.value.anomaly_description}
                </div>
              </div>
            )}

            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px;">
              <h3 class="section-title" style="margin: 0;">附件证据</h3>
              {canHandle && ["待补正", "复核中"].includes(order.value.status) && (
                <div style="display: flex; gap: 8px;">
                  <button class="btn btn-secondary" style="padding: 4px 12px; font-size: 12px;" onClick$={() => openUpload("巡检照片")}>
                    📷 上传巡检照片
                  </button>
                  <button class="btn btn-secondary" style="padding: 4px 12px; font-size: 12px;" onClick$={() => openUpload("巡检记录")}>
                    📄 上传巡检记录
                  </button>
                  {order.value.status === "复核中" && (
                    <>
                      <button class="btn btn-secondary" style="padding: 4px 12px; font-size: 12px;" onClick$={() => openUpload("维修确认单")}>
                        📋 上传维修确认单
                      </button>
                      <button class="btn btn-secondary" style="padding: 4px 12px; font-size: 12px;" onClick$={() => openUpload("验收照片")}>
                        ✅ 上传验收照片
                      </button>
                    </>
                  )}
                  {order.value.material_status === "缺料" && (
                    <button class="btn btn-warning" style="padding: 4px 12px; font-size: 12px;" onClick$={() => openUpload("缺料证明")}>
                      ⚠️ 上传缺料证明
                    </button>
                  )}
                </div>
              )}
            </div>
            {order.value.attachments.length === 0 ? (
              <div class="empty-state" style="padding: 30px;">
                暂无附件
              </div>
            ) : (
              <table class="table">
                <thead>
                  <tr>
                    <th>文件名</th>
                    <th>证据类型</th>
                    <th>上传人</th>
                    <th>上传时间</th>
                    <th style="width: 80px;">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {order.value.attachments.map((a) => (
                    <tr key={a.id}>
                      <td>{a.file_name}</td>
                      <td>
                        <span class="status-badge status-review">{a.evidence_type}</span>
                      </td>
                      <td>{a.uploaded_by}</td>
                      <td>{formatDate(a.created_at)}</td>
                      <td>
                        {canHandle && ["待补正", "复核中"].includes(order.value.status) && (
                          <button
                            class="btn btn-secondary"
                            style="padding: 2px 8px; font-size: 11px;"
                            onClick$={() => handleDeleteAttachment(a.id)}
                          >
                            删除
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <div style="margin-top: 16px; padding: 12px; background: #f8fafc; border-radius: 8px; font-size: 13px;">
              <div style="font-weight: 500; margin-bottom: 8px;">📋 证据要求</div>
              <div style="color: #64748b;">
                <div>{order.value.attachments.some(a => a.evidence_type === "巡检照片") ? "✅" : "❌"} 巡检照片</div>
                <div>{order.value.attachments.some(a => a.evidence_type === "巡检记录") ? "✅" : "❌"} 巡检记录</div>
                {order.value.status === "复核中" && (
                  <>
                    <div>{order.value.attachments.some(a => a.evidence_type === "维修确认单") ? "✅" : "❌"} 维修确认单</div>
                    <div>{order.value.attachments.some(a => a.evidence_type === "验收照片") ? "✅" : "❌"} 验收照片</div>
                  </>
                )}
                {order.value.material_status === "缺料" && (
                  <div>{order.value.attachments.some(a => a.evidence_type === "缺料证明") ? "✅" : "❌"} 缺料证明</div>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      <div class="card">
        <h3 class="section-title">处理记录</h3>
        {order.value.processing_records.length === 0 ? (
          <div class="empty-state" style="padding: 30px;">
            暂无处理记录
          </div>
        ) : (
          <div class="timeline">
            {order.value.processing_records.map((r) => (
              <div key={r.id} class="timeline-item">
                <div class="timeline-time">{formatDate(r.created_at)}</div>
                <div class="timeline-action">
                  <span
                    class="status-badge"
                    style="background: #f1f5f9; color: #1e293b; margin-right: 8px;"
                  >
                    {r.from_status} → {r.to_status}
                  </span>
                  {r.action}
                  <span style="color: #64748b; font-weight: normal; margin-left: 8px;">
                    - {r.handler}
                  </span>
                </div>
                {r.remark && (
                  <div class="timeline-detail">💬 {r.remark}</div>
                )}
                {r.anomaly_reason && (
                  <div class="timeline-detail" style="color: #dc2626;">
                    ⚠️ 异常原因: {r.anomaly_reason}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {showTransitionModal.value && (
        <div class="modal-overlay" onClick$={() => (showTransitionModal.value = false)}>
          <div class="modal" onClick$={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <h3 class="modal-title">
                {targetStatus.value === "待补正"
                  ? "退回补正"
                  : targetStatus.value === "办结"
                    ? "确认办结"
                    : `推进到 ${targetStatus.value}`
                }
              </h3>
              <button
                class="btn btn-secondary"
                style="padding: 4px 12px;"
                onClick$={() => (showTransitionModal.value = false)}
              >
                ✕
              </button>
            </div>
            <p>
              确定要将巡检单 <span style="font-family: monospace;">{order.value.order_no}</span>{" "}
              {targetStatus.value === "待补正"
                ? "退回补正"
                : `推进到 ${targetStatus.value}`
              }？
            </p>
            <div class="form-group">
              <label class="form-label">备注</label>
              <textarea
                class="form-textarea"
                rows={3}
                placeholder="请输入备注信息..."
                value={transitionRemark.value}
                onInput$={(e) => (transitionRemark.value = (e.target as HTMLTextAreaElement).value)}
              />
            </div>
            {orderIsAnomaly && targetStatus.value === "复核中" && (
              <div class="form-group">
                <label class="form-label" style="color: #dc2626;">异常原因（必填）</label>
                <input
                  type="text"
                  class="form-input"
                  placeholder={
                    order.value.is_overdue
                      ? "请说明逾期原因"
                      : order.value.material_status === "缺料"
                        ? "请说明缺料原因"
                        : "请说明异常原因"
                  }
                  value={transitionAnomalyReason.value}
                  onInput$={(e) => (transitionAnomalyReason.value = (e.target as HTMLInputElement).value)}
                />
                <div style="font-size: 12px; color: #64748b; margin-top: 4px;">
                  {order.value.is_overdue && "⚠️ 该单据已逾期，必须说明原因"}
                  {order.value.material_status === "缺料" && "⚠️ 该单据为缺料状态，必须说明原因"}
                  {order.value.anomaly_type && "⚠️ 该单据存在异常，必须说明原因"}
                </div>
              </div>
            )}
            <div class="modal-actions">
              <button
                class="btn btn-secondary"
                onClick$={() => (showTransitionModal.value = false)}
              >
                取消
              </button>
              <button class="btn btn-primary" onClick$={executeTransition}>
                确认操作
              </button>
            </div>
          </div>
        </div>
      )}

      {showUploadModal.value && (
        <div class="modal-overlay" onClick$={() => (showUploadModal.value = false)}>
          <div class="modal" onClick$={(e) => e.stopPropagation()}>
            <div class="modal-header">
              <h3 class="modal-title">上传{uploadEvidenceType.value}</h3>
              <button
                class="btn btn-secondary"
                style="padding: 4px 12px;"
                onClick$={() => (showUploadModal.value = false)}
              >
                ✕
              </button>
            </div>
            <div class="form-group">
              <label class="form-label">证据类型</label>
              <select
                class="form-select"
                value={uploadEvidenceType.value}
                onChange$={(e) => (uploadEvidenceType.value = (e.target as HTMLSelectElement).value)}
              >
                <option value="巡检照片">巡检照片</option>
                <option value="巡检记录">巡检记录</option>
                <option value="维修确认单">维修确认单</option>
                <option value="验收照片">验收照片</option>
                <option value="缺料证明">缺料证明</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">选择文件</label>
              <input
                type="file"
                class="form-input"
                onChange$={handleFileSelect}
                accept="image/*,.pdf,.doc,.docx"
              />
              {uploadFile.value && (
                <div style="margin-top: 8px; font-size: 13px; color: #64748b;">
                  已选择: {uploadFile.value.name} ({Math.round(uploadFile.value.size / 1024)} KB)
                </div>
              )}
            </div>
            <div class="modal-actions">
              <button
                class="btn btn-secondary"
                onClick$={() => (showUploadModal.value = false)}
              >
                取消
              </button>
              <button
                class="btn btn-primary"
                onClick$={executeUpload}
                disabled={!uploadFile.value || uploadLoading.value}
              >
                {uploadLoading.value ? "上传中..." : "确认上传"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});

export const head: DocumentHead = {
  title: "巡检单详情 - 社区健身房器械巡检系统",
};
