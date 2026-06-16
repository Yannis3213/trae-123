import { createSignal } from "solid-js";
import { useNavigate } from "@solidjs/router";
import { api } from "../lib/api";
import { authStore } from "../store/auth";
import { roleLabels } from "../lib/utils";

export default function NewApplication() {
  const navigate = useNavigate();
  const [submitting, setSubmitting] = createSignal(false);
  const [error, setError] = createSignal("");

  const [enterpriseName, setEnterpriseName] = createSignal("");
  const [unifiedCreditCode, setUnifiedCreditCode] = createSignal("");
  const [legalPerson, setLegalPerson] = createSignal("");
  const [contactPerson, setContactPerson] = createSignal("");
  const [contactPhone, setContactPhone] = createSignal("");
  const [industryCategory, setIndustryCategory] = createSignal("");
  const [registeredCapital, setRegisteredCapital] = createSignal("");
  const [intendedParkArea, setIntendedParkArea] = createSignal("");
  const [leaseArea, setLeaseArea] = createSignal("");
  const [businessScope, setBusinessScope] = createSignal("");

  const industryOptions = [
    "高新技术", "智能制造", "新能源", "生物医药", "电子商务",
    "信息技术", "新材料", "节能环保", "金融服务", "文化创意",
  ];

  const parkAreaOptions = ["A区", "B区", "C区", "D区"];

  const handleSubmit = async (e: Event) => {
    e.preventDefault();
    setError("");

    if (!enterpriseName() || !unifiedCreditCode() || !contactPerson() || !contactPhone()) {
      setError("请填写所有必填字段（企业名称、统一信用代码、联系人、联系电话）");
      return;
    }

    setSubmitting(true);
    try {
      const result = await api.createApplication({
        enterpriseName: enterpriseName(),
        unifiedCreditCode: unifiedCreditCode(),
        legalPerson: legalPerson() || contactPerson(),
        contactPerson: contactPerson(),
        contactPhone: contactPhone(),
        industryCategory: industryCategory(),
        registeredCapital: registeredCapital(),
        intendedParkArea: intendedParkArea(),
        leaseArea: leaseArea() ? parseFloat(leaseArea()) : 0,
        businessScope: businessScope(),
      });

      if (result && result.id) {
        navigate(`/applications/${result.id}`);
      } else {
        navigate("/list");
      }
    } catch (e: any) {
      setError(e.message || "创建失败");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div class="page">
      <header class="header">
        <div class="container">
          <div class="header-content">
            <div class="logo">园区招商管理系统</div>
            <div class="user-info">
              <span class="tag tag-blue">{roleLabels[authStore.user()!.role]}</span>
              <span class="user-name">{authStore.user()!.name}</span>
              <button class="logout-btn" onClick={() => { authStore.logout(); navigate("/login"); }}>退出</button>
            </div>
          </div>
        </div>
      </header>

      <main class="main">
        <div class="container">
          <div class="detail-section">
            <h3>新建企业入驻单</h3>

            {error() && (
              <div class="alert alert-danger">{error()}</div>
            )}

            <form onSubmit={handleSubmit}>
              <div class="detail-grid">
                <div class="detail-item">
                  <span class="label">企业名称 <span style="color: #f5222d;">*</span></span>
                  <input
                    type="text"
                    value={enterpriseName()}
                    onInput={(e) => setEnterpriseName(e.target.value)}
                    placeholder="请输入企业全称"
                    required
                  />
                </div>
                <div class="detail-item">
                  <span class="label">统一社会信用代码 <span style="color: #f5222d;">*</span></span>
                  <input
                    type="text"
                    value={unifiedCreditCode()}
                    onInput={(e) => setUnifiedCreditCode(e.target.value)}
                    placeholder="请输入18位统一社会信用代码"
                    required
                  />
                </div>
                <div class="detail-item">
                  <span class="label">法定代表人</span>
                  <input
                    type="text"
                    value={legalPerson()}
                    onInput={(e) => setLegalPerson(e.target.value)}
                    placeholder="默认与联系人相同"
                  />
                </div>
                <div class="detail-item">
                  <span class="label">联系人 <span style="color: #f5222d;">*</span></span>
                  <input
                    type="text"
                    value={contactPerson()}
                    onInput={(e) => setContactPerson(e.target.value)}
                    placeholder="请输入联系人姓名"
                    required
                  />
                </div>
                <div class="detail-item">
                  <span class="label">联系电话 <span style="color: #f5222d;">*</span></span>
                  <input
                    type="text"
                    value={contactPhone()}
                    onInput={(e) => setContactPhone(e.target.value)}
                    placeholder="请输入联系电话"
                    required
                  />
                </div>
                <div class="detail-item">
                  <span class="label">所属行业</span>
                  <select
                    value={industryCategory()}
                    onChange={(e) => setIndustryCategory(e.target.value)}
                  >
                    <option value="">请选择行业</option>
                    {industryOptions.map((opt) => (
                      <option value={opt}>{opt}</option>
                    ))}
                  </select>
                </div>
                <div class="detail-item">
                  <span class="label">注册资本</span>
                  <input
                    type="text"
                    value={registeredCapital()}
                    onInput={(e) => setRegisteredCapital(e.target.value)}
                    placeholder="如：5000万元"
                  />
                </div>
                <div class="detail-item">
                  <span class="label">意向园区区域</span>
                  <select
                    value={intendedParkArea()}
                    onChange={(e) => setIntendedParkArea(e.target.value)}
                  >
                    <option value="">请选择区域</option>
                    {parkAreaOptions.map((opt) => (
                      <option value={opt}>{opt}</option>
                    ))}
                  </select>
                </div>
                <div class="detail-item">
                  <span class="label">租赁面积 (㎡)</span>
                  <input
                    type="number"
                    value={leaseArea()}
                    onInput={(e) => setLeaseArea(e.target.value)}
                    placeholder="请输入租赁面积"
                  />
                </div>
                <div class="detail-item full">
                  <span class="label">经营范围</span>
                  <textarea
                    class="textarea"
                    value={businessScope()}
                    onInput={(e) => setBusinessScope(e.target.value)}
                    placeholder="请输入主要经营范围"
                    rows={3}
                  />
                </div>
              </div>

              <div class="btn-group" style="margin-top: 24px;">
                <button
                  type="submit"
                  class="btn btn-primary"
                  disabled={submitting()}
                >
                  {submitting() ? "提交中..." : "提交入驻申请"}
                </button>
                <button
                  type="button"
                  class="btn btn-default"
                  onClick={() => navigate("/list")}
                  disabled={submitting()}
                >
                  取消
                </button>
              </div>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}
