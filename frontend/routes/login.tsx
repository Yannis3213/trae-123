import { Handlers, PageProps } from "$fresh/server.ts";
import { type Component } from "preact";

export const handler: Handlers = {
  GET(_req, ctx) {
    return ctx.render({});
  },
};

const Login: Component<PageProps> = () => {
  return (
    <html lang="zh-CN">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>登录 - 园区招商中心政策兑现单系统</title>
        <script src="https://cdn.tailwindcss.com" />
      </head>
      <body class="bg-gradient-to-br from-blue-50 to-indigo-100 min-h-screen flex items-center justify-center">
        <div class="max-w-md w-full mx-4">
          <div class="bg-white rounded-2xl shadow-xl p-8">
            <div class="text-center mb-8">
              <div class="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <span class="text-3xl">🏢</span>
              </div>
              <h1 class="text-2xl font-bold text-gray-800">园区招商中心</h1>
              <p class="text-gray-500 mt-2">批量导入后校验政策兑现单系统</p>
            </div>

            <form id="loginForm" class="space-y-5">
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-2">用户名</label>
                <input
                  type="text"
                  name="username"
                  required
                  class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                  placeholder="请输入用户名"
                />
              </div>
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-2">密码</label>
                <input
                  type="password"
                  name="password"
                  required
                  class="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
                  placeholder="请输入密码"
                />
              </div>

              <button
                type="submit"
                class="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-3 px-4 rounded-lg transition-colors"
              >
                登录
              </button>
            </form>

            <div id="errorMsg" class="mt-4 text-red-600 text-sm text-center hidden"></div>

            <div class="mt-6 pt-6 border-t border-gray-100">
              <p class="text-xs text-gray-400 text-center mb-3">演示账号</p>
              <div class="space-y-2">
                <button
                  type="button"
                  onClick="quickLogin('zhuanyuan', '123456')"
                  class="w-full text-left px-3 py-2 bg-blue-50 hover:bg-blue-100 rounded-lg text-sm transition-colors"
                >
                  <span class="font-medium text-blue-600">招商专员</span>
                  <span class="text-gray-500 ml-2">zhuanyuan / 123456</span>
                </button>
                <button
                  type="button"
                  onClick="quickLogin('zhuguan', '123456')"
                  class="w-full text-left px-3 py-2 bg-purple-50 hover:bg-purple-100 rounded-lg text-sm transition-colors"
                >
                  <span class="font-medium text-purple-600">招商主管</span>
                  <span class="text-gray-500 ml-2">zhuguan / 123456</span>
                </button>
                <button
                  type="button"
                  onClick="quickLogin('fuzeren', '123456')"
                  class="w-full text-left px-3 py-2 bg-orange-50 hover:bg-orange-100 rounded-lg text-sm transition-colors"
                >
                  <span class="font-medium text-orange-600">园区负责人</span>
                  <span class="text-gray-500 ml-2">fuzeren / 123456</span>
                </button>
              </div>
            </div>
          </div>

          <p class="text-center text-gray-400 text-xs mt-6">
            前端端口: 3006 | 后端端口: 8006
          </p>
        </div>

        <script
          dangerouslySetInnerHTML={{
            __html: `
              const API_BASE = 'http://localhost:8006/api';
              
              document.getElementById('loginForm').addEventListener('submit', async (e) => {
                e.preventDefault();
                const formData = new FormData(e.target);
                await doLogin(formData.get('username'), formData.get('password'));
              });
              
              window.quickLogin = async function(username, password) {
                await doLogin(username, password);
              };
              
              async function doLogin(username, password) {
                const errorEl = document.getElementById('errorMsg');
                errorEl.classList.add('hidden');
                
                try {
                  const res = await fetch(API_BASE + '/auth/login', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ username, password })
                  });
                  
                  const data = await res.json();
                  
                  if (!res.ok) {
                    throw new Error(data.error || '登录失败');
                  }
                  
                  localStorage.setItem('token', data.token);
                  localStorage.setItem('user', JSON.stringify(data.user));
                  window.location.href = '/';
                } catch (err) {
                  errorEl.textContent = err.message;
                  errorEl.classList.remove('hidden');
                }
              }
              
              if (localStorage.getItem('token') && localStorage.getItem('user')) {
                window.location.href = '/';
              }
            `,
          }}
        />
      </body>
    </html>
  );
};

export default Login;
