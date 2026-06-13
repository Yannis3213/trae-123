'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, AlertCircle, FilePlus } from 'lucide-react';
import { apiCreateOrder, apiListEquipments } from '@/lib/api';
import { useAuthStore } from '@/lib/auth';
import { roleColorMap } from '@/lib/utils';
import { Equipment, OrderCreate, AttachmentCreate } from '@/types';

const CLASSES = [
  '23数控技术1班', '23数控技术2班', '23工业机器人1班',
  '23电气自动化1班', '23汽车维修1班', '23增材制造1班',
  '23焊接技术高级班', '23机电一体化1班', '23软件技术1班',
  '24数控技术1班', '24工业机器人1班', '24电气自动化1班',
  '24汽车维修1班', '22焊接技术高级班',
];

export default function NewOrderPage() {
  const router = useRouter();
  const { user } = useAuthStore();
  const [equips, setEquips] = useState<Equipment[]>([]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [title, setTitle] = useState('');
  const [borrowerClass, setBorrowerClass] = useState(CLASSES[0]);
  const [borrowerName, setBorrowerName] = useState('');
  const [borrowerPhone, setBorrowerPhone] = useState('');
  const [equipmentName, setEquipmentName] = useState('');
  const [equipmentId, setEquipmentId] = useState<number | undefined>(undefined);
  const [equipmentModel, setEquipmentModel] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [expectedStart, setExpectedStart] = useState('');
  const [expectedEnd, setExpectedEnd] = useState('');
  const [purpose, setPurpose] = useState('');
  const [evidenceUrls, setEvidenceUrls] = useState<string[]>([]);
  const [evidenceInput, setEvidenceInput] = useState('');
  const [attachments, setAttachments] = useState<AttachmentCreate[]>([]);

  useEffect(() => {
    const loadEq = async () => {
      const list = await apiListEquipments();
      setEquips(list);
    };
    loadEq();
    const d = new Date();
    const d2 = new Date(d.getTime() + 3 * 86400000);
    const fmt = (x: Date) => {
      const pad = (n: number) => String(n).padStart(2, '0');
      return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}T${pad(x.getHours())}:${pad(
        x.getMinutes(),
      )}`;
    };
    setExpectedStart(fmt(d));
    setExpectedEnd(fmt(d2));
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const q = new URLSearchParams(window.location.search);
    const eqId = q.get('eq') || q.get('equipment_id');
    const start = q.get('start');
    const end = q.get('end');
    const title_ = q.get('title');
    const purpose_ = q.get('purpose');
    if (start) setExpectedStart(start);
    if (end) setExpectedEnd(end);
    if (title_) setTitle(title_);
    if (purpose_) setPurpose(purpose_);

    if (eqId && equips.length > 0) {
      const id = parseInt(eqId, 10);
      const eq = equips.find((x) => x.id === id);
      if (eq) {
        setEquipmentId(id);
        setEquipmentName(eq.name);
        setEquipmentModel(eq.model || '');
        setQuantity(Math.min(1, eq.available_quantity));
        const date = new Date();
        const pad = (n: number) => String(n).padStart(2, '0');
        setTitle(`${eq.name}借用申请-${pad(date.getMonth()+1)}${pad(date.getDate())}`);
      }
    }
  }, [equips]);

  useEffect(() => {
    const eq = equips.find((e) => e.id === equipmentId);
    if (eq) {
      setEquipmentName(eq.name);
      setEquipmentModel(eq.model);
    }
  }, [equipmentId, equips]);

  const addEvidence = () => {
    const v = evidenceInput.trim();
    if (!v) return;
    setEvidenceUrls((p) => [...p, v]);
    setEvidenceInput('');
  };
  const addAttachment = () => {
    const idx = attachments.length + 1;
    setAttachments((p) => [
      ...p,
      {
        file_name: `附件-${idx}.pdf`,
        file_url: `https://demo.edu/new-order/${Date.now()}-${idx}.pdf`,
        file_type: 'pdf',
        evidence_type: '发起材料',
      },
    ]);
  };

  const submit = async () => {
    setError('');
    if (!title.trim()) return setError('请填写实训标题');
    if (!borrowerName.trim()) return setError('请填写借用人');
    if (!equipmentName.trim()) return setError('请选择或填写设备名称');
    if (!expectedStart || !expectedEnd) return setError('请选择起止时间');
    if (new Date(expectedEnd) <= new Date(expectedStart))
      return setError('结束时间必须晚于开始时间');
    if (!purpose.trim()) return setError('请填写实训用途与方案');

    const payload: OrderCreate = {
      title,
      borrower_class: borrowerClass,
      borrower_name: borrowerName,
      borrower_phone: borrowerPhone,
      equipment_name: equipmentName,
      equipment_model: equipmentModel,
      quantity,
      expected_start: new Date(expectedStart).toISOString(),
      expected_end: new Date(expectedEnd).toISOString(),
      purpose,
      evidence_urls: evidenceUrls,
      attachments,
      reservation_equipment_id: equipmentId,
    };
    setSubmitting(true);
    try {
      const o = await apiCreateOrder(payload);
      router.push(`/orders/${o.id}`);
    } catch (e: any) {
      setError(e.message || '创建失败');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <Link href="/orders" className="btn-ghost !px-2">
          <ArrowLeft size={18} />
        </Link>
        <div>
          <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
            <FilePlus size={20} className="text-brand-600" />
            发起设备借用单
          </h2>
          <div className="text-xs text-gray-500 mt-1 flex items-center gap-2">
            发起人
            {user && (
              <span className={`badge ${roleColorMap[user.role]}`} style={{ border: 'none' }}>
                {user.full_name}
              </span>
            )}
            · 提交后将自动进入教务主管待办
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-start gap-2">
          <AlertCircle size={16} className="mt-0.5" />
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 card p-6 space-y-5">
          <Section title="实训主题">
            <div>
              <label className="label">标题 *</label>
              <input
                className="input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="例如：23级数控班周五下午数控铣床实训"
              />
            </div>
          </Section>

          <Section title="借用班级与借用人">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="label">班级 *</label>
                <select
                  className="select"
                  value={borrowerClass}
                  onChange={(e) => setBorrowerClass(e.target.value)}
                >
                  {CLASSES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">借用人 *</label>
                <input
                  className="input"
                  value={borrowerName}
                  onChange={(e) => setBorrowerName(e.target.value)}
                  placeholder="如：张三 / 李实训老师"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="label">联系电话</label>
                <input
                  className="input"
                  value={borrowerPhone}
                  onChange={(e) => setBorrowerPhone(e.target.value)}
                  placeholder="可选"
                />
              </div>
            </div>
          </Section>

          <Section title="实训设备">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="label">从设备库选择（推荐）</label>
                <select
                  className="select"
                  value={equipmentId || ''}
                  onChange={(e) => setEquipmentId(e.target.value ? +e.target.value : undefined)}
                >
                  <option value="">- 手动填写设备名 -</option>
                  {equips.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.code} {e.name} · {e.model} · 库存 {e.available_quantity}/{e.total_quantity}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">借用数量 *</label>
                <input
                  className="input"
                  type="number"
                  min={1}
                  value={quantity}
                  onChange={(e) => setQuantity(Math.max(1, +e.target.value))}
                />
              </div>
              <div>
                <label className="label">设备名称 *</label>
                <input
                  className="input"
                  value={equipmentName}
                  onChange={(e) => setEquipmentName(e.target.value)}
                  placeholder="例如：数控铣床"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="label">设备型号</label>
                <input
                  className="input"
                  value={equipmentModel}
                  onChange={(e) => setEquipmentModel(e.target.value)}
                  placeholder="可选"
                />
              </div>
            </div>
          </Section>

          <Section title="使用时间">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="label">预计开始 *</label>
                <input
                  type="datetime-local"
                  className="input"
                  value={expectedStart}
                  onChange={(e) => setExpectedStart(e.target.value)}
                />
              </div>
              <div>
                <label className="label">预计结束 *</label>
                <input
                  type="datetime-local"
                  className="input"
                  value={expectedEnd}
                  onChange={(e) => setExpectedEnd(e.target.value)}
                />
              </div>
            </div>
          </Section>

          <Section title="实训用途与方案 *">
            <textarea
              className="textarea"
              rows={4}
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              placeholder="请详细填写：实训课程、学生人数、教学目标、使用流程、安全措施等"
            />
          </Section>

          <Section title="证据材料（推荐附实训方案、安全培训证明）">
            <div className="mb-3">
              <label className="label">证据链接</label>
              <div className="flex gap-2 mb-2">
                <input
                  className="input"
                  value={evidenceInput}
                  onChange={(e) => setEvidenceInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addEvidence())}
                  placeholder="粘贴链接，回车添加"
                />
                <button className="btn-ghost" onClick={addEvidence}>
                  添加
                </button>
                <button className="btn-primary" onClick={addAttachment}>
                  + 演示附件
                </button>
              </div>
              <div className="space-y-1">
                {evidenceUrls.map((u, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between p-2 rounded bg-gray-50 text-xs"
                  >
                    <a href={u} target="_blank" className="text-brand-600 hover:underline truncate">
                      {u}
                    </a>
                    <button
                      className="text-rose-500"
                      onClick={() => setEvidenceUrls((p) => p.filter((_, j) => j !== i))}
                    >
                      移除
                    </button>
                  </div>
                ))}
                {attachments.map((a, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between p-2 rounded bg-gray-50 text-xs"
                  >
                    <span>
                      📎 {a.file_name}
                      <span className="tag ml-2">{a.evidence_type}</span>
                    </span>
                    <button
                      className="text-rose-500"
                      onClick={() => setAttachments((p) => p.filter((_, j) => j !== i))}
                    >
                      移除
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </Section>

          <div className="pt-4 border-t border-gray-100 flex items-center justify-end gap-3">
            <Link href="/orders" className="btn-ghost">
              取消
            </Link>
            <button className="btn-primary !px-8 py-2.5" onClick={submit} disabled={submitting}>
              {submitting ? '提交中...' : '提交教务主管审核'}
            </button>
          </div>
        </div>

        <div className="space-y-4">
          <div className="card p-5">
            <div className="text-sm font-semibold text-gray-900 mb-3">办理流程</div>
            <ol className="space-y-3 text-sm">
              <Step n={1} title="招生顾问发起" active ok done />
              <Step n={2} title="教务主管接单 / 退回补正" />
              <Step n={3} title="现场取用 → 使用 → 归还登记" />
              <Step n={4} title="校务负责人验收 / 退回补正" />
              <Step n={5} title="验收通过 · 单据完结" />
            </ol>
          </div>
          <div className="card p-5 text-xs text-gray-600 space-y-2">
            <div className="font-semibold text-gray-900 text-sm mb-2">后端校验说明</div>
            <p>• 角色：仅招生顾问可发起</p>
            <p>• 版本：并发提交会返回 400 版本冲突</p>
            <p>• 证据：关键节点缺少证据将被拦截</p>
            <p>• 状态：状态冲突（如非【待接单】走接单）会被拒绝</p>
            <p>• 异常：所有异常均会进入审计备注，便于追溯</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function Section({
  title, children,
}: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-sm font-semibold text-gray-900 mb-3 border-b border-gray-100 pb-2">
        {title}
      </div>
      {children}
    </div>
  );
}

function Step({ n, title, active, ok }: { n: number; title: string; active?: boolean; ok?: boolean; done?: boolean }) {
  return (
    <li className="flex items-center gap-3">
      <div
        className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 ${
          ok
            ? 'bg-emerald-500 text-white'
            : active
              ? 'bg-brand-600 text-white'
              : 'bg-gray-200 text-gray-500'
        }`}
      >
        {ok ? '✓' : n}
      </div>
      <span className={active ? 'font-medium text-brand-700' : 'text-gray-600'}>{title}</span>
    </li>
  );
}
