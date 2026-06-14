import { useState, useEffect } from 'react';
import { useNavigate } from '@remix-run/react';
import { useAuth } from '~/context/auth';

const DEMO_USERS = [
  { username: 'inspector1', name: '张三', role: '站点巡检员' },
  { username: 'inspector2', name: '李四', role: '站点巡检员' },
  { username: 'engineer1', name: '王五', role: '运维工程师' },
  { username: 'engineer2', name: '赵六', role: '运维工程师' },
  { username: 'manager1', name: '钱七', role: '区域负责人' },
];

export default function Login() {
  const [selectedUser, setSelectedUser] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();
  const { login, currentUser, isLoading: authLoading } = useAuth();

  useEffect(() => {
    if (currentUser && !authLoading) {
      navigate('/analyses');
    }
  }, [currentUser, authLoading, navigate]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) {
      setError('请选择登录用户');
      return;
    }
    setError('');
    setIsLoading(true);
    try {
      await login(selectedUser);
      navigate('/analyses');
    } catch (err: any) {
      setError(err.message || '登录失败');
    } finally {
      setIsLoading(false);
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-gray-600">加载中...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-green-50 to-blue-50 py-12 px-4">
      <div className="max-w-md w-full">
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-green-600 rounded-xl mx-auto mb-4 flex items-center justify-center">
            <svg className="w-10 h-10 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">
            光伏运维公司
          </h1>
          <h2 className="text-xl font-semibold text-gray-700 mb-2">
            月底集中处理发电分析单系统
          </h2>
          <p className="text-gray-500 text-sm">
            请选择您的身份登录系统
          </p>
        </div>

        <div className="card p-6">
          {error && (
            <div className="alert alert-error">
              {error}
            </div>
          )}

          <form onSubmit={handleLogin}>
            <div className="mb-6">
              <label className="label">选择登录用户</label>
              <div className="space-y-2">
                {DEMO_USERS.map((user) => (
                  <label
                    key={user.username}
                    className={`flex items-center p-3 border rounded-lg cursor-pointer transition-colors ${
                      selectedUser === user.username
                        ? 'border-green-500 bg-green-50'
                        : 'border-gray-200 hover:border-green-300'
                    }`}
                  >
                    <input
                      type="radio"
                      name="user"
                      value={user.username}
                      checked={selectedUser === user.username}
                      onChange={(e) => setSelectedUser(e.target.value)}
                      className="mr-3 accent-green-600"
                    />
                    <div className="flex-1">
                      <div className="font-medium text-gray-900">{user.name}</div>
                      <div className="text-sm text-gray-500">{user.role}</div>
                    </div>
                    <div className="text-xs text-gray-400">ID: {user.username}</div>
                  </label>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading || !selectedUser}
              className="btn btn-primary w-full"
            >
              {isLoading ? '登录中...' : '登录系统'}
            </button>
          </form>

          <div className="mt-6 p-4 bg-blue-50 rounded-lg">
            <h4 className="font-medium text-blue-800 mb-2">演示数据说明</h4>
            <ul className="text-sm text-blue-700 space-y-1">
              <li>• 正常流转：单据齐全，可顺利通过全流程</li>
              <li>• 缺材料：缺少必备证据，提交时会被拦截</li>
              <li>• 逾期：已超过办理期限，需特殊处理</li>
              <li>• 退回补正：被上级退回，需补正后重提</li>
            </ul>
          </div>
        </div>

        <div className="text-center mt-6 text-sm text-gray-500">
          <p>前端端口: 3010 | 后端端口: 8010</p>
        </div>
      </div>
    </div>
  );
}
