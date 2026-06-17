import { useState } from 'react';
import { Form, useNavigate } from '@remix-run/react';
import { useAuth } from '~/lib/auth-context';
import { ROLE_NAMES, ROLE_DESC, RoleType } from '~/lib/constants';
import { toast } from '~/components/Toast';

const ACCOUNT_PRESETS: { username: string; password: string; role: RoleType; name: string; }[] = [
  { username: 'zhanshang', password: '123456', role: 'registrar', name: '张展商' },
  { username: 'liwenjian', password: '123456', role: 'supervisor', name: '李文建' },
  { username: 'wangxiangmu', password: '123456', role: 'reviewer', name: '王项目' },
];

export default function Login() {
  const navigate = useNavigate();
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      toast.warning('请输入用户名和密码');
      return;
    }
    setLoading(true);
    const result = await login(username.trim(), password.trim());
    setLoading(false);
    if (result.success) {
      toast.success(result.message);
      setTimeout(() => navigate('/approvals'), 300);
    } else {
      toast.error(result.message);
    }
  };

  const quickLogin = async (preset: typeof ACCOUNT_PRESETS[0]) => {
    setUsername(preset.username);
    setPassword(preset.password);
    setLoading(true);
    const result = await login(preset.username, preset.password);
    setLoading(false);
    if (result.success) {
      toast.success(`已登录为「${preset.name}(${ROLE_NAMES[preset.role]})」`);
      setTimeout(() => navigate('/approvals'), 400);
    } else {
      toast.error(result.message);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-50 p-6">
      <div className="w-full max-w-5xl flex bg-white rounded-2xl shadow-2xl overflow-hidden border border-slate-200/60">
        <div className="hidden lg:flex w-1/2 bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-600 p-10 flex-col justify-between text-white">
          <div>
            <div className="w-14 h-14 bg-white/15 rounded-2xl flex items-center justify-center backdrop-blur mb-6 text-2xl">
              🏛
            </div>
            <h1 className="text-2xl font-bold leading-snug mb-3">
              展会主办方<br/>月底集中处理搭建审批单系统
            </h1>
            <p className="text-sm text-white/80 leading-6">
              展商服务维护入口数据 · 搭建审核核对过程 · 项目负责人确认结果
            </p>
          </div>
          <div className="space-y-4 text-sm">
            <div className="flex items-start gap-3 p-3 bg-white/10 rounded-xl backdrop-blur">
              <span className="text-lg">📋</span>
              <div>
                <div className="font-semibold">三类岗位闭环流程</div>
                <div className="text-white/75 text-xs mt-1">搭建审批登记员 → 搭建审批审核主管 → 展会主办方复核负责人</div>
              </div>
            </div>
            <div className="flex items-start gap-3 p-3 bg-white/10 rounded-xl backdrop-blur">
              <span className="text-lg">⏰</span>
              <div>
                <div className="font-semibold">到期预警分级</div>
                <div className="text-white/75 text-xs mt-1">正常 / 临期（2天内）/ 逾期，超时落到责任人</div>
              </div>
            </div>
            <div className="flex items-start gap-3 p-3 bg-white/10 rounded-xl backdrop-blur">
              <span className="text-lg">🔍</span>
              <div>
                <div className="font-semibold">全链路审计轨迹</div>
                <div className="text-white/75 text-xs mt-1">操作留痕 · 状态同步 · 刷新不打架</div>
              </div>
            </div>
          </div>
        </div>

        <div className="w-full lg:w-1/2 p-8 lg:p-10">
          <div className="lg:hidden mb-8 text-center">
            <div className="w-14 h-14 bg-blue-600 rounded-2xl mx-auto flex items-center justify-center text-white text-2xl mb-3">🏛</div>
            <h1 className="text-xl font-bold text-slate-800">展会主办方-月底集中处理搭建审批单系统</h1>
          </div>

          <h2 className="text-xl font-bold text-slate-800 mb-1">欢迎登录</h2>
          <p className="text-sm text-slate-500 mb-7">请使用演示账号或输入您的账户信息</p>

          <Form onSubmit={handleLogin} className="space-y-5">
            <div>
              <label className="label">用户名</label>
              <input
                className="input"
                placeholder="请输入用户名"
                value={username}
                onChange={e => setUsername(e.target.value)}
                autoFocus
              />
            </div>
            <div>
              <label className="label">密码</label>
              <input
                type="password"
                className="input"
                placeholder="请输入密码"
                value={password}
                onChange={e => setPassword(e.target.value)}
              />
            </div>

            <button type="submit" disabled={loading} className="btn-primary w-full h-11 text-base">
              {loading ? '登录中...' : '登 录'}
            </button>
          </Form>

          <div className="mt-7 pt-6 border-t border-dashed border-slate-200">
            <p className="text-xs font-medium text-slate-500 mb-3">🧪 演示账号（点击快速登录）</p>
            <div className="space-y-2">
              {ACCOUNT_PRESETS.map(p => (
                <button
                  key={p.username}
                  type="button"
                  onClick={() => quickLogin(p)}
                  className="w-full text-left p-3 rounded-lg border border-slate-200 hover:border-blue-400 hover:bg-blue-50/60 transition group"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-gradient-to-br from-blue-500 to-indigo-500 text-white flex items-center justify-center text-sm font-medium">
                        {p.name.charAt(0)}
                      </div>
                      <div>
                        <div className="text-sm font-medium text-slate-800 group-hover:text-blue-700">
                          {p.name}
                          <span className="ml-2 text-xs font-normal text-slate-400">({p.username} / 123456)</span>
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-100 mr-1.5">{ROLE_NAMES[p.role]}</span>
                          {ROLE_DESC[p.role]}
                        </div>
                      </div>
                    </div>
                    <span className="text-slate-300 group-hover:text-blue-500 transition">→</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
