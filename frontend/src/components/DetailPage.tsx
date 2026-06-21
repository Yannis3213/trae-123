import React, { useState, useEffect } from 'react';
import {
  request,
  STATUS_LABELS,
  STATUS_COLORS,
  PRIORITY_LABELS,
  PRIORITY_COLORS,
  BUSINESS_LINE_LABELS,
  BUSINESS_LINE_COLORS,
  ROLE_LABELS
} from '../utils/api';

interface AvailableAction {
  key: string;
  label: string;
  next_status: string;
  next_status_text: string;
}

interface SupplementaryRecord {
  id: number;
  form_id: number;
  field_name: string;
  original_value: string;
  supplementary_value: string;
  operator_id: number;
  operator_name: string;
  operator_role: string;
  remark: string;
  created_at: string;
}

interface OperationLog {
  id: number;
  form_id: number;
  operator_id: number;
  operator_name: string;
  operator_role: string;
  action: string;
  action_detail: string;
  from_status: string;
  to_status: string;
  created_at: string;
}

interface FormDetail {
  id: number;
  form_no: string;
  patient_name: string;
  patient_gender: string;
  patient_age: number;
  patient_id_no: string;
  patient_bed_no: string;
  from_department: string;
  to_department: string;
  consultation_type: string;
  priority: string;
  priority_text: string;
  deadline: string;
  chief_complaint: string;
  present_illness: string;
  past_history: string;
  examination: string;
  diagnosis: string;
  consultation_purpose: string;
  requester_id: number;
  requester_name: string;
  schedule_date: string;
  schedule_doctor: string;
  schedule_place: string;
  result_conclusion: string;
  result_opinion: string;
  result_doctor: string;
  result_date: string;
  status: string;
  status_text: string;
  business_line: string;
  business_line_text: string;
  current_handler: string;
  current_handler_name: string;
  exception_reason: string;
  evidence_files: string[];
  created_at: string;
  updated_at: string;
  supplementary_records: SupplementaryRecord[];
  operation_logs: OperationLog[];
  available_actions: AvailableAction[];
}

interface DetailPageProps {
  formId: number;
  user: any;
  onBack: () => void;
}

const FIELD_LABELS: Record<string, string> = {
  schedule_date: '会诊排班时间',
  schedule_doctor: '会诊执行医生',
  schedule_place: '会诊地点',
  result_conclusion: '会诊结论',
  result_opinion: '会诊意见建议',
  result_doctor: '会诊医师签字',
  result_date: '会诊日期',
  exception_reason: '异常原因说明'
};

