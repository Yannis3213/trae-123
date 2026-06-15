import { useState } from "react";
import { addRisk, addFollowUp, saveConfirmation, addAuditNote } from "~/lib/api";
import type { BusinessConfirmation } from "~/lib/types";

type MatType = "risk" | "followup" | "confirmation" | "audit";

interface Props {
  type: MatType;
  taskId: string;
  taskVersion: number;
  existingBC: BusinessConfirmation | null;
  onClose: (r: { success: boolean; msg?: string }) => void;
}

const TITLES: Record<MatType, string> = {
  risk: "补正续费风险评估",
  followup: "补正客户跟进记录",
  confirmation: "补正商务确认信息",
  audit: "添加审计备注",
};

export default function MaterialFormDialogs({ type, taskId, taskVersion, existingBC, onClose }: Props) {
  const [loading, setLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const [riskLevel, setRiskLevel] = useState("中");
  const [riskDesc, setRiskDesc] = useState("");
  const [riskPlan, setRiskPlan] = useState("");

  const [fuContent, setFuContent] = useState("");
  const [fuFeedback, setFuFeedback] = useState("");
  const [fuNext, setFuNext] = useState("");

  const [bcConfirmed, setBcConfirmed] = useState(existingBC?.confirmed || false);
  const [bcTerms, setBcTerms] = useState(existingBC?.renewal_terms || "");
  const [bcDiscount, setBcDiscount] = useState(String((existingBC?.discount_rate || 0) * 100));
  const [bcRemarks, setBcRemarks] = useState(existingBC?.remarks || "");

  const [auditContent, setAuditContent] = useState("");

  const submit = async () => {
    setLoading(true);
    setLocalError(null);
    let r;
    try {
      if (type === "risk") {
        if (!riskDesc.trim() || !riskPlan.trim()) throw new Error("风险描述和应对方案必填");
        r = await addRisk(taskId, {
          risk_level: riskLevel,
          risk_description: riskDesc.trim(),
          mitigation_plan: riskPlan.trim(),
          version: taskVersion,
        });
      } else if (type === "followup") {
        if (!fuContent.trim() || !fuFeedback.trim() || !fuNext.trim()) throw new Error("跟进内容、客户反馈、下一步必填");
        r = await addFollowUp(taskId, {
          content: fuContent.trim(),
          customer_feedback: fuFeedback.trim(),
          next_step: fuNext.trim(),
          version: taskVersion,
        });
      } else if (type === "confirmation") {
        if (!bcTerms.trim()) throw new Error("续费条款必填");
        const dr = Number(bcDiscount) / 100;
        r = await saveConfirmation(taskId, {
          confirmed: bcConfirmed,
          renewal_terms: bcTerms.trim(),
          discount_rate: isNaN(dr) ? 0 : dr,
          remarks: bcRemarks.trim(),
          version: taskVersion,
        });
      } else {
        if (!auditContent.trim()) throw new Error("备注内容必填");
        r = await addAuditNote(taskId, { content: auditContent.trim(), version: taskVersion });
      }
      if (!r.success) {
        onClose({ success: false, msg: r.error || "提交失败" });
        return;
      }
      onClose({ success: true, msg: r.data || "保存成功" });
    } catch (e: any) {
      setLocalError(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-mask" onClick={() => !loading && onClose({ success: false })}>
      <div className={`modal ${type === "confirmation" ? "" : ""}`} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title">{TITLES[type]}</div>
          <button className="modal-close" onClick={() => onClose({ success: false })}>×</button>
        </div>
        <div className="modal-body">
          {type === "risk" && (
            <>
              <div className="form-row">
                <label>风险等级<span className="req">*</span></label>
                <select value={riskLevel} onChange={(e) => setRiskLevel(e.target.value)}>
                  <option value="高">高风险</option>
                  <option value="中">中风险</option>
                  <option value="低">低风险</option>
                </select>
              </div>
              <div className="form-row">
                <label>风险描述<span className="req">*</span></label>
                <textarea value={riskDesc} onChange={(e) => setRiskDesc(e.target.value)} placeholder="客户存在哪些风险点..." rows={3} />
              </div>
              <div className="form-row">
                <label>应对方案<span className="req">*</span></label>
                <textarea value={riskPlan} onChange={(e) => setRiskPlan(e.target.value)} placeholder="具体应对措施..." rows={3} />
              </div>
            </>
          )}

          {type === "followup" && (
            <>
              <div className="form-row">
                <label>本次沟通内容<span className="req">*</span></label>
                <textarea value={fuContent} onChange={(e) => setFuContent(e.target.value)} placeholder="本次沟通的详细内容..." rows={3} />
              </div>
              <div className="form-row">
                <label>客户反馈<span className="req">*</span></label>
                <textarea value={fuFeedback} onChange={(e) => setFuFeedback(e.target.value)} placeholder="客户反馈、态度和反馈..." rows={3} />
              </div>
              <div className="form-row">
                <label>下一步动作<span className="req">*</span></label>
                <textarea value={fuNext} onChange={(e) => setFuNext(e.target.value)} placeholder="后续跟进计划和节点..." rows={2} />
              </div>
            </>
          )}

          {type === "confirmation" && (
            <>
              <div className="form-row">
                <label>
                  <input
                    type="checkbox"
                    checked={bcConfirmed}
                    onChange={(e) => setBcConfirmed(e.target.checked)}
                    style={{ marginRight: 6 }}
                  />
                  商务条款已确认（客户方已签字/盖章确认续费条款）
                </label>
              </div>
              <div className="form-row">
                <label>续费条款<span className="req">*</span></label>
                <textarea value={bcTerms} onChange={(e) => setBcTerms(e.target.value)} placeholder="如：续约3年，年服务费XXX元..." rows={3} />
              </div>
              <div className="form-grid">
                <div className="form-row">
                  <label>折扣率(%)</label>
                  <input type="number" min="0" max="100" value={bcDiscount} onChange={(e) => setBcDiscount(e.target.value)} />
                </div>
              </div>
              <div className="form-row">
                <label>备注</label>
                <textarea value={bcRemarks} onChange={(e) => setBcRemarks(e.target.value)} rows={2} />
              </div>
            </>
          )}

          {type === "audit" && (
            <div className="form-row">
              <label>备注内容<span className="req">*</span></label>
              <textarea
                value={auditContent}
                onChange={(e) => setAuditContent(e.target.value)}
                placeholder="请输入备注内容..."
                rows={5}
              />
            </div>
          )}

          {localError && <div className="alert alert-error">{localError}</div>}
        </div>
        <div className="modal-footer">
          <button className="btn btn-secondary" onClick={() => onClose({ success: false })} disabled={loading}>取消</button>
          <button className="btn btn-primary" onClick={submit} disabled={loading}>
            {loading ? "保存中..." : "保存"}
          </button>
        </div>
      </div>
    </div>
  );
}
