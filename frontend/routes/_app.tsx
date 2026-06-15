import { type AppProps } from "$fresh/server.ts";

export default function App({ Component, route, state }: AppProps) {
  const currentPath = route;
  
  const navItems = [
    { path: "/", label: "政策兑现单列表", icon: "📋" },
    { path: "/batch-import", label: "批量导入", icon: "📥" },
    { path: "/batch-results", label: "批量结果", icon: "📊" },
    { path: "/audit", label: "审计轨迹", icon: "📝" },
  ];

  const script = `
    window.getCurrentUser = function() {
      try {
        return JSON.parse(localStorage.getItem('user') || 'null');
      } catch {
        return null;
      }
    };
    
    window.checkAuth = function() {
      const user = window.getCurrentUser();
      if (!user && !window.location.pathname.includes('/login')) {
        window.location.href = '/login';
      }
      return user;
    };
    
    window.logout = function() {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    };
    
    window.getAuthHeaders = function() {
      const token = localStorage.getItem('token');
      return {
        'Content-Type': 'application/json',
        'Authorization': token ? 'Bearer ' + token : ''
      };
    };
    
    window.API_BASE = 'http://localhost:8006/api';
    
    window.statusColors = {
      '待分派': 'bg-yellow-100 text-yellow-800',
      '已转办': 'bg-blue-100 text-blue-800',
      '已回访': 'bg-green-100 text-green-800',
      '退回补正': 'bg-red-100 text-red-800',
    };
    
    window.moduleColors = {
      '政策兑现': 'bg-blue-100 text-blue-700',
      '材料核验': 'bg-purple-100 text-purple-700',
      '政策兑现单登记': 'bg-green-100 text-green-700',
    };
    
    window.formatCurrency = function(amount) {
      return new Intl.NumberFormat('zh-CN', {
        style: 'currency',
        currency: 'CNY',
      }).format(amount);
    };
    
    window.formatDate = function(dateStr) {
      if (!dateStr) return '';
      return new Date(dateStr).toLocaleString('zh-CN');
    };
    
    if (!window.location.pathname.includes('/login')) {
      window.checkAuth();
    }
  `;

  if (currentPath === "/login") {
    return <Component />;
  }

  return (
    <html lang="zh-CN">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>园区招商中心-批量导入后校验政策兑现单系统</title>
        <script src="https://cdn.tailwindcss.com" />
        <script dangerouslySetInnerHTML={{ __html: script }} />
      </head>
      <body class="bg-gray-50 min-h-screen">
        <div class="flex h-screen">
          <aside class="w-64 bg-white shadow-lg flex flex-col">
            <div class="p-6 border-b">
              <h1 class="text-lg font-bold text-gray-800">园区招商中心</h1>
              <p class="text-xs text-gray-500 mt-1">批量导入后校验政策兑现单系统</p>
            </div>
            <nav class="flex-1 p-4">
              <div id="userCard" class="mb-4 p-3 bg-blue-50 rounded-lg">
                <div class="flex items-center gap-2">
                  <span class="text-2xl">👤</span>
                  <div>
                    <p class="font-medium text-gray-800" id="userName">-</p>
                    <p class="text-xs text-blue-600 font-medium" id="userRole">-</p>
                  </div>
                </div>
              </div>
              <ul class="space-y-1">
                {navItems.map((item) => (
                  <li>
                    <a
                      href={item.path}
                      class={`flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
                        currentPath === item.path
                          ? "bg-blue-600 text-white"
                          : "text-gray-600 hover:bg-gray-100"
                      }`}
                    >
                      <span>{item.icon}</span>
                      <span>{item.label}</span>
                    </a>
                  </li>
                ))}
              </ul>
              <div class="mt-6 space-y-2">
                <div class="text-xs font-semibold text-gray-400 uppercase px-4">业务模块</div>
                <div class="px-4 py-2 text-xs text-gray-500">
                  <div class="flex items-center gap-2 mb-1">
                    <span class="w-2 h-2 rounded-full bg-blue-500"></span>
                    政策兑现
                  </div>
                  <div class="flex items-center gap-2 mb-1">
                    <span class="w-2 h-2 rounded-full bg-purple-500"></span>
                    材料核验
                  </div>
                  <div class="flex items-center gap-2">
                    <span class="w-2 h-2 rounded-full bg-green-500"></span>
                    政策兑现单登记
                  </div>
                </div>
              </div>
            </nav>
            <div class="p-4 border-t">
              <button
                type="button"
                onClick="logout()"
                class="w-full px-4 py-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors text-sm"
              >
                🚪 退出登录
              </button>
            </div>
          </aside>
          <main class="flex-1 overflow-auto">
            <Component />
          </main>
        </div>

        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                const user = window.getCurrentUser();
                if (user) {
                  document.getElementById('userName').textContent = user.name;
                  document.getElementById('userRole').textContent = user.role;
                }
              })();
            `,
          }}
        />
      </body>
    </html>
  );
}
