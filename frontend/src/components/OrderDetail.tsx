import { useEffect, useState } from 'react';
import {
  api,
  type PrescriptionOrder,
  STATUS_LABELS,
  STATUS_COLORS,
} from '../lib/api';
import { useAuth, useRequireAuth } from './AuthContext';

const ACTION_CONFIG: Record<string, { label: string; color: string; confirm?: string; needRemark?: boolean }> = {
  assign: { label: '分派办理', color: '#3b82f6', confirm: '确定分派此订单到办理？' },
  audit_pass: { label: '审核通过', color: '#10b981', confirm: '确定审核通过？将提交复核。' },
  audit_fail: { label: '审核不通过', color: '#ef4444', confirm: '确定审核不通过？将退回补正。', needRemark: true },
  request_correction: { label: '退回补正', color: '#f59e0b', confirm: '确定退回门店补正？', needRemark: true },
  resubmit: { label: '重新提交', color: '#3b82f6', confirm: '确定重新提交审核？' },
  archive: { label: '复核归档', color: '#10b981', confirm: '确定复核归档？将标记为已回访。' },
  reject_archive: { label: '复核驳回', color: '#ef4444', confirm: '确定驳回复核？将退回办理。', needRemark: true },
  follow_up: { label: '登记回访', color: '#8b5cf6', needRemark: true },
  supplement_record: { label: '补充记录', color: '#0ea5e9' },
  pick_drug: { label: '药品拣配', color: '#14b8a6', confirm: '确定标记药品已拣配？' },
  confirm_pickup: { label: '确认取药', color: '#10b981', confirm: '确定已完成顾客取药？将标记为已回访。' },
  return_pickup: { label: '退回取药', color: '#ef4444', confirm: '确定退回此取药登记？', needRemark: true },
  audit_view: { label: '审核查看', color: '#6366f1' },
  view_all: { label: '查看全部', color: '#64748b' },
};

