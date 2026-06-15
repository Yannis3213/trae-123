import React, { useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { loginWithToken, clearUser } from '../lib/api.js';
import { AVAILABLE_TOKENS, ROLE_NAMES } from '../lib/constants.js';

export default function Header({ user, onLogout, onSwitch }) {
  const navigate = useNavigate();
  const [showSwitcher, setShowSwitcher] = useState(false);
  const [switchError, setSwitchError] = useState('');

  const handleSwitchUser = async (token) => {
    setSwitchError('');
    try {
      const u = await loginWithToken(token);
      localStorage.setItem('auth_token', u.token);
      localStorage.setItem('current_user', JSON.stringify(u));
      setShowSwitcher(false);
      window.dispatchEvent(new Event('user-updated'));
      navigate({ to: '/' });
    } catch (err) {
      setSwitchError(err.message);
    }
  };

  return (
    <header className="bg-white shadow-sm border-b border-gray-200 sticky top-0 z-40">
      <div className="max-w-7xl mx-auto px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-6">
          <Link
            to="/"
            className="text-lg font-bold text-gray-800 flex items-center gap-2"
          >
            <span className="text-2xl">🏦</span>
            贷后跟进单处理系统
          </Link>
          <nav className="flex gap-1">
            <Link
              to="/"
              className="px-4 py-2 text-sm rounded-lg font-medium text-gray-600 hover:bg-gray-100 transition"
              activeProps={{ className: 'px-4 py-2 text-sm rounded-lg font-medium bg-blue-50 text-blue-700 transition' }}
              activeOptions={{ exact: true }}
            >
              跟进单列表
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-4 relative">
          <div className="text-right">
            <div className="text-sm font-semibold text-gray-800">{user?.name}</div>
            <div className="text-xs text-gray-500">{ROLE_NAMES[user?.role] || user?.role}</div>
          </div>
          <div className="relative">
            <button
              onClick={() => setShowSwitcher(!showSwitcher)}
              className="px-4 py-2 bg-blue-50 text-blue-700 text-sm rounded-lg hover:bg-blue-100 font-medium transition"
            >
              切换身份
            </button>
            {showSwitcher && (
              <div className="absolute right-0 top-full mt-2 w-80 bg-white rounded-xl shadow-2xl border border-gray-100 z-50 p-4">
                <div className="text-sm font-semibold text-gray-700 mb-3">选择身份</div>
                {switchError && <div className="text-red-600 text-xs mb-2">{switchError}</div>}
                <div className="space-y-1 max-h-72 overflow-y-auto">
                  {AVAILABLE_TOKENS.map((t, i) => (
                    <button
                      key={i}
                      onClick={() => handleSwitchUser(t.token)}
                      className="w-full text-left px-3 py-2 rounded-lg hover:bg-blue-50 text-sm flex justify-between items-center transition"
                    >
                      <span className="text-gray-700">{t.name}</span>
                      {t.token === user?.token && (
                        <span className="text-green-600 text-xs font-medium">✓ 当前</span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
          <button
            onClick={() => { clearUser(); onLogout(); }}
            className="px-4 py-2 bg-gray-100 text-gray-700 text-sm rounded-lg hover:bg-gray-200 font-medium transition"
          >
            退出
          </button>
        </div>
      </div>
    </header>
  );
}
