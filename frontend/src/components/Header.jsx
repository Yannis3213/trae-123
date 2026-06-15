import { useState } from 'preact/hooks';
import useStore from '../store';

const ROLES = [
  { key: 'manager', label: '客户经理' },
  { key: 'supervisor', label: '运营主管' },
  { key: 'president', label: '支行行长' },
];

export default function Header() {
  const { currentUser, logout, loginByRole } = useStore();
  const [loadingRole, setLoadingRole] = useState('');

  const currentRole = currentUser?.role || 'manager';

  const handleSwitchRole = async (roleKey) => {
    if (roleKey === currentRole) return;
    setLoadingRole(roleKey);
    try {
      await loginByRole(roleKey);
    } catch (e) {
      console.error('切换角色失败:', e);
    }
    setLoadingRole('');
  };

  return (
    <header className="bg-[#1a365d] text-white px-6 py-3 flex items-center justify-between shadow-lg">
      <div className="flex items-center gap-6">
        <h1 className="text-lg font-semibold tracking-wide" style={{ color: '#d69e2e' }}>
          银行网点-月底集中处理贷款申请系统
        </h1>
        <nav className="flex gap-1 ml-4">
          {ROLES.map((role) => (
            <button
              key={role.key}
              onClick={() => handleSwitchRole(role.key)}
              disabled={loadingRole === role.key}
              className={`px-4 py-1.5 rounded-t-lg text-sm font-medium transition-colors disabled:opacity-50 ${
                currentRole === role.key
                  ? 'bg-white text-[#1a365d]'
                  : 'bg-[#2a4a7f] text-gray-300 hover:bg-[#3a5a8f] hover:text-white'
              }`}
            >
              {loadingRole === role.key ? '切换中...' : role.label}
            </button>
          ))}
        </nav>
      </div>
      <div className="flex items-center gap-4">
        {currentUser && (
          <>
            <div className="text-sm">
              <span className="text-gray-400">当前用户：</span>
              <span className="font-medium">{currentUser.display_name || currentUser.username}</span>
              <span className="ml-2 text-xs text-gray-400">
                ({ROLES.find((r) => r.key === currentRole)?.label})
              </span>
            </div>
            <button
              onClick={logout}
              className="px-3 py-1.5 bg-[#e53e3e] hover:bg-[#c53030] text-white text-sm rounded-lg transition-colors"
            >
              退出登录
            </button>
          </>
        )}
      </div>
    </header>
  );
}