export default function DetailPage({ formId, user, onBack }: DetailPageProps) {
  const [form, setForm] = useState<FormDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'info' | 'supplementary' | 'logs'>('info');

  const [editMode, setEditMode] = useState(false);
  const [editData, setEditData] = useState<Record<string, string>>({});
  const [remark, setRemark] = useState('');
  const [toast, setToast] = useState('');

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const fetchDetail = async () => {
    setLoading(true);
    try {
      const data = await request<any>(`/api/consultation/detail/${formId}`);
      setForm(data);
      setEditData({
        schedule_date: data.schedule_date || '',
        schedule_doctor: data.schedule_doctor || '',
        schedule_place: data.schedule_place || '',
        result_conclusion: data.result_conclusion || '',
        result_opinion: data.result_opinion || '',
        result_doctor: data.result_doctor || '',
        result_date: data.result_date || '',
        exception_reason: data.exception_reason || ''
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDetail();
  }, [formId]);

  const getSupplementary = (fieldName: string): SupplementaryRecord | undefined => {
    return form?.supplementary_records.find(r => r.field_name === fieldName);
  };

  const canEdit = (): boolean => {
    if (!form) return false;
    if (form.status === 'passed') return false;
    if (form.status === 'rejected') return false;
    if (user.role === 'dept_secretary') return false;
    if (user.role === 'qc_doctor') {
      return (form.status === 'pending' || form.status === 'accepted') && form.current_handler === 'qc_doctor';
    }
    if (user.role === 'medical_director') {
      return (form.status === 'verified' || (form.status === 'accepted' && form.current_handler === 'medical_director'));
    }
    return false;
  };

  const handleEdit = () => {
    if (!canEdit()) {
      alert('当前角色或状态下不允许编辑：已归档/已驳回/科室秘书身份不可补录');
      return;
    }
    setEditMode(true);
  };

  const handleSaveEdit = async () => {
    try {
      const res = await request(`/api/consultation/edit/${formId}`, {
        method: 'POST',
        body: editData
      });
      showToast(`保存成功，共更新 ${res.changed_count || 0} 个字段`);
      setEditMode(false);
      fetchDetail();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleStatusAction = async (action: AvailableAction) => {
    const confirmText = `确定对【${form?.form_no}】执行「${action.label}」操作吗？\n\n状态将从「${form?.status_text}」变为「${action.next_status_text}」`;
    if (!confirm(confirmText)) return;
    try {
      await request(`/api/consultation/status/${formId}`, {
        method: 'POST',
        body: { action: action.key, remark }
      });
      setRemark('');
      showToast(`操作成功：${action.label}`);
      fetchDetail();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const getHandlerDisplay = () => {
    if (!form) return null;
    if (form.status === 'passed') {
      return { label: '归档人', value: form.current_handler_name || '系统', color: '#5856d6' };
    }
    if (form.current_handler_name) {
      const isDirectorHandling = form.current_handler === 'medical_director';
      return {
        label: isDirectorHandling ? '主任处理中' : '当前处理人',
        value: `${form.current_handler_name}（${ROLE_LABELS[form.current_handler] || form.current_handler}）`,
        color: isDirectorHandling ? '#5856d6' : '#007aff'
      };
    }
    if (form.current_handler) {
      return {
        label: '等待角色',
        value: ROLE_LABELS[form.current_handler] || form.current_handler,
        color: '#ff9500'
      };
    }
    return { label: '流程状态', value: '流程已完成', color: '#34c759' };
  };

  if (loading) {
    return <div style={{ padding: '40px', textAlign: 'center' }}>加载中...</div>;
  }
  if (!form) {
    return (
      <div style={{ padding: '40px', textAlign: 'center' }}>
        <p>无权访问该单据或单据不存在</p>
        <button onClick={onBack} style={{ marginTop: '20px', padding: '8px 20px' }}>返回列表</button>
      </div>
    );
  }

  const handlerInfo = getHandlerDisplay();

  return (
    <div style={styles.page}>
      <header style={styles.header}>
        <div style={styles.headerLeft}>
          <button onClick={onBack} style={styles.backBtn}>← 返回列表</button>
          <div>
            <div style={styles.formNo}>会诊申请单 · {form.form_no}</div>
            <div style={styles.headerSub}>
              患者：{form.patient_name} · {form.from_department} → {form.to_department}
            </div>
          </div>
        </div>
        <div style={styles.headerRight}>
          {(() => {
            const isDirectorAccepted = form.status === 'accepted' && form.current_handler === 'medical_director';
            const displayStatus = isDirectorAccepted ? '主任处理中' : (form.status_text || STATUS_LABELS[form.status]);
            const displayColor = isDirectorAccepted ? '#5856d6' : STATUS_COLORS[form.status];
            return (
              <span style={{ ...styles.statusBadge, background: displayColor }}>
                {displayStatus}
              </span>
            );
          })()}
          <span style={{ ...styles.businessBadge, background: BUSINESS_LINE_COLORS[form.business_line] }}>
            {form.business_line_text || BUSINESS_LINE_LABELS[form.business_line]}
          </span>
          <span style={{ ...styles.priorityBadge, background: PRIORITY_COLORS[form.priority] }}>
            {form.priority_text || PRIORITY_LABELS[form.priority]}
          </span>
          {handlerInfo && (
            <span style={{
              ...styles.handlerBadge,
              borderLeft: `3px solid ${handlerInfo.color}`
            }} title={handlerInfo.label}>
              <b style={{ color: handlerInfo.color }}>{handlerInfo.label}：</b>
              {handlerInfo.value}
            </span>
          )}
        </div>
      </header>

      <div style={styles.body}>
        {/* Business Line Process */}
        <div style={styles.processBar}>
          {[
            { key: 'registration', label: '会诊申请单登记', targetStatus: ['pending', 'accepted'] },
            { key: 'verification', label: '过程核验', targetStatus: ['accepted', 'verified'] },
            { key: 'archiving', label: '复核归档', targetStatus: ['verified', 'passed'] }
          ].map((line, idx) => {
            const isActive = form.business_line === line.key;
            const isDone =
              (form.business_line === 'verification' && idx === 0) ||
              (form.business_line === 'archiving' && idx <= 1) ||
              form.status === 'passed';
            return (
              <React.Fragment key={line.key}>
                <div style={{
                  ...styles.processNode,
                  ...(isActive ? styles.processActive : {}),
                  ...(isDone ? styles.processDone : {})
                }}>
                  <div style={{
                    ...styles.processIcon,
                    ...(isActive ? { background: '#0066cc', color: '#fff' } : {}),
                    ...(isDone ? { background: '#34c759', color: '#fff' } : {})
                  }}>
                    {isDone ? '✓' : idx + 1}
                  </div>
                  <div style={styles.processLabel}>{line.label}</div>
                </div>
                {idx < 2 && (
                  <div style={{
                    ...styles.processLine,
                    ...(isDone ? styles.processLineDone : {})
                  }} />
                )}
              </React.Fragment>
            );
          })}
        </div>

        {/* Role Notice Box */}
        <div style={styles.roleNotice}>
          <span style={styles.roleNoticeIcon}>ℹ️</span>
          <span>当前以<b style={{ color: '#0066cc' }}>{ROLE_LABELS[user.role]}</b>身份办理：</span>
          {form.available_actions.length > 0 ? (
            <span>可执行操作 →
              {form.available_actions.map(a => (
                <b key={a.key} style={{ color: '#0066cc', margin: '0 4px' }}>「{a.label}」</b>
              ))}
            </span>
          ) : (
            <span style={{ color: '#ff9500' }}>此单据当前无您可执行的操作（{form.status === 'accepted' && form.current_handler !== user.role ? '由其他角色处理中' : '已完成或无权限'}）</span>
          )}
          <span style={{ marginLeft: 'auto', color: '#888', fontSize: '12px' }}>
            最后更新：{form.updated_at?.substring(0, 19)}
          </span>
        </div>

        {/* Tabs */}
        <div style={styles.tabs}>
          <button onClick={() => setActiveTab('info')} style={{ ...styles.tab, ...(activeTab === 'info' ? styles.tabActive : {}) }}>
            📄 单据详情
          </button>
          <button onClick={() => setActiveTab('supplementary')} style={{ ...styles.tab, ...(activeTab === 'supplementary' ? styles.tabActive : {}) }}>
            ✏️ 补录/修改记录
            {form.supplementary_records.length > 0 && (
              <span style={styles.tabBadge}>{form.supplementary_records.length}</span>
            )}
          </button>
          <button onClick={() => setActiveTab('logs')} style={{ ...styles.tab, ...(activeTab === 'logs' ? styles.tabActive : {}) }}>
            📜 操作记录
            <span style={styles.tabBadge}>{form.operation_logs.length}</span>
          </button>
        </div>

        {activeTab === 'info' && (
          <div style={styles.content}>
            <SectionCard title="患者基本信息" icon="👤">
              <div style={styles.fieldGrid}>
                <Field label="患者姓名" value={form.patient_name} />
                <Field label="性别" value={form.patient_gender || '-'} />
                <Field label="年龄" value={form.patient_age ? `${form.patient_age} 岁` : '-'} />
                <Field label="身份证号" value={form.patient_id_no || '-'} />
                <Field label="床号" value={form.patient_bed_no || '-'} />
                <Field label="申请科室" value={form.from_department} highlight />
              </div>
            </SectionCard>

            <SectionCard title="会诊申请（登记区 · 原记录只读）" icon="📝">
              <div style={styles.fieldGrid}>
                <Field label="会诊科室" value={form.to_department} highlight />
                <Field label="会诊类型" value={form.consultation_type} />
                <Field label="优先级" value={form.priority_text || PRIORITY_LABELS[form.priority]} />
                <Field label="截止时间" value={form.deadline || '-'} />
                <Field label="申请人" value={form.requester_name} />
                <Field label="申请时间" value={form.created_at?.substring(0, 16)} />
              </div>
              <Field label="主诉" value={form.chief_complaint || '-'} full textareaStyle />
              <Field label="现病史" value={form.present_illness || '-'} full textareaStyle />
              <div style={styles.fieldGrid}>
                <Field label="既往史" value={form.past_history || '-'} textareaStyle />
                <Field label="查体" value={form.examination || '-'} textareaStyle />
              </div>
              <Field label="初步诊断" value={form.diagnosis || '-'} full />
              <Field label="会诊目的" value={form.consultation_purpose} full highlight />
            </SectionCard>

            <SectionCard
              title="科室排班（可编辑/核验区）"
              icon="📅"
              editable={canEdit() && !editMode}
              onEdit={handleEdit}
              editing={editMode}
            >
              <div style={styles.fieldGrid}>
                <ComparableField
                  label="会诊排班时间"
                  original={form.schedule_date}
                  supplementary={getSupplementary('schedule_date')}
                  editing={editMode}
                  editValue={editData.schedule_date}
                  onEditChange={v => setEditData(s => ({ ...s, schedule_date: v }))}
                  inputType="datetime-local"
                />
                <ComparableField
                  label="会诊执行医生"
                  original={form.schedule_doctor}
                  supplementary={getSupplementary('schedule_doctor')}
                  editing={editMode}
                  editValue={editData.schedule_doctor}
                  onEditChange={v => setEditData(s => ({ ...s, schedule_doctor: v }))}
                />
                <ComparableField
                  label="会诊地点"
                  original={form.schedule_place}
                  supplementary={getSupplementary('schedule_place')}
                  editing={editMode}
                  editValue={editData.schedule_place}
                  onEditChange={v => setEditData(s => ({ ...s, schedule_place: v }))}
                />
              </div>
            </SectionCard>

            <SectionCard
              title="结果反馈（可编辑/核验区）"
              icon="📋"
              editable={canEdit() && !editMode}
              onEdit={handleEdit}
              editing={editMode}
            >
              <div style={styles.fieldGrid}>
                <ComparableField
                  label="会诊医师签字"
                  original={form.result_doctor}
                  supplementary={getSupplementary('result_doctor')}
                  editing={editMode}
                  editValue={editData.result_doctor}
                  onEditChange={v => setEditData(s => ({ ...s, result_doctor: v }))}
                />
                <ComparableField
                  label="会诊日期"
                  original={form.result_date}
                  supplementary={getSupplementary('result_date')}
                  editing={editMode}
                  editValue={editData.result_date}
                  onEditChange={v => setEditData(s => ({ ...s, result_date: v }))}
                  inputType="date"
                />
              </div>
              <ComparableField
                label="会诊结论"
                original={form.result_conclusion}
                supplementary={getSupplementary('result_conclusion')}
                editing={editMode}
                editValue={editData.result_conclusion}
                onEditChange={v => setEditData(s => ({ ...s, result_conclusion: v }))}
                full
                textareaStyle
              />
              <ComparableField
                label="会诊意见建议"
                original={form.result_opinion}
                supplementary={getSupplementary('result_opinion')}
                editing={editMode}
                editValue={editData.result_opinion}
                onEditChange={v => setEditData(s => ({ ...s, result_opinion: v }))}
                full
                textareaStyle
              />
            </SectionCard>

            <SectionCard
              title="异常原因与证据文件（可编辑/核验区）"
              icon="⚠️"
              editable={canEdit() && !editMode}
              onEdit={handleEdit}
              editing={editMode}
            >
              <ComparableField
                label="异常原因说明"
                original={form.exception_reason}
                supplementary={getSupplementary('exception_reason')}
                editing={editMode}
                editValue={editData.exception_reason}
                onEditChange={v => setEditData(s => ({ ...s, exception_reason: v }))}
                full
                textareaStyle
              />
              <div style={styles.field}>
                <label style={styles.fieldLabel}>证据文件</label>
                <div style={styles.evidenceList}>
                  {form.evidence_files.length === 0 ? (
                    <span style={styles.emptyText}>暂无证据文件</span>
                  ) : (
                    form.evidence_files.map((file, i) => (
                      <div key={i} style={styles.evidenceItem}>
                        📎 {file}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </SectionCard>

            {editMode && (
              <div style={styles.editActions}>
                <div style={{ fontSize: '13px', color: '#8c6d1f' }}>
                  💡 提示：保存后不会覆盖原记录，原值会自动归档到「补录/修改记录」标签页
                </div>
                <div>
                  <button onClick={() => setEditMode(false)} style={styles.cancelBtn}>取消</button>
                  <button onClick={handleSaveEdit} style={styles.saveBtn}>保存补录（保留原值）</button>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'supplementary' && (
          <div style={styles.content}>
            <SectionCard title="补录/修改记录（原值不被覆盖，并列展示可追溯）" icon="📝">
              {form.supplementary_records.length === 0 ? (
                <div style={styles.emptyText}>暂无补录/修改记录</div>
              ) : (
                <div style={styles.suppList}>
                  {form.supplementary_records.map(r => (
                    <div key={r.id} style={styles.suppItem}>
                      <div style={styles.suppHeader}>
                        <span style={styles.suppField}>
                          {FIELD_LABELS[r.field_name] || r.field_name}
                        </span>
                        <span style={styles.suppOperator}>
                          操作人：{r.operator_name}
                          （{ROLE_LABELS[r.operator_role] || r.operator_role}）
                        </span>
                        <span style={styles.suppTime}>{r.created_at?.substring(0, 19)}</span>
                      </div>
                      <div style={styles.suppCompare}>
                        <div style={styles.suppOriginal}>
                          <div style={styles.suppLabel}>原记录</div>
                          <div style={styles.suppValueOriginal}>
                            {r.original_value || '（空）'}
                          </div>
                        </div>
                        <div style={styles.suppArrow}>→</div>
                        <div style={styles.suppSupplementary}>
                          <div style={styles.suppLabel}>补录/修改后（当前展示）</div>
                          <div style={styles.suppValueNew}>
                            {r.supplementary_value || '（空）'}
                          </div>
                        </div>
                      </div>
                      {r.remark && <div style={styles.suppRemark}>备注：{r.remark}</div>}
                    </div>
                  ))}
                </div>
              )}
            </SectionCard>
          </div>
        )}

        {activeTab === 'logs' && (
          <div style={styles.content}>
            <SectionCard title="操作记录（完整审计，用于历史追溯）" icon="📜">
              <div style={styles.timeline}>
                {form.operation_logs.map(log => (
                  <div key={log.id} style={styles.timelineItem}>
                    <div style={{
                      ...styles.timelineDot,
                      ...(log.from_status !== log.to_status ? styles.timelineDotStatus : {})
                    }} />
                    <div style={styles.timelineContent}>
                      <div style={styles.timelineHeader}>
                        <span style={styles.timelineAction}>{log.action}</span>
                        <span style={styles.timelineOperator}>
                          {log.operator_name}
                          （{ROLE_LABELS[log.operator_role] || log.operator_role}）
                        </span>
                        <span style={styles.timelineTime}>{log.created_at?.substring(0, 19)}</span>
                      </div>
                      {log.action_detail && <div style={styles.timelineDetail}>{log.action_detail}</div>}
                      {log.from_status && log.to_status && log.from_status !== log.to_status && (
                        <div style={styles.timelineStatus}>
                          状态流转：
                          <span style={styles.statusFrom}>{STATUS_LABELS[log.from_status] || log.from_status}</span>
                          <span style={styles.statusArrow}> → </span>
                          <span style={{
                            ...styles.statusTo,
                            color: STATUS_COLORS[log.to_status] || '#333'
                          }}>
                            {STATUS_LABELS[log.to_status] || log.to_status}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </SectionCard>
          </div>
        )}

        {/* Action Bar */}
        {form.available_actions.length > 0 && (
          <div style={styles.actionBar}>
            <div style={styles.actionBarLeft}>
              <span style={{ fontSize: '13px', color: '#666' }}>
                操作备注（可选，会写入操作审计记录）：
              </span>
              <input
                type="text"
                value={remark}
                onChange={e => setRemark(e.target.value)}
                placeholder="请输入操作备注"
                style={styles.remarkInput}
              />
            </div>
            <div style={styles.actionBarRight}>
              {form.available_actions.map(a => (
                <button
                  key={a.key}
                  onClick={() => handleStatusAction(a)}
                  style={{
                    ...styles.actionBtn,
                    background:
                      a.key === 'verify_pass' ? '#34c759' :
                      a.key === 'archive_pass' ? '#5856d6' : '#007aff',
                    color: '#fff'
                  }}
                >
                  {a.label} → {a.next_status_text}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {toast && <div style={styles.toast}>{toast}</div>}
    </div>
  );
}

function SectionCard({
  title, icon, children, editable, onEdit, editing
}: {
  title: string;
  icon: string;
  children: React.ReactNode;
  editable?: boolean;
  onEdit?: () => void;
  editing?: boolean;
}) {
  return (
    <div style={{
      ...styles.sectionCard,
      ...(editing ? styles.sectionCardEditing : {}),
      ...(editable ? styles.sectionCardEditable : {})
    }}>
      <div style={styles.sectionHeader}>
        <div style={styles.sectionTitle}>
          <span style={styles.sectionIcon}>{icon}</span>
          {title}
        </div>
        {editable && (
          <button onClick={onEdit} style={styles.editBtn}>✎ 编辑补录</button>
        )}
      </div>
      <div style={styles.sectionBody}>{children}</div>
    </div>
  );
}

function Field({
  label, value, full = false, highlight = false, textareaStyle = false
}: {
  label: string; value: string; full?: boolean; highlight?: boolean; textareaStyle?: boolean;
}) {
  return (
    <div style={{ ...styles.field, ...(full ? styles.fieldFull : {}) }}>
      <label style={styles.fieldLabel}>{label}</label>
      <div style={{
        ...styles.fieldValue,
        ...(highlight ? styles.fieldValueHighlight : {}),
        ...(textareaStyle ? styles.fieldValueTextarea : {})
      }}>
        {value}
      </div>
    </div>
  );
}

function ComparableField({
  label, original, supplementary, editing, editValue, onEditChange,
  full = false, textareaStyle = false, inputType = 'text'
}: {
  label: string;
  original: string;
  supplementary?: SupplementaryRecord;
  editing: boolean;
  editValue: string;
  onEditChange: (v: string) => void;
  full?: boolean;
  textareaStyle?: boolean;
  inputType?: string;
}) {
  const hasSupp = !!supplementary;
  return (
    <div style={{ ...styles.field, ...(full ? styles.fieldFull : {}) }}>
      <label style={styles.fieldLabel}>
        {label}
        {hasSupp && <span style={styles.suppBadge}>已补录</span>}
        {editing && <span style={styles.editingBadge}>编辑中</span>}
      </label>
      {editing ? (
        textareaStyle ? (
          <textarea
            value={editValue}
            onChange={e => onEditChange(e.target.value)}
            style={{ ...styles.fieldEdit, minHeight: '70px', resize: 'vertical' }}
          />
        ) : (
          <input
            type={inputType}
            value={editValue}
            onChange={e => onEditChange(e.target.value)}
            style={styles.fieldEdit}
          />
        )
      ) : (
        <div style={styles.compareWrap}>
          <div style={styles.compareOriginal}>
            <div style={styles.compareLabel}>原记录</div>
            <div style={{
              ...styles.fieldValue,
              ...(textareaStyle ? styles.fieldValueTextarea : {}),
              ...(hasSupp ? styles.fieldValueStrikethrough : {})
            }}>
              {original || '-'}
            </div>
          </div>
          {hasSupp && (
            <>
              <div style={styles.compareArrow}>→</div>
              <div style={styles.compareNew}>
                <div style={styles.compareLabelNew}>补录后展示（审计保留原值）</div>
                <div style={{
                  ...styles.fieldValue,
                  ...styles.fieldValueHighlight,
                  ...(textareaStyle ? styles.fieldValueTextarea : {})
                }}>
                  {supplementary!.supplementary_value || '-'}
                </div>
                <div style={styles.compareMeta}>
                  {supplementary!.operator_name} · {supplementary!.created_at?.substring(0, 16)}
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: { minHeight: '100vh', background: '#f0f2f5', paddingBottom: '120px' },
  header: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    padding: '14px 28px', background: '#fff',
    boxShadow: '0 1px 4px rgba(0,0,0,0.06)',
    position: 'sticky', top: 0, zIndex: 100, flexWrap: 'wrap', gap: '12px'
  },
  headerLeft: { display: 'flex', alignItems: 'center', gap: '14px' },
  backBtn: {
    padding: '8px 16px', border: '1px solid #dcdfe6',
    borderRadius: '6px', background: '#fff', fontSize: '13px', cursor: 'pointer'
  },
  formNo: { fontSize: '17px', fontWeight: 600, color: '#1a1a1a' },
  headerSub: { fontSize: '12px', color: '#888', marginTop: '2px' },
  headerRight: {
    display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap'
  },
  statusBadge: {
    padding: '5px 14px', borderRadius: '4px', color: '#fff',
    fontSize: '13px', fontWeight: 500
  },
  businessBadge: {
    padding: '5px 14px', borderRadius: '4px', color: '#fff',
    fontSize: '13px', fontWeight: 500
  },
  priorityBadge: {
    padding: '5px 14px', borderRadius: '12px', color: '#fff',
    fontSize: '13px', fontWeight: 500
  },
  handlerBadge: {
    padding: '5px 12px 5px 10px', background: '#fafbfc',
    borderRadius: '4px', fontSize: '12px', color: '#333',
    border: '1px solid #ebeef5'
  },
  body: { padding: '20px 28px', maxWidth: '1400px', margin: '0 auto' },
  processBar: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    background: '#fff', borderRadius: '10px', padding: '20px 40px',
    marginBottom: '14px', boxShadow: '0 1px 4px rgba(0,0,0,0.04)'
  },
  processNode: {
    display: 'flex', flexDirection: 'column',
    alignItems: 'center', gap: '6px', flex: 1
  },
  processActive: {},
  processDone: {},
  processIcon: {
    width: '44px', height: '44px', borderRadius: '50%',
    background: '#e4e7ed', color: '#909399',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontSize: '18px', fontWeight: 600, transition: 'all 0.2s'
  },
  processLabel: { fontSize: '13px', color: '#666' },
  processLine: {
    flex: 1, height: '3px', background: '#e4e7ed', marginBottom: '24px'
  },
  processLineDone: { background: '#34c759' },
  roleNotice: {
    display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap',
    padding: '10px 16px', background: '#ecf5ff', borderRadius: '8px',
    border: '1px solid #b3d8ff', fontSize: '13px', color: '#333',
    marginBottom: '14px'
  },
  roleNoticeIcon: { fontSize: '15px' },
  tabs: {
    display: 'flex', gap: '4px', background: '#fff',
    borderRadius: '10px 10px 0 0', padding: '0 10px',
    borderBottom: '1px solid #f0f0f0', marginBottom: '-1px'
  },
  tab: {
    padding: '14px 20px', background: 'none', border: 'none',
    fontSize: '14px', color: '#666', cursor: 'pointer',
    borderBottom: '3px solid transparent',
    display: 'flex', alignItems: 'center', gap: '6px'
  },
  tabActive: { color: '#0066cc', borderBottomColor: '#0066cc', fontWeight: 500 },
  tabBadge: {
    padding: '1px 8px', background: '#f0f0f0', borderRadius: '10px',
    fontSize: '11px', color: '#666'
  },
  content: {
    background: '#fff', borderRadius: '0 0 10px 10px',
    padding: '20px', boxShadow: '0 1px 4px rgba(0,0,0,0.04)'
  },
  sectionCard: {
    marginBottom: '18px',
    border: '1px solid #ebeef5',
    borderRadius: '8px',
    overflow: 'hidden'
  },
  sectionCardEditing: {
    borderColor: '#0066cc',
    boxShadow: '0 0 0 2px rgba(0, 102, 204, 0.1)'
  },
  sectionCardEditable: {
    borderStyle: 'dashed'
  },
  sectionHeader: {
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
    padding: '12px 16px', background: '#fafbfc',
    borderBottom: '1px solid #ebeef5'
  },
  sectionTitle: {
    fontSize: '14px', fontWeight: 600, color: '#1a1a1a',
    display: 'flex', alignItems: 'center', gap: '6px'
  },
  sectionIcon: { fontSize: '16px' },
  editBtn: {
    padding: '5px 14px', background: '#ecf5ff', color: '#0066cc',
    border: 'none', borderRadius: '4px', fontSize: '12px', cursor: 'pointer'
  },
  sectionBody: { padding: '16px' },
  fieldGrid: {
    display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)',
    gap: '14px', marginBottom: '14px'
  },
  field: { marginBottom: '12px' },
  fieldFull: { gridColumn: '1 / -1' },
  fieldLabel: {
    display: 'block', fontSize: '12px', color: '#666', marginBottom: '4px'
  },
  fieldValue: {
    padding: '8px 12px', background: '#fafbfc',
    borderRadius: '6px', fontSize: '13px', color: '#333',
    minHeight: '34px', lineHeight: 1.6
  },
  fieldValueHighlight: {
    background: '#f0f7ff', color: '#0066cc', fontWeight: 500
  },
  fieldValueTextarea: {
    minHeight: '60px', whiteSpace: 'pre-wrap'
  },
  fieldValueStrikethrough: {
    textDecoration: 'line-through', color: '#999'
  },
  fieldEdit: {
    width: '100%', padding: '8px 12px',
    border: '1px solid #0066cc',
    borderRadius: '6px', fontSize: '13px', outline: 'none'
  },
  compareWrap: {
    display: 'flex', gap: '12px', alignItems: 'stretch', flexWrap: 'wrap'
  },
  compareOriginal: { flex: 1, minWidth: '200px' },
  compareNew: { flex: 1, minWidth: '200px' },
  compareLabel: { fontSize: '11px', color: '#999', marginBottom: '4px' },
  compareLabelNew: {
    fontSize: '11px', color: '#0066cc', marginBottom: '4px', fontWeight: 500
  },
  compareArrow: {
    display: 'flex', alignItems: 'center', color: '#34c759',
    fontSize: '18px', fontWeight: 700, padding: '0 4px'
  },
  compareMeta: {
    fontSize: '11px', color: '#999', marginTop: '4px'
  },
  suppBadge: {
    marginLeft: '6px', padding: '1px 6px',
    background: '#fff4e5', color: '#ff9500',
    borderRadius: '4px', fontSize: '11px'
  },
  editingBadge: {
    marginLeft: '6px', padding: '1px 6px',
    background: '#e6f0ff', color: '#0066cc',
    borderRadius: '4px', fontSize: '11px', fontWeight: 500
  },
  evidenceList: {
    display: 'flex', flexWrap: 'wrap', gap: '8px',
    padding: '8px 12px', background: '#fafbfc', borderRadius: '6px'
  },
  evidenceItem: {
    padding: '6px 12px', background: '#ecf5ff', color: '#0066cc',
    borderRadius: '4px', fontSize: '12px'
  },
  emptyText: { fontSize: '13px', color: '#999' },
  suppList: { display: 'flex', flexDirection: 'column', gap: '12px' },
  suppItem: {
    padding: '14px', background: '#fafbfc', borderRadius: '8px',
    border: '1px solid #ebeef5'
  },
  suppHeader: {
    display: 'flex', alignItems: 'center', gap: '12px',
    marginBottom: '10px', flexWrap: 'wrap'
  },
  suppField: {
    fontSize: '14px', fontWeight: 600, color: '#1a1a1a'
  },
  suppOperator: { fontSize: '12px', color: '#0066cc' },
  suppTime: { fontSize: '12px', color: '#999' },
  suppCompare: {
    display: 'flex', gap: '12px',
    alignItems: 'flex-start', flexWrap: 'wrap'
  },
  suppOriginal: { flex: 1, minWidth: '180px' },
  suppSupplementary: { flex: 1, minWidth: '180px' },
  suppLabel: { fontSize: '11px', color: '#666', marginBottom: '4px' },
  suppValueOriginal: {
    padding: '8px 12px', background: '#fff', borderRadius: '4px',
    fontSize: '13px', color: '#999',
    textDecoration: 'line-through', border: '1px solid #ebeef5'
  },
  suppValueNew: {
    padding: '8px 12px', background: '#f0f7ff',
    borderRadius: '4px', fontSize: '13px', color: '#0066cc',
    fontWeight: 500, border: '1px solid #b3d8ff'
  },
  suppArrow: {
    display: 'flex', alignItems: 'center',
    color: '#34c759', fontSize: '18px', fontWeight: 700, padding: '20px 4px'
  },
  suppRemark: {
    marginTop: '8px', padding: '8px 12px', background: '#fff7e6',
    borderRadius: '4px', fontSize: '12px', color: '#8c6d1f'
  },
  timeline: { position: 'relative', paddingLeft: '20px' },
  timelineItem: { position: 'relative', paddingBottom: '20px' },
  timelineDot: {
    position: 'absolute', left: '-20px', top: '6px',
    width: '10px', height: '10px', borderRadius: '50%',
    background: '#0066cc', border: '2px solid #fff',
    boxShadow: '0 0 0 2px #0066cc33'
  },
  timelineDotStatus: {
    background: '#ff9500', boxShadow: '0 0 0 2px #ff950033'
  },
  timelineContent: {
    padding: '12px 14px', background: '#fafbfc',
    borderRadius: '8px', border: '1px solid #ebeef5'
  },
  timelineHeader: {
    display: 'flex', alignItems: 'center', gap: '12px',
    marginBottom: '6px', flexWrap: 'wrap'
  },
  timelineAction: {
    fontSize: '14px', fontWeight: 600, color: '#1a1a1a'
  },
  timelineOperator: { fontSize: '12px', color: '#0066cc' },
  timelineTime: { fontSize: '12px', color: '#999' },
  timelineDetail: {
    fontSize: '13px', color: '#666', marginTop: '4px',
    whiteSpace: 'pre-wrap'
  },
  timelineStatus: {
    marginTop: '6px', fontSize: '12px', color: '#666',
    padding: '4px 8px', background: '#fff4e5',
    borderRadius: '4px', display: 'inline-block'
  },
  statusFrom: {},
  statusArrow: {},
  statusTo: { fontWeight: 500 },
  editActions: {
    display: 'flex', justifyContent: 'space-between',
    alignItems: 'center', flexWrap: 'wrap', gap: '10px',
    marginTop: '10px', padding: '14px',
    background: '#fffbe6', borderRadius: '8px',
    border: '1px solid #ffe58f'
  },
  cancelBtn: {
    padding: '8px 20px', border: '1px solid #dcdfe6',
    borderRadius: '6px', background: '#fff', fontSize: '13px', cursor: 'pointer'
  },
  saveBtn: {
    padding: '8px 20px', border: 'none',
    borderRadius: '6px', background: '#0066cc',
    color: '#fff', fontSize: '13px', cursor: 'pointer'
  },
  actionBar: {
    position: 'fixed', bottom: 0, left: 0, right: 0,
    display: 'flex', justifyContent: 'space-between',
    alignItems: 'center', padding: '14px 28px', background: '#fff',
    boxShadow: '0 -2px 12px rgba(0,0,0,0.08)', zIndex: 200,
    gap: '16px', flexWrap: 'wrap'
  },
  actionBarLeft: {
    display: 'flex', alignItems: 'center', gap: '10px', flex: 1, flexWrap: 'wrap'
  },
  remarkInput: {
    flex: 1, maxWidth: '400px', padding: '8px 12px',
    border: '1px solid #dcdfe6',
    borderRadius: '6px', fontSize: '13px', outline: 'none'
  },
  actionBarRight: { display: 'flex', gap: '10px', flexWrap: 'wrap' },
  actionBtn: {
    padding: '10px 22px', border: 'none', borderRadius: '6px',
    fontSize: '14px', fontWeight: 500, cursor: 'pointer'
  },
  toast: {
    position: 'fixed', top: '80px', left: '50%',
    transform: 'translateX(-50%)',
    background: 'rgba(52, 199, 89, 0.95)', color: '#fff',
    padding: '10px 24px', borderRadius: '20px',
    boxShadow: '0 4px 12px rgba(0,0,0,0.15)', zIndex: 2000,
    fontSize: '14px', fontWeight: 500
  }
};
