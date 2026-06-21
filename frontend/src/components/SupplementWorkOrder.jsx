import { createSignal } from 'solid-js'
import { apiPost } from '../utils/api'

export default function SupplementWorkOrder(props) {
  const [title, setTitle] = createSignal('')
  const [description, setDescription] = createSignal('')
  const [ownerName, setOwnerName] = createSignal('')
  const [ownerPhone, setOwnerPhone] = createSignal('')
  const [address, setAddress] = createSignal('')
  const [repairType, setRepairType] = createSignal('')
  const [supplement, setSupplement] = createSignal('')
  const [remark, setRemark] = createSignal('')
  const [msg, setMsg] = createSignal('')

  const submit = async () => {
    setMsg('')
    const res = await apiPost('/workorders', {
      work_order_id: props.order.id,
      version: props.order.version,
      title: title(), description: description(),
      owner_name: ownerName(), owner_phone: ownerPhone(),
      address: address(), repair_type: repairType(),
      supplement: supplement(), remark: remark()
    }, 'PUT')
    if (res.status === 200) {
      setMsg('✅ 补正/补录成功')
      setTimeout(props.onClose, 800)
    } else {
      setMsg(`❌ 操作失败：${res.data?.error || res.data}`)
    }
  }

  return (
    <div class="modal-overlay" onClick={(e) => e.target === e.currentTarget && props.onClose()}>
      <div class="modal" style="max-width: 700px;">
        <div class="modal-header">
          <h3>✏️ 工单补正 / 补录 - {props.order.order_no}</h3>
          <button class="modal-close" onClick={props.onClose}>×</button>
        </div>
        <div class="modal-body">
          <div style="background:#eff6ff; padding:10px 14px; border-radius:6px; margin-bottom:16px; font-size:13px; color:#1e3a8a;">
            💡 补正用于修正已有字段（如业主电话、地址等）；补录用于追加说明材料（如补充配件信息、现场照片说明等）。所有操作均会写入审计轨迹并在详情中单独展示。
          </div>

          <div class="section-title" style="margin-top:0;">补正（修改已有字段，留空则不修改）</div>
          <div class="two-col-form">
            <div class="form-group">
              <label>标题</label>
              <input value={title()} onInput={(e) => setTitle(e.target.value)} placeholder={`当前：${props.order.title}`} />
            </div>
            <div class="form-group">
              <label>报修类型</label>
              <select value={repairType()} onChange={(e) => setRepairType(e.target.value)}>
                <option value="">不修改</option>
                <option>水电维修</option>
                <option>公共设施</option>
                <option>电梯维修</option>
                <option>土建维修</option>
                <option>绿化保洁</option>
              </select>
            </div>
            <div class="form-group">
              <label>业主姓名</label>
              <input value={ownerName()} onInput={(e) => setOwnerName(e.target.value)} placeholder={`当前：${props.order.owner_name}`} />
            </div>
            <div class="form-group">
              <label>联系电话</label>
              <input value={ownerPhone()} onInput={(e) => setOwnerPhone(e.target.value)} placeholder={`当前：${props.order.owner_phone}`} />
            </div>
            <div class="form-group full">
              <label>地址</label>
              <input value={address()} onInput={(e) => setAddress(e.target.value)} placeholder={`当前：${props.order.address}`} />
            </div>
            <div class="form-group full">
              <label>描述</label>
              <textarea value={description()} onInput={(e) => setDescription(e.target.value)} rows="2" placeholder={`当前：${props.order.description}`} />
            </div>
          </div>

          <div class="section-title">补录（追加材料说明）</div>
          <div class="form-group">
            <label>补充说明内容</label>
            <textarea value={supplement()} onInput={(e) => setSupplement(e.target.value)} rows="4" placeholder="如：现场补充信息、配件型号、协调进展等..." />
          </div>
          <div class="form-group">
            <label>备注</label>
            <input value={remark()} onInput={(e) => setRemark(e.target.value)} placeholder="本次修改备注" />
          </div>

          {msg() && (
            <div style={`margin-top: 10px; padding: 8px 12px; border-radius: 4px; font-size: 13px; ${msg().startsWith('✅') ? 'background:#d1fae5; color:#065f46;' : 'background:#fee2e2; color:#991b1b;'}`}>
              {msg()}
            </div>
          )}
        </div>
        <div class="modal-footer">
          <button class="btn btn-default" onClick={props.onClose}>取消</button>
          <button class="btn btn-primary" onClick={submit} style="width:auto;">提交补正/补录</button>
        </div>
      </div>
    </div>
  )
}
