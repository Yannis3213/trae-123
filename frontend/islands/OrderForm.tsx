import { signal } from "@preact/signals";
import { createOrder, submitOrder } from "../lib/api.ts";
import type { OrderFormData } from "../lib/types.ts";
import { ROLE_REGISTRANT } from "../lib/types.ts";
import { currentUser } from "../lib/store.ts";

const formData = signal<OrderFormData>({
  orderNo: "",
  patientName: "",
  patientID: "",
  deviceName: "",
  deviceBatchNo: "",
  deviceType: "一类",
  usageDate: "",
  quantity: 1,
  materialList: "",
  evidenceURL: "",
  clinicName: "",
  dueDate: "",
});

const errors = signal<Partial<Record<keyof OrderFormData, string>>>({});
const submitting = signal<boolean>(false);
const successMessage = signal<string>("");

function validate(): boolean {
  const e: Partial<Record<keyof OrderFormData, string>> = {};
  if (!formData.value.patientName.trim()) e.patientName = "请输入患者姓名";
  if (!formData.value.patientID.trim()) e.patientID = "请输入患者ID";
  if (!formData.value.deviceName.trim()) e.deviceName = "请输入器械名称";
  if (!formData.value.deviceBatchNo.trim()) e.deviceBatchNo = "请输入器械批次号";
  if (!formData.value.deviceType) e.deviceType = "请选择器械类型";
  if (!formData.value.usageDate) e.usageDate = "请选择使用日期";
  if (!formData.value.quantity || formData.value.quantity < 1) e.quantity = "数量必须大于0";
  if (!formData.value.clinicName.trim()) e.clinicName = "请输入门店名称";
  errors.value = e;
  return Object.keys(e).length === 0;
}

function handleInput<K extends keyof OrderFormData>(field: K, value: OrderFormData[K]) {
  formData.value = { ...formData.value, [field]: value };
  if (errors.value[field]) {
    const next = { ...errors.value };
    delete next[field];
    errors.value = next;
  }
}

async function handleSave(submitImmediately: boolean) {
  if (!validate()) return;
  submitting.value = true;
  successMessage.value = "";
  try {
    const resp = await createOrder(formData.value);
    const orderId = resp.data.id;
    if (submitImmediately) {
      const submitResp = await submitOrder(orderId, {
        evidenceURL: formData.value.evidenceURL,
        version: 1,
      });
      successMessage.value = submitResp.message || "提交成功！";
    } else {
      successMessage.value = resp.message || "已保存为草稿！";
    }
    setTimeout(() => {
      window.location.href = "/orders";
    }, 1200);
  } catch (e) {
    successMessage.value = e instanceof Error ? e.message : "操作失败";
  } finally {
    submitting.value = false;
  }
}

