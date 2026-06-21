import { createSignal } from 'solid-js'
import { apiPost } from '../utils/api'

export default function CreateWorkOrder(props) {
  const [title, setTitle] = createSignal('')
  const [description, setDescription] = createSignal('')
  const [ownerName, setOwnerName] = createSignal('')
  const [ownerPhone, setOwnerPhone] = createSignal('')
  const [address, setAddress] = createSignal('')
  const [repairType, setRepairType] = createSignal('水电维修')
  const [msg, setMsg] = createSignal('')

  const submit = async () => {
    if (!title() || !ownerName()) {
      setMsg('❌ 请填写标题和业主姓名')
      return
    }
    setMsg('')
    const res = await apiPost('/workorders', {
      title: title(), description: description(),
      owner_name: ownerName(), owner_phone: ownerPhone(),
      address: address(), repair_type: repairType()
    })
    if (res.status === 200) {
      setMsg(`✅ 创建成功：工单编号 ${res.data.order_no}`)
      setTimeout(props.onClose, 800)
    } else {
      setMsg(`❌ 创建失败：${res.data?.error || res.data}`)
    }
  }

  return (
    <div class="modal-overlay" onClick={(e) => e.target === e.currentTarget && props.onClose()}>
      <div class="modal" style="max-width: 600px;">
        <div class="modal-header">
          <h3>➕ 新建报修工单</h3>
          <button class="modal-close" onClick={props.onClose}>×</button>
        </div>
        <div class="modal-body">
          <div class="two-col-form">
            <div class="form-group">
              <label>标题 *</label>
              <input value={title()} onInput={(e) => setTitle(e.target.value)} placeholder="如：A区3栋201卫生间漏水" />
            </div>
            <div class="form-group">
              <label>报修类型</label>
              <select value={repairType()} onChange={(e) => setRepairType(e.target.value)}>
                <option>水电维修</option>
                <option>公共设施</option>
                <option>电梯维修</option>
                <option>土建维修</option>
                <option>绿化保洁</option>
                <option>其他</option>
              </select>
            </div>
            <div class="form-group">
              <label>业主姓名 *</label>
              <input value={ownerName()} onInput={(e) => setOwnerName(e.target.value)} placeholder="业主姓名" />
            </div>
            <div class="form-group">
              <label>联系电话</label>
              <input value={ownerPhone()} onInput={(e) => setOwnerPhone(e.target.value)} placeholder="手机号码" />
            </div>
            <div class="form-group full">
              <label>地址</label>
              <input value={address()} onInput={(e) => setAddress(e.target.value)} placeholder="如：A区3栋201" />
            </div>
            <div class="form-group full">
              <label>问题描述</label>
              <textarea value={description()} onInput={(e) => setDescription(e.target.value)} rows="4" placeholder="详细描述报修问题" />
            </div>
          </div>
          {msg() && (
            <div style={`margin-top: 10px; padding: 8px 12px; border-radius: 4px; font-size: 13px; ${msg().startsWith('✅') ? 'background:#d1fae5; color:#065f46;' : 'background:#fee2e2; color:#991b1b;'}`}>
              {msg()}
            </div>
          )}
        </div>
        <div class="modal-footer">
          <button class="btn btn-default" onClick={props.onClose}>取消</button>
          <button class="btn btn-primary" onClick={submit} style="width:auto;">提交</button>
        </div>
      </div>
    </div>
  )
}
