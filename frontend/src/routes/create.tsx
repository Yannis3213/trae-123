import { createSignal, onMount, Show } from "solid-js";
import { useNavigate } from "@solidjs/router";
import { getUser, post } from "@/lib/api";
import AppLayout from "@/components/AppLayout";

export default function CreateDocument() {
  const navigate = useNavigate();
  const [user, setUser] = createSignal<any>(null);
  const [loading, setLoading] = createSignal(false);
  const [message, setMessage] = createSignal<{ type: string; text: string } | null>(null);

  const [customerName, setCustomerName] = createSignal("");
  const [customerNo, setCustomerNo] = createSignal("");
  const [docType, setDocType] = createSignal("营业执照");
  const [docYear, setDocYear] = createSignal(new Date().getFullYear());
  const [remark, setRemark] = createSignal("");

  onMount(() => {
    const u = getUser();
    if (!u) {
      navigate("/login");
      return;
    }
    if (u.role !== "客户经理") {
      navigate("/workbench");
      return;
    }
    setUser(u);
  });

  const handleSubmit = async (e: Event) => {
    e.preventDefault();
    setLoading(true);
    setMessage(null);
    try {
      const res = await post<any>("/documents", {
        customer_name: customerName(),
        customer_no: customerNo(),
        doc_type: docType(),
        doc_year: docYear(),
        remark: remark() || null,
        deadline: null,
      });
      if (res.code === 0 && res.data) {
        setMessage({ type: "success", text: "创建成功" });
        setTimeout(() => navigate(`/document/${res.data.id}`), 500);
      } else {
        setMessage({ type: "error", text: res.message || "创建失败" });
      }
    } catch (err: any) {
      setMessage({ type: "error", text: err.message || "网络错误" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <AppLayout user={user()}>
      <div class="back-link" onClick={() => navigate("/workbench")}>
        ← 返回工作台
      </div>

      <Show when={message()}>
        <div class={message()?.type === "error" ? "error-message" : "success-message"}>
          {message()?.text}
        </div>
      </Show>

      <div class="panel" style="max-width:640px">
        <div class="panel-title">新建资料年检单</div>

        <form onSubmit={handleSubmit}>
          <div class="form-group">
            <label>客户名称 *</label>
            <input
              type="text"
              value={customerName()}
              onInput={(e) => setCustomerName(e.target.value)}
              placeholder="请输入客户名称"
              required
            />
          </div>
          <div class="form-group">
            <label>客户号 *</label>
            <input
              type="text"
              value={customerNo()}
              onInput={(e) => setCustomerNo(e.target.value)}
              placeholder="请输入客户号"
              required
            />
          </div>
          <div class="form-group">
            <label>资料类型 *</label>
            <select value={docType()} onInput={(e) => setDocType(e.target.value)}>
              <option value="营业执照">营业执照</option>
              <option value="组织机构代码证">组织机构代码证</option>
              <option value="税务登记证">税务登记证</option>
              <option value="开户许可证">开户许可证</option>
              <option value="法人身份证">法人身份证</option>
              <option value="公章印模">公章印模</option>
              <option value="公司章程">公司章程</option>
            </select>
          </div>
          <div class="form-group">
            <label>年检年度 *</label>
            <input
              type="number"
              value={docYear()}
              onInput={(e) => setDocYear(parseInt(e.target.value) || 2024)}
              min="2000"
              max="2100"
              required
            />
          </div>
          <div class="form-group">
            <label>备注</label>
            <textarea
              rows={3}
              value={remark()}
              onInput={(e) => setRemark(e.target.value)}
              placeholder="选填"
            />
          </div>

          <div class="modal-footer">
            <button type="button" class="btn" onClick={() => navigate("/workbench")}>
              取消
            </button>
            <button type="submit" class="btn btn-primary" disabled={loading()}>
              {loading() ? "创建中..." : "创建年检单"}
            </button>
          </div>
        </form>
      </div>
    </AppLayout>
  );
}
