import React, { useState } from 'react';
import { loginWithToken } from '../lib/api.js';
import { AVAILABLE_TOKENS } from '../lib/constants.js';

export default function Login({ onLogin }) {
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const doLogin = async (t) => {
    setError('');
    setLoading(true);
    try {
      const user = await loginWithToken(t);
      onLogin(user);
    } catch (err) {
      setError(err.message || '登录失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 p-6">
      <div className="bg-white rounded-2xl shadow-2xl p-8 w-full max-w-md">
        <div className="text-center mb-8">
          <div className="text-5xl mb-4">🏦</div>
          <h1 className="text-2xl font-bold text-gray-800 mb-2">小贷公司贷后跟进系统</h1>
          <p className="text-gray-500 text-sm">月底集中处理贷后跟进单</p>
        </div>

        <div className="mb-6">
          <label className="block text-sm font-medium text-gray-700 mb-2">访问令牌 Token</label>
          <div className="flex gap-2">
            <input
              type="text"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              className="flex-1 px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              placeholder="输入访问令牌"
            />
            <button
              onClick={() => doLogin(token)}
              disabled={loading || !token}
              className="px-5 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition disabled:opacity-50"
            >
              登录
            </button>
          </div>
        </div>

        {error && (
          <div className="mb-4 bg-red-50 border border-red-200 text-red-700 px-4 py-2.5 rounded-lg text-sm">
            {error}
          </div>
        )}

        <div className="border-t border-gray-100 pt-5">
          <p className="text-sm text-gray-500 mb-3 text-center font-medium">演示账号（点击快速切换身份）</p>
          <div className="space-y-2">
            {AVAILABLE_TOKENS.map((item, idx) => (
              <button
                key={idx}
                onClick={() => doLogin(item.token)}
                className="w-full text-left px-4 py-2.5 border border-gray-200 rounded-lg hover:bg-blue-50 hover:border-blue-300 transition text-sm flex items-center justify-between group"
              >
                <span className="text-gray-700 font-medium">{item.name}</span>
                <span className="text-xs text-gray-400 group-hover:text-blue-500 font-mono">{item.token}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
