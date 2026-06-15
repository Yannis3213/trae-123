import React, { useState } from 'react';
import { loginWithToken } from '../lib/api.js';
import { AVAILABLE_TOKENS } from '../lib/constants.js';

export default function Login({ onLogin }) {
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user = await loginWithToken(token);
      onLogin(user);
    } catch (err) {
      setError(err.message || '登录失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl shadow-2xl p-8 w-full max-w-md">
      <div className="text-center mb-8">
        <h1 className="text-3xl font-bold text-gray-800 mb-2">小贷公司贷后跟进系统</h1>
        <p className="text-gray-500">月底集中处理贷后跟进单</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">访问令牌 (Token)</label>
          <input
            type="text"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            placeholder="请输入访问令牌"
          />
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading || !token}
          className="w-full bg-gradient-to-r from-blue-600 to-purple-600 text-white py-3 rounded-lg font-medium hover:from-blue-700 hover:to-purple-700 transition disabled:opacity-50"
        >
          {loading ? '登录中...' : '登录系统'}
        </button>
      </form>

      <div className="mt-8">
        <p className="text-sm text-gray-500 mb-3 text-center">演示账号 (点击快速切换身份)：</p>
        <div className="space-y-2">
          {AVAILABLE_TOKENS.map((item, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => handleSubmit({ preventDefault: () => {}, target: { value: item.token } }) || setToken(item.token)}
              className="w-full text-left px-4 py-2 border border-gray-200 rounded-lg hover:bg-blue-50 hover:border-blue-300 transition text-sm"
              onClickCapture={async (e) => {
                e.preventDefault();
                setError('');
                try {
                  const user = await loginWithToken(item.token);
                  onLogin(user);
                } catch (err) {
                  setError(err.message);
                }
              }}
            >
              <span className="font-medium text-gray-700">{item.name}</span>
              <span className="text-gray-400 ml-2 text-xs">{item.token}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
