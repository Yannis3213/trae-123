import { createSignal, createEffect, Show } from "solid-js";
import { api } from "../../lib/api";
import { generateApplicationNo } from "../../lib/utils";

interface ApplicationFormProps {
  open: boolean;
  application?: any;
  onClose: () => void;
  onSuccess: () => void;
}

export default function ApplicationForm(props: ApplicationFormProps) {
  const [formData, setFormData] = createSignal({
    applicationNo: "",
    companyName: "",
    creditCode: "",
    legalPerson: "",
    contactPhone: "",
    companyType: "",
    industry: "",
    registeredCapital: "",
    registeredAddress: "",
    businessLicense: "",
    idCard: "",
    taxCertificate: "",
    orgCode: "",
  });
  const [errors, setErrors] = createSignal<Record<string, string>>({});
  const [submitting, setSubmitting] = createSignal(false);

  createEffect(() => {
    if (props.application) {
      setFormData({
        applicationNo: props.application.applicationNo || generateApplicationNo(),
        companyName: props.application.companyName || "",
        creditCode: props.application.creditCode || "",
        legalPerson: props.application.legalPerson || "",
        contactPhone: props.application.contactPhone || "",
        companyType: props.application.companyType || "",
        industry: props.application.industry || "",
        registeredCapital: props.application.registeredCapital || "",
        registeredAddress: props.application.registeredAddress || "",
        businessLicense: props.application.businessLicense || "",
        idCard: props.application.idCard || "",
        taxCertificate: props.application.taxCertificate || "",
        orgCode: props.application.orgCode || "",
      });
    } else if (props.open) {
      setFormData({
        applicationNo: generateApplicationNo(),
        companyName: "",
        creditCode: "",
        legalPerson: "",
        contactPhone: "",
        companyType: "",
        industry: "",
        registeredCapital: "",
        registeredAddress: "",
        businessLicense: "",
        idCard: "",
        taxCertificate: "",
        orgCode: "",
      });
    }
    setErrors({});
  });

  function handleInputChange(field: string, value: string) {
    setFormData({ ...formData(), [field]: value });
    if (errors()[field]) {
      setErrors({ ...errors(), [field]: "" });
    }
  }

  function validateForm(): boolean {
    const newErrors: Record<string, string> = {};
    const data = formData();

    if (!data.companyName.trim()) {
      newErrors.companyName = "请输入企业名称";
    }
    if (!data.creditCode.trim()) {
      newErrors.creditCode = "请输入统一社会信用代码";
    } else if (!/^[0-9A-HJ-NPQRTUWXY]{2}\d{6}[0-9A-HJ-NPQRTUWXY]{10}$/.test(data.creditCode)) {
      newErrors.creditCode = "请输入有效的统一社会信用代码";
    }
    if (!data.legalPerson.trim()) {
      newErrors.legalPerson = "请输入法定代表人";
    }
    if (!data.contactPhone.trim()) {
      newErrors.contactPhone = "请输入联系电话";
    } else if (!/^1[3-9]\d{9}$/.test(data.contactPhone)) {
      newErrors.contactPhone = "请输入有效的手机号码";
    }
    if (!data.companyType.trim()) {
      newErrors.companyType = "请选择企业类型";
    }
    if (!data.industry.trim()) {
      newErrors.industry = "请选择所属行业";
    }
    if (!data.registeredCapital.trim()) {
      newErrors.registeredCapital = "请输入注册资本";
    }
    if (!data.registeredAddress.trim()) {
      newErrors.registeredAddress = "请输入注册地址";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }

  async function handleSubmit() {
    if (!validateForm()) return;

    try {
      setSubmitting(true);
      if (props.application) {
        await api.updateApplication(props.application.id, formData());
      } else {
        await api.createApplication(formData());
      }
      props.onSuccess();
      props.onClose();
    } catch (error: any) {
      console.error("提交失败:", error);
      alert(error.message || "提交失败，请重试");
    } finally {
      setSubmitting(false);
    }
  }

  function handleClose() {
    setErrors({});
    props.onClose();
  }

  return (
    <Show when={props.open}>
      <div class="modal-overlay" onClick={handleClose}>
        <div class="modal" onClick={(e) => e.stopPropagation()}>
          <div class="modal-header">
            <div class="modal-title">
              {props.application ? "编辑入驻单" : "新增入驻单"}
            </div>
            <button class="modal-close" onClick={handleClose}>
              ×
            </button>
          </div>
          <div class="modal-body">
            <div class="form-row">
              <div class="form-group">
                <label>
                  入驻单编号 <span class="required">*</span>
                </label>
                <input
                  type="text"
                  value={formData().applicationNo}
                  disabled
                />
              </div>
              <div class="form-group">
                <label>
                  企业名称 <span class="required">*</span>
                </label>
                <input
                  type="text"
                  value={formData().companyName}
                  onChange={(e) => handleInputChange("companyName", e.target.value)}
                  placeholder="请输入企业名称"
                />
                <Show when={errors().companyName}>
                  <span style={{ color: "#f5222d", fontSize: "12px", marginTop: "4px" }}>
                    {errors().companyName}
                  </span>
                </Show>
              </div>
            </div>

            <div class="form-row">
              <div class="form-group">
                <label>
                  统一社会信用代码 <span class="required">*</span>
                </label>
                <input
                  type="text"
                  value={formData().creditCode}
                  onChange={(e) => handleInputChange("creditCode", e.target.value)}
                  placeholder="请输入18位统一社会信用代码"
                />
                <Show when={errors().creditCode}>
                  <span style={{ color: "#f5222d", fontSize: "12px", marginTop: "4px" }}>
                    {errors().creditCode}
                  </span>
                </Show>
              </div>
              <div class="form-group">
                <label>
                  法定代表人 <span class="required">*</span>
                </label>
                <input
                  type="text"
                  value={formData().legalPerson}
                  onChange={(e) => handleInputChange("legalPerson", e.target.value)}
                  placeholder="请输入法定代表人姓名"
                />
                <Show when={errors().legalPerson}>
                  <span style={{ color: "#f5222d", fontSize: "12px", marginTop: "4px" }}>
                    {errors().legalPerson}
                  </span>
                </Show>
              </div>
            </div>

            <div class="form-row">
              <div class="form-group">
                <label>
                  联系电话 <span class="required">*</span>
                </label>
                <input
                  type="text"
                  value={formData().contactPhone}
                  onChange={(e) => handleInputChange("contactPhone", e.target.value)}
                  placeholder="请输入联系电话"
                />
                <Show when={errors().contactPhone}>
                  <span style={{ color: "#f5222d", fontSize: "12px", marginTop: "4px" }}>
                    {errors().contactPhone}
                  </span>
                </Show>
              </div>
              <div class="form-group">
                <label>
                  企业类型 <span class="required">*</span>
                </label>
                <select
                  value={formData().companyType}
                  onChange={(e) => handleInputChange("companyType", e.target.value)}
                >
                  <option value="">请选择企业类型</option>
                  <option value="有限责任公司">有限责任公司</option>
                  <option value="股份有限公司">股份有限公司</option>
                  <option value="个人独资企业">个人独资企业</option>
                  <option value="合伙企业">合伙企业</option>
                  <option value="个体工商户">个体工商户</option>
                  <option value="国有企业">国有企业</option>
                  <option value="集体企业">集体企业</option>
                  <option value="外商投资企业">外商投资企业</option>
                </select>
                <Show when={errors().companyType}>
                  <span style={{ color: "#f5222d", fontSize: "12px", marginTop: "4px" }}>
                    {errors().companyType}
                  </span>
                </Show>
              </div>
            </div>

            <div class="form-row">
              <div class="form-group">
                <label>
                  所属行业 <span class="required">*</span>
                </label>
                <select
                  value={formData().industry}
                  onChange={(e) => handleInputChange("industry", e.target.value)}
                >
                  <option value="">请选择所属行业</option>
                  <option value="信息技术">信息技术</option>
                  <option value="生物医药">生物医药</option>
                  <option value="新材料">新材料</option>
                  <option value="新能源">新能源</option>
                  <option value="高端装备制造">高端装备制造</option>
                  <option value="节能环保">节能环保</option>
                  <option value="金融服务">金融服务</option>
                  <option value="现代物流">现代物流</option>
                  <option value="文化创意">文化创意</option>
                  <option value="其他">其他</option>
                </select>
                <Show when={errors().industry}>
                  <span style={{ color: "#f5222d", fontSize: "12px", marginTop: "4px" }}>
                    {errors().industry}
                  </span>
                </Show>
              </div>
              <div class="form-group">
                <label>
                  注册资本 <span class="required">*</span>
                </label>
                <input
                  type="text"
                  value={formData().registeredCapital}
                  onChange={(e) => handleInputChange("registeredCapital", e.target.value)}
                  placeholder="请输入注册资本，如：100万元"
                />
                <Show when={errors().registeredCapital}>
                  <span style={{ color: "#f5222d", fontSize: "12px", marginTop: "4px" }}>
                    {errors().registeredCapital}
                  </span>
                </Show>
              </div>
            </div>

            <div class="form-row">
              <div class="form-group full">
                <label>
                  注册地址 <span class="required">*</span>
                </label>
                <input
                  type="text"
                  value={formData().registeredAddress}
                  onChange={(e) => handleInputChange("registeredAddress", e.target.value)}
                  placeholder="请输入注册地址"
                />
                <Show when={errors().registeredAddress}>
                  <span style={{ color: "#f5222d", fontSize: "12px", marginTop: "4px" }}>
                    {errors().registeredAddress}
                  </span>
                </Show>
              </div>
            </div>

            <h3 class="section-title" style={{ marginTop: "24px" }}>资质资料</h3>

            <div class="form-row">
              <div class="form-group">
                <label>营业执照编号</label>
                <input
                  type="text"
                  value={formData().businessLicense}
                  onChange={(e) => handleInputChange("businessLicense", e.target.value)}
                  placeholder="请输入营业执照编号"
                />
              </div>
              <div class="form-group">
                <label>法人身份证号</label>
                <input
                  type="text"
                  value={formData().idCard}
                  onChange={(e) => handleInputChange("idCard", e.target.value)}
                  placeholder="请输入法人身份证号"
                />
              </div>
            </div>

            <div class="form-row">
              <div class="form-group">
                <label>税务登记证号</label>
                <input
                  type="text"
                  value={formData().taxCertificate}
                  onChange={(e) => handleInputChange("taxCertificate", e.target.value)}
                  placeholder="请输入税务登记证号"
                />
              </div>
              <div class="form-group">
                <label>组织机构代码证号</label>
                <input
                  type="text"
                  value={formData().orgCode}
                  onChange={(e) => handleInputChange("orgCode", e.target.value)}
                  placeholder="请输入组织机构代码证号"
                />
              </div>
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn btn-default" onClick={handleClose}>
              取消
            </button>
            <button
              class="btn btn-primary"
              onClick={handleSubmit}
              disabled={submitting()}
            >
              {submitting() ? "提交中..." : "提交"}
            </button>
          </div>
        </div>
      </div>
    </Show>
  );
}
