import LoginIsland from "../islands/LoginIsland.tsx";

export default function LoginPage() {
  return (
    <div class="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 via-white to-emerald-50">
      <div class="card p-10 w-[460px] shadow-xl">
        <div class="text-center mb-8">
          <div class="inline-flex items-center justify-center w-16 h-16 rounded-full bg-blue-600 text-white text-2xl mb-4">
            🏥
          </div>
          <h1 class="text-xl font-bold text-gray-800">社区卫生服务中心</h1>
          <h2 class="text-base font-medium text-blue-600 mt-1">批量导入后校验 · 签约服务单系统</h2>
          <p class="text-xs text-gray-400 mt-2">家庭医生签约 / 服务计划 / 履约确认</p>
        </div>
        <LoginIsland />
        <div class="mt-6 text-xs text-gray-400 text-center leading-relaxed">
          <div>演示账号： nurse01 / doctor01 / director01</div>
          <div>密码统一： 123456</div>
        </div>
      </div>
    </div>
  );
}
