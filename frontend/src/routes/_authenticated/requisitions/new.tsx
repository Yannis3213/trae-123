import React, { useState, useEffect } from 'react';
import { createFileRoute, useNavigate, Link, useSearch } from '@tanstack/react-router';
import { api } from '../../../lib/api';
import { useAuth } from '../../../lib/auth';

interface RequisitionItemForm {
  item_code: string;
  item_name: string;
  specification: string;
  unit: string;
  requested_qty: number;
}

const defaultItems: RequisitionItemForm[] = [
  { item_code: '', item_name: '', specification: '', unit: '个', requested_qty: 1 },
];

const sampleItems = [
  { code: 'CON-001', name: '隐形眼镜护理液', spec: '500ml', unit: '瓶' },
  { code: 'CON-002', name: '人工晶状体', spec: '多焦点 22D', unit: '个' },
  { code: 'CON-003', name: '眼科手术缝合线', spec: '10-0', unit: '根' },
  { code: 'CON-004', name: '眼压计耗材盒', spec: '一次性', unit: '盒' },
  { code: 'CON-005', name: '验光镜片组', spec: '±25D 套装', unit: '套' },
  { code: 'CON-006', name: '裂隙灯灯泡', spec: '12V 30W', unit: '个' },
  { code: 'CON-007', name: '散瞳眼药水', spec: '5ml', unit: '瓶' },
  { code: 'CON-008', name: '人工泪液', spec: '10ml', unit: '瓶' },
];

export const Route = createFileRoute('/_authenticated/requisitions/new')({
  component: NewRequisitionPage,
});

