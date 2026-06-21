import { createSignal } from 'solid-js'

export default function LoginPage(props) {
  const [username, setUsername] = createSignal('')
  const [password, setPassword] = createSignal('')
  const [error, setError] = createSignal('')
  const [loading, setLoading] = createSignal(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    const ok = await props.onLogin(username(), password())
    setLoading(false)
    if (!ok) setError('用户名或密码错误')
  }

  const quickLogin = async (uname) => {
    setUsername(uname)
    setPassword('123456')
    setLoading(true)
    const ok = await props.onLogin(uname, '123456')
    setLoading(false)
    if (!ok) setError('登录失败')
  }

  return (
    <div class="login-page">
      <div class="login-card">
        <h2>物业服务中心</h2>
        <p class="sub">历史记录追溯报修工单系统</p>
        <form onSubmit={handleSubmit}>
          <div class="form-group">
            <label>用户名</label>
            <input value={username()} onInput={(e) => setUsername(e.target.value)} placeholder="请输入用户名" />
          </div>
          <div class="form-group">
            <label>密码</label>
            <input type="password" value={password()} onInput={(e) => setPassword(e.target.value)} placeholder="请输入密码" />
          </div>
          {error() && <div style="color:#dc2626; margin-bottom: 12px; font-size:13px;">{error()}</div>}
          <button class="btn btn-primary" disabled={loading()}>
            {loading() ? '登录中...' : '登 录'}
          </button>
        </form>
        <div class="demo-users">
          <h4>演示账号（密码均为 123456）</h4>
          <ul>
            <li><span class="uname">registrar</span> - 赵登记（报修登记员） - 发起/补正工单</li>
            <li><span class="uname">auditor</span> - 钱审核（报修审核主管） - 审核办理派单</li>
            <li><span class="uname">reviewer</span> - 孙复核（物业服务中心复核负责人） - 复核归档</li>
            <li><span class="uname">steward</span> - 周管家（客服管家） - 补齐材料</li>
            <li><span class="uname">supervisor</span> - 吴维修（维修主管） - 维修办理</li>
            <li><span class="uname">manager</span> - 郑项目（项目经理） - 收口完工</li>
          </ul>
        </div>
        <div style="margin-top: 16px; display: flex; gap: 6px; flex-wrap: wrap;">
          <button class="btn btn-sm btn-default" onClick={() => quickLogin('registrar')}>快速登录：报修登记员</button>
          <button class="btn btn-sm btn-default" onClick={() => quickLogin('auditor')}>报修审核主管</button>
          <button class="btn btn-sm btn-default" onClick={() => quickLogin('reviewer')}>复核负责人</button>
          <button class="btn btn-sm btn-default" onClick={() => quickLogin('steward')}>客服管家</button>
          <button class="btn btn-sm btn-default" onClick={() => quickLogin('supervisor')}>维修主管</button>
          <button class="btn btn-sm btn-default" onClick={() => quickLogin('manager')}>项目经理</button>
        </div>
      </div>
    </div>
  )
}