export default function OrderForm() {
  if (currentUser.value?.role !== ROLE_REGISTRANT) {
    return (
      <div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "20px",
          }}
        >
          <h2 style={{ fontSize: "20px", fontWeight: 600, color: "#1f2937" }}>
            新建器械追溯单
          </h2>
          <button
            class="secondary"
            onClick={() => (window.location.href = "/orders")}
            style={{ padding: "6px 14px", fontSize: "13px" }}
          >
            返回列表
          </button>
        </div>
        <div
          style={{
            backgroundColor: "#fef2f2",
            color: "#dc2626",
            border: "1px solid #fecaca",
            padding: "16px",
            borderRadius: "8px",
            fontSize: "14px",
          }}
        >
          无权限访问此页面，只有器械追溯登记员可以新建追溯单。
        </div>
      </div>
    );
  }

  return (
    <div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: "20px",
        }}
      >
        <h2 style={{ fontSize: "20px", fontWeight: 600, color: "#1f2937" }}>
          新建器械追溯单
        </h2>
        <button
          class="secondary"
          onClick={() => (window.location.href = "/orders")}
          style={{ padding: "6px 14px", fontSize: "13px" }}
        >
          返回列表
        </button>
      </div>

      {successMessage.value && (
        <div
          style={{
            backgroundColor: "#f0fdf4",
            color: "#16a34a",
            border: "1px solid #bbf7d0",
            padding: "12px 16px",
            borderRadius: "8px",
            marginBottom: "20px",
            fontSize: "14px",
          }}
        >
          {successMessage.value} 正在跳转...
        </div>
      )}

      <div
        style={{
          backgroundColor: "#fff",
          borderRadius: "12px",
          boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
          padding: "32px",
          maxWidth: "800px",
        }}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
          }}
        >
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "20px" }}>
            <div>
              <label>
                患者姓名 <span style={{ color: "#ef4444" }}>*</span>
              </label>
              <input
                type="text"
                value={formData.value.patientName}
                onInput={(e) => handleInput("patientName", (e.target as HTMLInputElement).value)}
                placeholder="请输入患者姓名"
                style={{
                  borderColor: errors.value.patientName ? "#ef4444" : undefined,
                }}
              />
              {errors.value.patientName && (
                <p style={{ color: "#ef4444", fontSize: "12px", marginTop: "4px" }}>
                  {errors.value.patientName}
                </p>
              )}
            </div>

            <div>
              <label>
                患者ID <span style={{ color: "#ef4444" }}>*</span>
              </label>
              <input
                type="text"
                value={formData.value.patientID}
                onInput={(e) => handleInput("patientID", (e.target as HTMLInputElement).value)}
                placeholder="请输入患者ID"
                style={{
                  borderColor: errors.value.patientID ? "#ef4444" : undefined,
                }}
              />
              {errors.value.patientID && (
                <p style={{ color: "#ef4444", fontSize: "12px", marginTop: "4px" }}>
                  {errors.value.patientID}
                </p>
              )}
            </div>

            <div>
              <label>
                器械名称 <span style={{ color: "#ef4444" }}>*</span>
              </label>
              <input
                type="text"
                value={formData.value.deviceName}
                onInput={(e) => handleInput("deviceName", (e.target as HTMLInputElement).value)}
                placeholder="请输入器械名称"
                style={{
                  borderColor: errors.value.deviceName ? "#ef4444" : undefined,
                }}
              />
              {errors.value.deviceName && (
                <p style={{ color: "#ef4444", fontSize: "12px", marginTop: "4px" }}>
                  {errors.value.deviceName}
                </p>
              )}
            </div>

            <div>
              <label>
                器械批次号 <span style={{ color: "#ef4444" }}>*</span>
              </label>
              <input
                type="text"
                value={formData.value.deviceBatchNo}
                onInput={(e) => handleInput("deviceBatchNo", (e.target as HTMLInputElement).value)}
                placeholder="请输入器械批次号"
                style={{
                  borderColor: errors.value.deviceBatchNo ? "#ef4444" : undefined,
                }}
              />
              {errors.value.deviceBatchNo && (
                <p style={{ color: "#ef4444", fontSize: "12px", marginTop: "4px" }}>
                  {errors.value.deviceBatchNo}
                </p>
              )}
            </div>

            <div>
              <label>
                器械类型 <span style={{ color: "#ef4444" }}>*</span>
              </label>
              <select
                value={formData.value.deviceType}
                onChange={(e) => handleInput("deviceType", (e.target as HTMLSelectElement).value)}
                style={{
                  borderColor: errors.value.deviceType ? "#ef4444" : undefined,
                }}
              >
                <option value="一类">一类</option>
                <option value="二类">二类</option>
                <option value="三类">三类</option>
              </select>
              {errors.value.deviceType && (
                <p style={{ color: "#ef4444", fontSize: "12px", marginTop: "4px" }}>
                  {errors.value.deviceType}
                </p>
              )}
            </div>

            <div>
              <label>
                使用日期 <span style={{ color: "#ef4444" }}>*</span>
              </label>
              <input
                type="date"
                value={formData.value.usageDate}
                onInput={(e) => handleInput("usageDate", (e.target as HTMLInputElement).value)}
                style={{
                  borderColor: errors.value.usageDate ? "#ef4444" : undefined,
                }}
              />
              {errors.value.usageDate && (
                <p style={{ color: "#ef4444", fontSize: "12px", marginTop: "4px" }}>
                  {errors.value.usageDate}
                </p>
              )}
            </div>

            <div>
              <label>
                数量 <span style={{ color: "#ef4444" }}>*</span>
              </label>
              <input
                type="number"
                min={1}
                value={formData.value.quantity}
                onInput={(e) =>
                  handleInput("quantity", Number((e.target as HTMLInputElement).value))
                }
                placeholder="请输入数量"
                style={{
                  borderColor: errors.value.quantity ? "#ef4444" : undefined,
                }}
              />
              {errors.value.quantity && (
                <p style={{ color: "#ef4444", fontSize: "12px", marginTop: "4px" }}>
                  {errors.value.quantity}
                </p>
              )}
            </div>

            <div>
              <label>
                门店名称 <span style={{ color: "#ef4444" }}>*</span>
              </label>
              <input
                type="text"
                value={formData.value.clinicName}
                onInput={(e) => handleInput("clinicName", (e.target as HTMLInputElement).value)}
                placeholder="请输入门店名称"
                style={{
                  borderColor: errors.value.clinicName ? "#ef4444" : undefined,
                }}
              />
              {errors.value.clinicName && (
                <p style={{ color: "#ef4444", fontSize: "12px", marginTop: "4px" }}>
                  {errors.value.clinicName}
                </p>
              )}
            </div>
          </div>

          <div>
            <label>材料清单</label>
            <textarea
              value={formData.value.materialList}
              onInput={(e) => handleInput("materialList", (e.target as HTMLTextAreaElement).value)}
              placeholder="请输入材料清单（每行一项）"
              rows={4}
            />
          </div>

          <div>
            <label>登记证据URL</label>
            <input
              type="text"
              value={formData.value.evidenceURL}
              onInput={(e) => handleInput("evidenceURL", (e.target as HTMLInputElement).value)}
              placeholder="请输入登记证据图片或文件的URL"
            />
          </div>

          <div
            style={{
              display: "flex",
              gap: "12px",
              marginTop: "12px",
              paddingTop: "20px",
              borderTop: "1px solid #e5e7eb",
            }}
          >
            <button
              type="button"
              class="secondary"
              onClick={() => handleSave(false)}
              disabled={submitting.value}
              style={{
                opacity: submitting.value ? 0.6 : 1,
                cursor: submitting.value ? "not-allowed" : "pointer",
              }}
            >
              {submitting.value ? "保存中..." : "保存为草稿"}
            </button>
            <button
              type="button"
              onClick={() => handleSave(true)}
              disabled={submitting.value}
              style={{
                opacity: submitting.value ? 0.6 : 1,
                cursor: submitting.value ? "not-allowed" : "pointer",
              }}
            >
              {submitting.value ? "提交中..." : "保存并提交"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