export function OrderDetail({ orderId }: { orderId: number }) {
  useRequireAuth();
  const { user } = useAuth();
  const [order, setOrder] = useState<PrescriptionOrder | null>(null);
  const [auditTrails, setAuditTrails] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'basic' | 'records' | 'business' | 'audit'>('basic');
  const [actionModal, setActionModal] = useState<{ action: string } | null>(null);
  const [remark, setRemark] = useState('');
  const [recordType, setRecordType] = useState('');
  const [recordContent, setRecordContent] = useState('');
  const [recordSource, setRecordSource] = useState('');
  const [contactMethod, setContactMethod] = useState('电话回访');
  const [contactResult, setContactResult] = useState('');
  const [correctionDesc, setCorrectionDesc] = useState('');

  const fetchData = async () => {
    setLoading(true);
    try {
      const [o, a] = await Promise.all([
        api.orderDetail(orderId),
        api.auditTrails(orderId),
      ]);
      setOrder(o);
      setAuditTrails(a.list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, [orderId]);

  if (loading || !order) {
    return <div style={{ padding: 60, textAlign: 'center', color: '#94a3b8' }}>加载中...</div>;
  }

  const allowedActions = order.allowed_actions || [];

  const doAction = async () => {
    if (!actionModal) return;
    const cfg = ACTION_CONFIG[actionModal.action];
    if (cfg?.confirm && !confirm(cfg.confirm)) {
      setActionModal(null);
      return;
    }

    try {
      const payload: any = { action: actionModal.action, remark };
      if (actionModal.action === 'follow_up') {
        payload.contact_method = contactMethod;
        payload.contact_result = contactResult;
      }
      if (actionModal.action === 'request_correction' || actionModal.action === 'audit_fail') {
        payload.correction_description = correctionDesc || remark;
      }
      if (actionModal.action === 'supplement_record') {
        await api.addRecord(orderId, {
          record_type: recordType,
          source: recordSource || '补录资料',
          content: recordContent,
          is_supplementary: 1,
        });
        alert('记录添加成功');
      } else {
        await api.updateStatus(orderId, payload);
        alert('操作成功');
      }
      setActionModal(null);
      setRemark('');
      setRecordType('');
      setRecordContent('');
      setRecordSource('');
      setContactMethod('电话回访');
      setContactResult('');
      setCorrectionDesc('');
      fetchData();
    } catch (e: any) {
      alert(e.message);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* 头部：概览与操作按钮 */}
      <div style={styles.header}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <a href="/" style={styles.backBtn}>← 返回列表</a>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <h2 style={{ margin: 0, fontSize: 20, color: '#0f172a' }}>{order.order_no}</h2>
              <span style={{
                padding: '4px 12px', borderRadius: 12, fontSize: 13, fontWeight: 600,
                background: STATUS_COLORS[order.status] + '20',
                color: STATUS_COLORS[order.status],
              }}>
                {order.status_label}
              </span>
              {order.is_missing_evidence && <Tag color="#ef4444">缺证据</Tag>}
              {order.is_overdue && <Tag color="#f97316">逾期</Tag>}
              {order.has_status_conflict && <Tag color="#7c3aed">状态冲突</Tag>}
            </div>
            <div style={{ marginTop: 6, fontSize: 13, color: '#64748b' }}>
              {order.store_name} · 患者：{order.patient_name} · 诊断：{order.diagnosis}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {allowedActions.map((act) => {
            const cfg = ACTION_CONFIG[act];
            if (!cfg) return null;
            return (
              <button
                key={act}
                onClick={() => setActionModal({ action: act })}
                style={{
                  ...styles.actionBtn,
                  background: cfg.color,
                  borderColor: cfg.color,
                }}
              >
                {cfg.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tabs */}
      <div style={styles.tabs}>
        {['basic', 'records', 'business', 'audit'].map((t) => (
          <button
            key={t}
            onClick={() => setActiveTab(t as any)}
            style={{
              ...styles.tab,
              borderBottom: activeTab === t ? '2px solid #2563eb' : '2px solid transparent',
              color: activeTab === t ? '#2563eb' : '#64748b',
            }}
          >
            {t === 'basic' && '基本信息'}
            {t === 'records' && '原始/补录记录'}
            {t === 'business' && '业务模块'}
            {t === 'audit' && '审计轨迹'}
          </button>
        ))}
      </div>

      {/* Tab 内容 */}
      {activeTab === 'basic' && <BasicInfo order={order} />}
      {activeTab === 'records' && <RecordsView order={order} />}
      {activeTab === 'business' && <BusinessView order={order} onRefresh={fetchData} />}
      {activeTab === 'audit' && <AuditView trails={auditTrails} />}

      {/* 操作弹窗 */}
      {actionModal && (
        <div style={styles.modalOverlay} onClick={() => setActionModal(null)}>
          <div style={styles.modal} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 16px', fontSize: 16 }}>
              {ACTION_CONFIG[actionModal.action]?.label || '操作确认'}
            </h3>

            {actionModal.action === 'supplement_record' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <Field label="记录类型">
                  <select value={recordType} onChange={(e) => setRecordType(e.target.value)} style={styles.input}>
                    <option value="">请选择类型</option>
                    <option value="prescription_photo">处方照片</option>
                    <option value="patient_identity">身份核验</option>
                    <option value="diagnosis_note">诊断说明</option>
                    <option value="other">其他资料</option>
                  </select>
                </Field>
                <Field label="来源">
                  <input value={recordSource} onChange={(e) => setRecordSource(e.target.value)} style={styles.input} placeholder="例如：门店重新提交" />
                </Field>
                <Field label="内容描述">
                  <textarea value={recordContent} onChange={(e) => setRecordContent(e.target.value)} style={{ ...styles.input, minHeight: 80 }} placeholder="请输入补录记录的详细内容" />
                </Field>
              </div>
            ) : actionModal.action === 'follow_up' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <Field label="回访方式">
                  <select value={contactMethod} onChange={(e) => setContactMethod(e.target.value)} style={styles.input}>
                    <option>电话回访</option>
                    <option>现场回访</option>
                    <option>微信回访</option>
                  </select>
                </Field>
                <Field label="回访结果">
                  <textarea value={contactResult} onChange={(e) => setContactResult(e.target.value)} style={{ ...styles.input, minHeight: 80 }} placeholder="患者反馈、用药情况、是否有不良反应等" />
                </Field>
                <Field label="备注">
                  <input value={remark} onChange={(e) => setRemark(e.target.value)} style={styles.input} />
                </Field>
              </div>
            ) : actionModal.action === 'request_correction' || actionModal.action === 'audit_fail' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <Field label="退回/不通过原因">
                  <textarea value={correctionDesc} onChange={(e) => setCorrectionDesc(e.target.value)} style={{ ...styles.input, minHeight: 100 }} placeholder="请详细说明退回或不通过的原因，供门店补正时参考" />
                </Field>
              </div>
            ) : (
              <Field label="备注（可选）">
                <textarea value={remark} onChange={(e) => setRemark(e.target.value)} style={{ ...styles.input, minHeight: 60 }} />
              </Field>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 20 }}>
              <button onClick={() => setActionModal(null)} style={styles.cancelBtn}>取消</button>
              <button onClick={doAction} style={styles.submitBtn}>确认</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function BasicInfo({ order }: { order: PrescriptionOrder }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 16 }}>
      <Card title="患者与处方信息">
        <Grid2>
          <Item label="患者姓名" value={order.patient_name} />
          <Item label="身份证号" value={order.patient_id_card} mono />
          <Item label="联系电话" value={order.patient_phone} />
          <Item label="所属门店" value={order.store_name || '-'} />
          <Item label="诊断" value={order.diagnosis} />
          <Item label="开具医生" value={order.prescribing_doctor} />
          <Item label="开具医院" value={order.prescribing_hospital} />
          <Item label="开具日期" value={order.prescribing_date} />
          <Item label="处方金额" value={`¥${order.total_amount.toFixed(2)}`} strong />
        </Grid2>
      </Card>

      <Card title="处理进度">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <StepRow step={1} label="门店创建" done active={order.status !== 'pending_assign'} />
          <StepRow step={2} label="分派办理" done={['transferred', 'correction_requested', 'pending_review', 'followed_up', 'archived'].includes(order.status)} active={order.status === 'transferred'} />
          <StepRow step={3} label="处方审核" done={['pending_review', 'followed_up', 'archived'].includes(order.status)} active={order.status === 'pending_review'} />
          <StepRow step={4} label="复核归档" done={['followed_up', 'archived'].includes(order.status)} active={order.status === 'followed_up'} />
        </div>
        <div style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid #f1f5f9', fontSize: 12, color: '#94a3b8' }}>
          <div>创建：{order.created_at?.replace('T', ' ').slice(0, 16)}</div>
          <div style={{ marginTop: 4 }}>更新：{order.updated_at?.replace('T', ' ').slice(0, 16)}</div>
        </div>
      </Card>

      <Card title="处方药品明细" wide>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ background: '#f8fafc' }}>
              <TH>药品名称</TH>
              <TH>规格</TH>
              <TH>用法</TH>
              <TH>频次</TH>
              <TH>数量</TH>
              <TH>单价</TH>
              <TH>小计</TH>
              <TH>拣配状态</TH>
            </tr>
          </thead>
          <tbody>
            {(order.items || []).map((it) => (
              <tr key={it.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                <TD strong>{it.drug_name}</TD>
                <TD>{it.specification}</TD>
                <TD>{it.dosage}</TD>
                <TD>{it.frequency}</TD>
                <TD>{it.quantity}</TD>
                <TD>¥{it.unit_price.toFixed(2)}</TD>
                <TD>¥{(it.quantity * it.unit_price).toFixed(2)}</TD>
                <TD>
                  {it.is_picked ? (
                    <Tag color="#10b981">已拣配 · {it.picked_by_name || ''}</Tag>
                  ) : (
                    <Tag color="#94a3b8">未拣配</Tag>
                  )}
                </TD>
              </tr>
            ))}
            <tr>
              <td colSpan={6} style={{ padding: 12, textAlign: 'right', fontWeight: 600 }}>合计：</td>
              <td colSpan={2} style={{ padding: 12, fontWeight: 700, fontSize: 15, color: '#ef4444' }}>
                ¥{order.total_amount.toFixed(2)}
              </td>
            </tr>
          </tbody>
        </table>
      </Card>

      {order.corrections && order.corrections.length > 0 && (
        <Card title="补正要求" wide>
          {order.corrections.map((c) => (
            <div key={c.id} style={{ padding: 12, background: '#fffbeb', borderRadius: 8, border: '1px solid #fde68a', marginBottom: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                <strong style={{ color: '#b45309' }}>补正要求 · {c.requester_name}</strong>
                <span style={{ fontSize: 12, color: '#92400e' }}>{c.created_at?.replace('T', ' ').slice(0, 16)}</span>
              </div>
              <div style={{ fontSize: 13, color: '#78350f' }}>{c.description}</div>
              {c.is_resolved && (
                <div style={{ marginTop: 8, padding: 8, background: '#ecfdf5', borderRadius: 6, fontSize: 12 }}>
                  ✓ 已解决：{c.resolution} · {c.resolver_name}
                </div>
              )}
            </div>
          ))}
        </Card>
      )}

      {order.follow_ups && order.follow_ups.length > 0 && (
        <Card title="回访记录" wide>
          {order.follow_ups.map((f) => (
            <div key={f.id} style={{ padding: 12, borderBottom: '1px solid #f1f5f9' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                <strong>{f.contact_method} · {f.contactor_name}</strong>
                <span style={{ fontSize: 12, color: '#94a3b8' }}>{f.created_at?.replace('T', ' ').slice(0, 16)}</span>
              </div>
              <div style={{ fontSize: 13, color: '#475569' }}>{f.contact_result}</div>
              {f.remark && <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>备注：{f.remark}</div>}
            </div>
          ))}
        </Card>
      )}

      {order.pickup && (
        <Card title="取药信息" wide>
          <Grid2>
            <Item label="取药人" value={order.pickup.customer_name} />
            <Item label="联系电话" value={order.pickup.phone || '-'} />
            <Item label="身份证号" value={order.pickup.id_card || '-'} mono />
            <Item label="办理人" value={order.pickup.handler_name || '-'} />
            <Item label="取药时间" value={order.pickup.picked_at?.replace('T', ' ').slice(0, 16) || '-'} />
            <Item label="状态" value={order.pickup.is_returned ? `已退回：${order.pickup.return_reason}` : '已取药'} />
          </Grid2>
        </Card>
      )}

      {user?.role && ['regional_manager', 'prescription_auditor', 'chain_reviewer', 'licensed_pharmacist'].includes(user.role) && (
        <>
          {order.clerk_audit_trails && order.clerk_audit_trails.length > 0 && (
            <Card title={`门店店员操作记录（${ROLE_LABELS[user.role as keyof typeof ROLE_LABELS]}可见）`} wide>
              <MiniTrail trails={order.clerk_audit_trails} />
            </Card>
          )}
          {order.pharmacist_audit_trails && order.pharmacist_audit_trails.length > 0 && (
            <Card title={`执业药师操作记录（${ROLE_LABELS[user.role as keyof typeof ROLE_LABELS]}可见）`} wide>
              <MiniTrail trails={order.pharmacist_audit_trails} />
            </Card>
          )}
        </>
      )}
    </div>
  );
}

function RecordsView({ order }: { order: PrescriptionOrder }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
      <Card title="📄 原始记录（门店上传）">
        {(order.original_records || []).length === 0 && (
          <div style={{ padding: 20, textAlign: 'center', color: '#94a3b8', fontSize: 13 }}>暂无原始记录</div>
        )}
        {(order.original_records || []).map((r) => (
          <RecordCard key={r.id} r={r} />
        ))}
      </Card>
      <Card title="➕ 补录记录（后续补充）">
        {(order.supplementary_records || []).length === 0 && (
          <div style={{ padding: 20, textAlign: 'center', color: '#94a3b8', fontSize: 13 }}>暂无补录记录</div>
        )}
        {(order.supplementary_records || []).map((r) => (
          <RecordCard key={r.id} r={r} supplementary />
        ))}
      </Card>
    </div>
  );
}

function BusinessView({ order, onRefresh }: { order: PrescriptionOrder; onRefresh: () => void }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16 }}>
      <Card title="🔍 处方审核" cta={{ text: '去审核 →', href: `/review?order_id=${order.id}` }}>
        <div style={{ fontSize: 13, color: '#475569', lineHeight: 1.7 }}>
          审核处方配伍合理性、剂量规范性、禁忌症等。
          <div style={{ marginTop: 8, padding: 10, background: '#f8fafc', borderRadius: 6, fontSize: 12 }}>
            诊断：{order.diagnosis}<br />
            药品数：{(order.items || []).length} 种
          </div>
          <a href={`/review?order_id=${order.id}`} style={{ display: 'inline-block', marginTop: 12, color: '#2563eb', textDecoration: 'none', fontSize: 13, fontWeight: 500 }}>
            打开处方审核模块 →
          </a>
          <a href={`/orders/${order.id}`} style={{ display: 'block', marginTop: 6, color: '#64748b', fontSize: 12 }}>返回处方订单详情</a>
        </div>
      </Card>
      <Card title="💊 药品拣配" cta={{ text: '去拣配 →', href: `/picking?order_id=${order.id}` }}>
        <div style={{ fontSize: 13, color: '#475569', lineHeight: 1.7 }}>
          按处方进行药品拣选、核对和标记。
          <div style={{ marginTop: 8, padding: 10, background: '#f8fafc', borderRadius: 6, fontSize: 12 }}>
            已拣配 {(order.items || []).filter((i) => i.is_picked).length} / {(order.items || []).length}
          </div>
          <a href={`/picking?order_id=${order.id}`} style={{ display: 'inline-block', marginTop: 12, color: '#2563eb', textDecoration: 'none', fontSize: 13, fontWeight: 500 }}>
            打开药品拣配模块 →
          </a>
          <a href={`/orders/${order.id}`} style={{ display: 'block', marginTop: 6, color: '#64748b', fontSize: 12 }}>返回处方订单详情</a>
        </div>
      </Card>
      <Card title="🤝 顾客取药" cta={{ text: '去取药 →', href: `/pickup?order_id=${order.id}` }}>
        <div style={{ fontSize: 13, color: '#475569', lineHeight: 1.7 }}>
          核验身份、确认取药或登记退回。
          <div style={{ marginTop: 8, padding: 10, background: '#f8fafc', borderRadius: 6, fontSize: 12 }}>
            取药状态：{order.pickup ? (order.pickup.is_returned ? '已退回' : '已取药') : '未取药'}
          </div>
          <a href={`/pickup?order_id=${order.id}`} style={{ display: 'inline-block', marginTop: 12, color: '#2563eb', textDecoration: 'none', fontSize: 13, fontWeight: 500 }}>
            打开顾客取药模块 →
          </a>
          <a href={`/orders/${order.id}`} style={{ display: 'block', marginTop: 6, color: '#64748b', fontSize: 12 }}>返回处方订单详情</a>
        </div>
      </Card>
    </div>
  );
}

function AuditView({ trails }: { trails: any[] }) {
  return (
    <Card title="📜 完整审计轨迹">
      {trails.length === 0 && (
        <div style={{ padding: 20, textAlign: 'center', color: '#94a3b8' }}>暂无操作记录</div>
      )}
      <MiniTrail trails={trails} />
    </Card>
  );
}

function MiniTrail({ trails }: { trails: any[] }) {
  const STATUS_LABEL = (s: any) => STATUS_LABELS[s as keyof typeof STATUS_LABELS] || s || '-';
  return (
    <div style={{ position: 'relative', paddingLeft: 8 }}>
      {trails.map((t, i) => (
        <div key={t.id} style={{ display: 'flex', gap: 12, paddingBottom: i < trails.length - 1 ? 16 : 0, position: 'relative' }}>
          {i < trails.length - 1 && (
            <div style={{ position: 'absolute', left: 7, top: 24, bottom: 0, width: 2, background: '#e2e8f0' }} />
          )}
          <div style={{
            width: 16, height: 16, borderRadius: '50%', background: '#3b82f6',
            flexShrink: 0, marginTop: 3, border: '3px solid #dbeafe',
          }} />
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <strong style={{ fontSize: 13, color: '#0f172a' }}>{t.action_label || t.action}</strong>
              <span style={{ fontSize: 12, color: '#94a3b8' }}>{t.created_at?.replace('T', ' ').slice(0, 16)}</span>
            </div>
            <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
              操作人：{t.operator_name}
              {t.from_status && t.to_status && t.from_status !== t.to_status && (
                <span style={{ marginLeft: 12 }}>
                  {STATUS_LABEL(t.from_status)} → <strong>{STATUS_LABEL(t.to_status)}</strong>
                </span>
              )}
            </div>
            {t.remark && <div style={{ fontSize: 12, color: '#475569', marginTop: 4, padding: 8, background: '#f8fafc', borderRadius: 6 }}>{t.remark}</div>}
          </div>
        </div>
      ))}
    </div>
  );
}

function RecordCard({ r, supplementary }: { r: any; supplementary?: boolean }) {
  return (
    <div style={{
      padding: 12,
      marginBottom: 10,
      borderRadius: 8,
      border: `1px solid ${supplementary ? '#bae6fd' : '#e2e8f0'}`,
      background: supplementary ? '#f0f9ff' : '#fff',
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 }}>
        <div>
          <strong style={{ fontSize: 13, color: '#0f172a' }}>{r.record_type}</strong>
          {supplementary && <Tag color="#0ea5e9">补录</Tag>}
        </div>
        <span style={{ fontSize: 11, color: '#94a3b8' }}>{r.submitted_at?.replace('T', ' ').slice(0, 16)}</span>
      </div>
      <div style={{ fontSize: 12, color: '#475569', marginBottom: 6 }}>
        来源：<span style={{ color: '#64748b' }}>{r.source}</span>
      </div>
      <div style={{ fontSize: 13, color: '#334155', lineHeight: 1.6 }}>{r.content}</div>
      <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 6 }}>提交人：{r.submitter_name}</div>
    </div>
  );
}

function Card({ title, children, wide, cta }: { title: string; children: React.ReactNode; wide?: boolean; cta?: { text: string; href: string } }) {
  return (
    <div style={{
      ...styles.card,
      gridColumn: wide ? '1 / -1' : undefined,
    }}>
      <div style={styles.cardHeader}>
        <h3 style={{ margin: 0, fontSize: 14, color: '#0f172a' }}>{title}</h3>
        {cta && <a href={cta.href} style={{ fontSize: 12, color: '#2563eb', textDecoration: 'none' }}>{cta.text}</a>}
      </div>
      <div style={styles.cardBody}>{children}</div>
    </div>
  );
}

function StepRow({ step, label, done, active }: { step: number; label: string; done: boolean; active?: boolean }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <div style={{
        width: 26, height: 26, borderRadius: '50%',
        background: done ? '#10b981' : active ? '#2563eb' : '#cbd5e1',
        color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 12, fontWeight: 700, flexShrink: 0,
      }}>
        {done ? '✓' : step}
      </div>
      <span style={{ fontSize: 13, color: active ? '#2563eb' : done ? '#0f172a' : '#94a3b8', fontWeight: active ? 600 : 400 }}>
        {label}
      </span>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label style={{ fontSize: 13, fontWeight: 600, color: '#334155', display: 'block', marginBottom: 6 }}>{label}</label>
      {children}
    </div>
  );
}

