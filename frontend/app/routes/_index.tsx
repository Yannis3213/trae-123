import { useAuth } from "~/contexts/AuthContext";
import { LogOut, User as UserIcon, Calendar, Users, Clock } from "lucide-react";
import { getRoleName } from "~/utils/helpers";

export default function Index() {
  const { user, logout } = useAuth();

  const stats = [
    { label: "今日预约", value: "12", icon: Calendar, color: "bg-blue-500" },
    { label: "待审核", value: "5", icon: Users, color: "bg-yellow-500" },
    { label: "来访中", value: "3", icon: Clock, color: "bg-green-500" },
  ];

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex justify-between items-center">
          <h1 className="text-xl font-bold text-gray-900">访客管理系统</h1>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 bg-primary-100 rounded-full flex items-center justify-center">
                <UserIcon className="w-4 h-4 text-primary-600" />
              </div>
              <div className="text-sm">
                <p className="font-medium text-gray-900">{user?.real_name}</p>
                <p className="text-gray-500">{getRoleName(user?.role || "")}</p>
              </div>
            </div>
            <button
              onClick={logout}
              className="btn-secondary flex items-center gap-2"
            >
              <LogOut className="w-4 h-4" />
              退出
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          {stats.map((stat) => (
            <div key={stat.label} className="card p-6">
              <div className="flex items-center gap-4">
                <div className={`${stat.color} w-12 h-12 rounded-lg flex items-center justify-center`}>
                  <stat.icon className="w-6 h-6 text-white" />
                </div>
                <div>
                  <p className="text-2xl font-bold text-gray-900">{stat.value}</p>
                  <p className="text-gray-500 text-sm">{stat.label}</p>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="card p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">欢迎使用访客管理系统</h2>
          <p className="text-gray-600">
            系统支持访客预约、多级审核、接待确认、离岗归档等全流程管理。
          </p>
        </div>
      </main>
    </div>
  );
}
