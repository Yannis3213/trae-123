import { createSignal, Show } from 'solid-js';
import { useApp } from './store';
import { api } from './api';

export default function CreateRequisition(props) {
  const store = useApp();
  const [form, setForm] = createSignal({
    title: '',
    store_name: store.user()?.store_name || '',
    responsible_person: store.user()?.display_name || '',
    responsible_person_id: store.user()?.id || '',
    priority: 'medium',
    deadline: '',
    inspection_category: '',
    inspection_items: '',
    rectification_items: '',
    review_items: '',
    evidence_urls: '[]',
  });

  const handleSubmit = async () => {
    const f = form();
    if (!f.title || !f.store_name || !f.deadline || !f.inspection_items) {
      props.showToast('请填写必填字段（标题、门店、截止时间、巡检问题）', 'warning');
      return;
    }
    const deadlineFull = f.deadline.includes('T') ? f.deadline : f.deadline + 'T23:59:59';
    const data = { ...f, deadline: deadlineFull };
    const result = await api.createRequisition(data);
    if (result.err) {
      props.showToast(result.err, 'error');
    } else {
      props.showToast('创建成功', 'success');
      store.triggerRefresh();
      props.onClose();
    }
  };

  const updateForm = (field, value) => {
    setForm(prev => ({ ...prev, [field]: value }));
  };

  return (
    <div class="modal-overlay" onClick={props.onClose}>
      <div class="modal" style="width:640px" onClick={(e) => e.stopPropagation()}>
        <h3>新建巡检整改单</h3>
        <div class="form-grid">
          <div class="form-group full">
            <label>标题 *</label>
            <input type="text" value={form().title} onInput={(e) => updateForm('title', e.target.value)} placeholder="如：后厨卫生巡检整改" />
          </div>
          <div class="form-group">
            <label>门店名称 *</label>
            <input type="text" value={form().store_name} onInput={(e) => updateForm('store_name', e.target.value)} />
          </div>
          <div class="form-group">
            <label>责任人</label>
            <input type="text" value={form().responsible_person} onInput={(e) => updateForm('responsible_person', e.target.value)} />
          </div>
          <div class="form-group">
            <label>优先级</label>
            <select value={form().priority} onChange={(e) => updateForm('priority', e.target.value)}>
              <option value="critical">紧急</option>
              <option value="high">高</option>
              <option value="medium">中</option>
              <option value="low">低</option>
            </select>
          </div>
          <div class="form-group">
            <label>截止时间 *</label>
            <input type="date" value={form().deadline} onInput={(e) => updateForm('deadline', e.target.value)} />
          </div>
          <div class="form-group full">
            <label>巡检类别</label>
            <input type="text" value={form().inspection_category} onInput={(e) => updateForm('inspection_category', e.target.value)} placeholder="如：后厨卫生、食品安全" />
          </div>
          <div class="form-group full">
            <label>巡检问题描述 *</label>
            <textarea value={form().inspection_items} onInput={(e) => updateForm('inspection_items', e.target.value)} placeholder="逐条描述巡检发现的问题" />
          </div>
          <div class="form-group full">
            <label>整改措施</label>
            <textarea value={form().rectification_items} onInput={(e) => updateForm('rectification_items', e.target.value)} placeholder="逐条描述对应整改措施" />
          </div>
          <div class="form-group full">
            <label>证据文件（JSON 数组格式）</label>
            <textarea value={form().evidence_urls} onInput={(e) => updateForm('evidence_urls', e.target.value)} placeholder='["evidence_1.jpg","evidence_2.jpg"]' style="min-height:60px" />
          </div>
        </div>
        <div class="modal-actions">
          <button class="btn" onClick={props.onClose}>取消</button>
          <button class="btn btn-primary" onClick={handleSubmit}>创建</button>
        </div>
      </div>
    </div>
  );
}
