import { type ReactNode } from "react";
import { Link, useLocation } from "@remix-run/react";
import type { User } from "~/lib/types";
import { ROLE_LABELS } from "~/lib/types";

interface LayoutProps {
  currentUser: User | null;
  onRoleChange: (userId: number) => void;
  users: User[];
  children: ReactNode;
}

const NAV_ITEMS = [
  { label: "签证申请列表", path: "/visa" },
  { label: "到期预警", path: "/visa/expiry" },
  { label: "批量处理", path: "/visa/batch" },
];

export default function Layout({ currentUser, onRoleChange, users, children }: LayoutProps) {
  const location = useLocation();

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-[#2563eb] text-white shadow-lg">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <h1 className="text-xl font-bold tracking-wide">
              旅行社-月底集中处理签证申请系统
            </h1>
            <div className="flex items-center gap-4">
              {currentUser && (
                <div className="flex items-center gap-2 text-sm">
                  <span className="text-blue-200">当前用户:</span>
                  <span className="font-medium">{currentUser.display_name}</span>
                  <span className="text-blue-200">({ROLE_LABELS[currentUser.role] ?? currentUser.role})</span>
                </div>
              )}
            </div>
          </div>
          <div className="flex items-center justify-between pb-3">
            <nav className="flex gap-1">
              {NAV_ITEMS.map((item) => {
                const isActive = location.pathname === item.path || (item.path !== "/visa" && location.pathname.startsWith(item.path)) || (item.path === "/visa" && location.pathname === "/visa/");
                return (
                  <Link
                    key={item.label}
                    to={item.path}
                    className={`px-4 py-2 rounded-t text-sm font-medium transition-colors ${
                      isActive
                        ? "bg-white text-[#2563eb] shadow-sm"
                        : "text-blue-100 hover:bg-blue-500 hover:text-white"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
            <div className="flex items-center gap-2">
              <label htmlFor="role-switcher" className="text-sm text-blue-200">
                角色切换:
              </label>
              <select
                id="role-switcher"
                value={currentUser?.id ?? ""}
                onChange={(e) => onRoleChange(Number(e.target.value))}
                className="rounded-md border border-blue-400 bg-white text-gray-900 text-sm px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-white"
              >
                {users.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.display_name} - {ROLE_LABELS[user.role] ?? user.role}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </header>
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {children}
      </main>
    </div>
  );
}