function NewRequisitionPage() {
  const navigate = useNavigate();
  const search = useSearch({ from: '/_authenticated/requisitions/new' });
  const { user } = useAuth();
  const [remark, setRemark] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [items, setItems] = useState<RequisitionItemForm[]>(defaultItems);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [editData, setEditData] = useState<any>(null);

  const editId = (search as any)?.edit;

  useEffect(() => {
    if (editId) {
      loadEditData(editId);
    }
  }, [editId]);

  const loadEditData = async (id: string) => {
    try {
      const data = await api.getRequisition(id);
      setEditData(data);
      setRemark(data.remark || '');
      setDueDate(data.due_date ? data.due_date.slice(0, 10) : '');
      if (data.items && data.items.length > 0) {
        setItems(
          data.items.map((item: any) => ({
            item_code: item.item_code,
            item_name: item.item_name,
            specification: item.specification,
            unit: item.unit,
            requested_qty: item.requested_qty,
          }))
        );
      }
    } catch (err: any) {
      setError(err.message || '加载失败');
    }
  };

  const handleAddItem = () => {
    setItems([...items, { item_code: '', item_name: '', specification: '', unit: '个', requested_qty: 1 }]);
  };

  const handleRemoveItem = (index: number) => {
    if (items.length === 1) return;
    setItems(items.filter((_, i) => i !== index));
  };

  const handleItemChange = (index: number, field: keyof RequisitionItemForm, value: any) => {
    const newItems = [...items];
    (newItems[index] as any)[field] = value;

    if (field === 'item_code') {
      const sample = sampleItems.find((s) => s.code === value);
      if (sample) {
        newItems[index].item_name = sample.name;
        newItems[index].specification = sample.spec;
        newItems[index].unit = sample.unit;
      }
    }

    setItems(newItems);
  };

  const validateForm = (): string | null => {
    if (!items.length) return '请至少添加一项耗材';

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (!item.item_code.trim()) return `第 ${i + 1} 项：耗材编码不能为空`;
      if (!item.item_name.trim()) return `第 ${i + 1} 项：耗材名称不能为空`;
      if (item.requested_qty <= 0) return `第 ${i + 1} 项：数量必须大于 0`;
    }

    return null;
  };

  const handleSaveDraft = async () => {
    const err = validateForm();
    if (err) {
      setError(err);
      return;
    }

    setLoading(true);
    setError('');
    try {
      const data: any = {
        items,
        remark: remark || null,
        due_date: dueDate || null,
        status: 'draft',
      };

      let result: any;
      if (editId) {
        result = await api.updateRequisition(editId, data);
      } else {
        result = await api.createRequisition(data);
      }

      navigate({ to: '/requisitions/$id', params: { id: String(result.id) } });
    } catch (err: any) {
      setError(err.message || '保存失败');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async () => {
    const err = validateForm();
    if (err) {
      setError(err);
      return;
    }

    setLoading(true);
    setError('');
    try {
      let result: any;

      if (editId && editData?.status === 'returned_for_correction') {
        result = await api.resubmitRequisition(editId, remark, items);
        navigate({ to: '/requisitions/$id', params: { id: String(editId) } });
      } else if (editId) {
        await api.updateRequisition(editId, {
          items,
          remark: remark || null,
          due_date: dueDate || null,
        });
        result = await api.submitRequisition(editId, remark);
        navigate({ to: '/requisitions/$id', params: { id: String(editId) } });
      } else {
        const created: any = await api.createRequisition({
          items,
          remark: remark || null,
          due_date: dueDate || null,
        });
        result = await api.submitRequisition(created.id, remark);
        navigate({ to: '/requisitions/$id', params: { id: String(created.id) } });
      }
    } catch (err: any) {
      setError(err.message || '提交失败');
    } finally {
      setLoading(false);
    }
  };

  const pageTitle = editId
    ? editData?.status === 'returned_for_correction'
      ? '补正申领单'
      : '编辑申领单'
    : '新建申领单';

  return (
    <div>
      <Link to="/dashboard" className="back-link">
        ← 返回列表
      </Link>

      {error && <div className="login-error" style={{ marginBottom: '16px' }}>{error}</div>}

      <div className="detail-header">
        <h2 style={{ fontSize: '20px', marginBottom: '20px' }}>{pageTitle}</h2>

        <div className="form-row">
          <div className="form-group" style={{ flex: 1 }}>
            <label>期望完成日期</label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </div>
        </div>

        <div className="form-group">
          <label>备注</label>
          <textarea
            value={remark}
            onChange={(e) => setRemark(e.target.value)}
            placeholder="请输入备注信息（可选）"
            rows={3}
          />
        </div>
      </div>

      <div className="detail-section">
        <div className="detail-section-header">
          <h3>耗材明细</h3>
          <span style={{ fontSize: '13px', color: '#6b7280' }}>共 {items.length} 项</span>
        </div>
        <div className="detail-section-body">
          <div className="items-list">
            <div className="items-list-header">
              <span style={{ width: '120px' }}>耗材编码</span>
              <span style={{ flex: 1 }}>名称 / 规格</span>
              <span style={{ width: '80px', textAlign: 'right' }}>数量</span>
              <span style={{ width: '50px' }}></span>
            </div>
            {items.map((item, index) => (
              <div key={index} className="item-row">
                <div style={{ width: '120px' }}>
                  <select
                    value={item.item_code}
                    onChange={(e) => handleItemChange(index, 'item_code', e.target.value)}
                    style={{
                      width: '100%',
                      padding: '6px 8px',
                      border: '1px solid #d1d5db',
                      borderRadius: '6px',
                      fontSize: '13px',
                    }}
                  >
                    <option value="">选择编码</option>
                    {sampleItems.map((s) => (
                      <option key={s.code} value={s.code}>
                        {s.code}
                      </option>
                    ))}
                  </select>
                </div>
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <input
                    type="text"
                    value={item.item_name}
                    onChange={(e) => handleItemChange(index, 'item_name', e.target.value)}
                    placeholder="耗材名称"
                    style={{
                      padding: '6px 8px',
                      border: '1px solid #d1d5db',
                      borderRadius: '6px',
                      fontSize: '13px',
                    }}
                  />
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <input
                      type="text"
                      value={item.specification}
                      onChange={(e) => handleItemChange(index, 'specification', e.target.value)}
                      placeholder="规格"
                      style={{
                        flex: 1,
                        padding: '6px 8px',
                        border: '1px solid #d1d5db',
                        borderRadius: '6px',
                        fontSize: '13px',
                      }}
                    />
                    <select
                      value={item.unit}
                      onChange={(e) => handleItemChange(index, 'unit', e.target.value)}
                      style={{
                        width: '80px',
                        padding: '6px 8px',
                        border: '1px solid #d1d5db',
                        borderRadius: '6px',
                        fontSize: '13px',
                      }}
                    >
                      <option value="个">个</option>
                      <option value="瓶">瓶</option>
                      <option value="盒">盒</option>
                      <option value="套">套</option>
                      <option value="根">根</option>
                    </select>
                  </div>
                </div>
                <div style={{ width: '80px' }}>
                  <input
                    type="number"
                    value={item.requested_qty}
                    onChange={(e) => handleItemChange(index, 'requested_qty', parseInt(e.target.value) || 0)}
                    min="1"
                    style={{
                      width: '100%',
                      padding: '6px 8px',
                      border: '1px solid #d1d5db',
                      borderRadius: '6px',
                      fontSize: '13px',
                      textAlign: 'right',
                    }}
                  />
                </div>
                <div style={{ width: '50px', textAlign: 'center' }}>
                  <button
                    className="remove-btn"
                    onClick={() => handleRemoveItem(index)}
                    disabled={items.length === 1}
                    style={{ opacity: items.length === 1 ? 0.3 : 1, cursor: items.length === 1 ? 'not-allowed' : 'pointer' }}
                  >
                    ×
                  </button>
                </div>
              </div>
            ))}
          </div>
          <button className="add-item-btn" onClick={handleAddItem}>
            + 添加耗材项
          </button>
        </div>
      </div>

      <div className="detail-section" style={{ padding: 0 }}>
        <div className="action-bar">
          <button
            className="btn btn-secondary"
            onClick={() => navigate({ to: '/dashboard' })}
          >
            取消
          </button>
          {(!editId || editData?.status === 'draft') && (
            <button
              className="btn btn-secondary"
              onClick={handleSaveDraft}
              disabled={loading}
            >
              {loading ? '保存中...' : '保存草稿'}
            </button>
          )}
          <button
            className="btn btn-primary"
            onClick={handleSubmit}
            disabled={loading}
          >
            {loading ? '提交中...' : editId && editData?.status === 'returned_for_correction' ? '重新提交' : '提交核验'}
          </button>
        </div>
      </div>
    </div>
  );
}