function TH({ children }: { children: React.ReactNode }) {
  return <th style={{ padding: '10px 12px', textAlign: 'left', fontWeight: 600, color: '#475569', fontSize: 12, borderBottom: '1px solid #e2e8f0' }}>{children}</th>;
}
function TD({ children, strong, mono }: { children: React.ReactNode; strong?: boolean; mono?: boolean }) {
  return <td style={{ padding: '10px 12px', borderBottom: '1px solid #f1f5f9', fontSize: 13, color: '#334155', fontWeight: strong ? 600 : 400, fontFamily: mono ? 'monospace' : undefined }}>{children}</td>;
}
function Grid2({ children }: { children: React.ReactNode }) {
  return <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px 20px' }}>{children}</div>;
}
function Item({ label, value, strong, mono }: { label: string; value: string; strong?: boolean; mono?: boolean }) {
  return (
    <div>
      <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 3 }}>{label}</div>
      <div style={{ fontSize: 13, color: '#0f172a', fontWeight: strong ? 700 : 500, fontFamily: mono ? 'monospace' : undefined }}>{value}</div>
    </div>
  );
}
function Tag({ color, children }: { color: string; children: React.ReactNode }) {
  return (
    <span style={{
      display: 'inline-block', padding: '2px 8px', borderRadius: 4,
      fontSize: 11, fontWeight: 500, background: color + '15', color, border: `1px solid ${color}30`,
      marginLeft: 4,
    }}>{children}</span>
  );
}

