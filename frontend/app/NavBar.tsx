'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useUser } from './UserContext';

export default function NavBar() {
  const pathname = usePathname();
  const { currentUser, allUsers, setCurrentUser, loading } = useUser();

  const isActive = (path: string) => {
    if (path === '/') return pathname === '/';
    return pathname?.startsWith(path);
  };

  return (
    <nav className="nav-bar">
      <div className="nav-brand">便利店连锁-排班记录系统</div>
      <div className="nav-links">
        <Link href="/" className={`nav-link ${isActive('/') && pathname === '/' ? 'active' : ''}`}>
          首页
        </Link>
        <Link href="/records" className={`nav-link ${isActive('/records') ? 'active' : ''}`}>
          排班记录
        </Link>
        <Link href="/batch-result" className={`nav-link ${isActive('/batch-result') ? 'active' : ''}`}>
          批量结果
        </Link>
      </div>
      <div className="nav-right">
        <div className="role-switcher">
          <span style={{ fontSize: '13px', opacity: 0.8 }}>当前角色:</span>
          <select
            className="role-select"
            value={currentUser?.username || ''}
            onChange={(e) => {
              const user = allUsers.find(u => u.username === e.target.value);
              if (user) setCurrentUser(user);
            }}
            disabled={loading}
          >
            {allUsers.map(user => (
              <option key={user.username} value={user.username}>
                {user.real_name} - {user.role_name}
              </option>
            ))}
          </select>
        </div>
      </div>
    </nav>
  );
}
