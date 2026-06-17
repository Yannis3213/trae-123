import { useState } from 'preact/hooks';

const CERT_TYPES = ['电工职业资格证', '焊工职业资格证', '会计职业资格证', '保育员资格证', '厨师职业资格证', '钳工职业资格证', '计算机等级证'];
const CERT_LEVELS = ['初级', '中级', '高级'];
const PRIORITIES = ['高', '中', '低'];

export default function CreateCertificateModal({ onClose, onSuccess, users }) {
  const today = new Date().toISOString().slice(0, 10);
  const defaultDeadline = new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10);

  const [form, setForm] = useState({
    studentName: '',
    idCardNo: '',
    certificateType: CERT_TYPES[0],
    certificateLevel: CERT_LEVELS[0],
    applyDate: today,
    deadline: defaultDeadline,
    priority: '中',
    responsiblePerson: users?.find((u) => u.role === '招生顾问')?.realName || '',
    exceptionTag: '',
    isMonthEndQueue: true,
  });
  const [loading, setLoading] = useState(false);

  const handleChange = (field, value) => {
    setForm((f) => ({ ...f, [field]: value }));
  };

  const handleSubmit = async (cb) => {
    if (!form.studentName || !form.idCardNo) {
      cb && cb('请填写学生姓名和身份证号');
      return;
    }
    if (!form.responsiblePerson) {
      cb && cb('请指定责任人');
      return;
    }
    setLoading(true);
    try {
      await onSuccess(form);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <div class="form-row">
        <div class="form-group">
          <label class="required">学生姓名</label>
          <input
            value={form.studentName}
            onInput={(e) => handleChange('studentName', e.target.value)}
            placeholder="请输入学生姓名"
          />
        </div>
        <div class="form-group">
          <label class="required">身份证号</label>
          <input
            value={form.idCardNo}
            onInput={(e) => handleChange('idCardNo', e.target.value)}
            placeholder="请输入身份证号"
          />
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="required">证书类型</label>
          <select value={form.certificateType} onInput={(e) => handleChange('certificateType', e.target.value)}>
            {CERT_TYPES.map((t) => <option key={t}>{t}</option>)}
          </select>
        </div>
        <div class="form-group">
          <label class="required">证书等级</label>
          <select value={form.certificateLevel} onInput={(e) => handleChange('certificateLevel', e.target.value)}>
            {CERT_LEVELS.map((l) => <option key={l}>{l}</option>)}
          </select>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="required">申请日期</label>
          <input
            type="date"
            value={form.applyDate}
            onInput={(e) => handleChange('applyDate', e.target.value)}
          />
        </div>
        <div class="form-group">
          <label class="required">截止时间</label>
          <input
            type="date"
            value={form.deadline}
            onInput={(e) => handleChange('deadline', e.target.value)}
          />
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="required">优先级</label>
          <select value={form.priority} onInput={(e) => handleChange('priority', e.target.value)}>
            {PRIORITIES.map((p) => <option key={p}>{p}</option>)}
          </select>
        </div>
        <div class="form-group">
          <label class="required">责任人</label>
          <select
            value={form.responsiblePerson}
            onInput={(e) => handleChange('responsiblePerson', e.target.value)}
          >
            {users?.filter((u) => u.role === '招生顾问').map((u) => (
              <option key={u.id} value={u.realName}>{u.realName}（{u.role}）</option>
            ))}
          </select>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>异常标签</label>
          <input
            value={form.exceptionTag}
            onInput={(e) => handleChange('exceptionTag', e.target.value)}
            placeholder="（可选）如：材料不全、信息错误等"
          />
        </div>
        <div class="form-group">
          <label>是否加入月底队列</label>
          <select
            value={form.isMonthEndQueue ? 'true' : 'false'}
            onInput={(e) => handleChange('isMonthEndQueue', e.target.value === 'true')}
          >
            <option value="true">是</option>
            <option value="false">否</option>
          </select>
        </div>
      </div>

      <div class="modal-footer" style={{ padding: '12px 0 0', margin: '20px 0 0', borderTop: '1px solid #ebeef5', display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
        <button class="btn btn-default" onClick={onClose} disabled={loading}>取消</button>
        <button class="btn btn-primary" onClick={() => handleSubmit((err) => err && alert(err))} disabled={loading}>
          {loading ? '提交中...' : '新建证书申请单'}
        </button>
      </div>
    </div>
  );
}