const styles: Record<string, React.CSSProperties> = {
  header: {
    background: '#fff',
    padding: 18,
    borderRadius: 10,
    boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 12,
  },
  backBtn: { color: '#64748b', textDecoration: 'none', fontSize: 13 },
  actionBtn: {
    padding: '8px 16px',
    borderRadius: 6,
    border: 'none',
    color: '#fff',
    fontSize: 13,
    fontWeight: 600,
    cursor: 'pointer',
  },
  tabs: {
    display: 'flex',
    gap: 4,
    background: '#fff',
    padding: '0 16px',
    borderRadius: 10,
    boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
  },
  tab: {
    padding: '14px 18px',
    background: 'none',
    border: 'none',
    fontSize: 14,
    fontWeight: 500,
    cursor: 'pointer',
  },
  card: {
    background: '#fff',
    borderRadius: 10,
    boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
    overflow: 'hidden',
  },
  cardHeader: {
    padding: '14px 18px',
    borderBottom: '1px solid #f1f5f9',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardBody: { padding: 18 },
  input: {
    padding: '9px 12px',
    borderRadius: 6,
    border: '1px solid #e2e8f0',
    fontSize: 13,
    width: '100%',
    boxSizing: 'border-box',
    outline: 'none',
    fontFamily: 'inherit',
  },
  modalOverlay: {
    position: 'fixed', inset: 0, background: 'rgba(15, 23, 42, 0.5)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000,
    padding: 20,
  },
  modal: {
    background: '#fff',
    borderRadius: 12,
    padding: 24,
    width: '100%',
    maxWidth: 480,
    maxHeight: '80vh',
    overflow: 'auto',
  },
  cancelBtn: {
    padding: '8px 18px', borderRadius: 6, border: '1px solid #e2e8f0',
    background: '#fff', cursor: 'pointer', fontSize: 13, color: '#475569',
  },
  submitBtn: {
    padding: '8px 18px', borderRadius: 6, border: 'none',
    background: '#2563eb', color: '#fff', cursor: 'pointer', fontSize: 13, fontWeight: 600,
  },
};
export default OrderDetail;
