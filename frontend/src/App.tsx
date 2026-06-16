import { useState, useEffect } from 'preact/hooks';
import { ListPage, DetailPage, AuditLogPage } from './pages/';
import { ToastProvider } from './components/Toast';

type Role = '企业客服' | '工程主管' | '园区经理';

const ROLES: Role[] = ['企业客服', '工程主管', '园区经理'];

function getHashRoute(): string {
  return window.location.hash.slice(1) || '/';
}

function getCurrentRole(): Role {
  return (localStorage.getItem('currentRole') as Role) || '企业客服';
}

function setCurrentRole(role: Role) {
  localStorage.setItem('currentRole', role);
}

export default function App() {
  const [currentRoute, setCurrentRoute] = useState(getHashRoute());
  const [currentRole, setRole] = useState(getCurrentRole());

  useEffect(() => {
    const onHashChange = () => {
      setCurrentRoute(getHashRoute());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const handleRoleChange = (role: Role) => {
    setRole(role);
    setCurrentRole(role);
  };

  const renderPage = () => {
    if (currentRoute === '/' || currentRoute === '') {
      return <ListPage currentRole={currentRole} />;
    }
    const detailMatch = currentRoute.match(/^\/detail\/(.+)$/);
    if (detailMatch) {
      return <DetailPage currentRole={currentRole} id={detailMatch[1]} />;
    }
    if (currentRoute === '/audit') {
      return <AuditLogPage currentRole={currentRole} />;
    }
    return <ListPage currentRole={currentRole} />;
  };

  return (
    <ToastProvider>
      <div class="app">
        <header class="app-header">
          <div class="header-left">
            <h1 class="app-title">产业园物业-月底集中处理访客申请系统</h1>
          </div>
          <div class="header-right">
            <label class="role-label">当前角色：</label>
            <select
              class="role-select"
              value={currentRole}
              onChange={(e: any) => handleRoleChange(e.target.value as Role)}
            >
              {ROLES.map((role) => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
            </select>
          </div>
        </header>
        <nav class="app-nav">
          <a href="#/" class={`nav-link ${currentRoute === '/' || currentRoute === '' ? 'active' : ''}`}>
            访客申请列表
          </a>
          <a href="#/audit" class={`nav-link ${currentRoute === '/audit' ? 'active' : ''}`}>
            审计轨迹
          </a>
        </nav>
        <main class="app-main">{renderPage()}</main>
      </div>
    </ToastProvider>
  );
}
