import { useState, useEffect, useRef } from "react";
import { Link, useLocation } from "@remix-run/react";
import { useApp } from "~/root";
import { ROLE_LABEL, ROLE_ORDER } from "~/utils/auth";
import type { Role } from "~/utils/types";

export default function Navbar() {
  const { user, currentRole, setCurrentRole, logout, triggerRefresh } = useApp();
  const location = useLocation();
  const [roleDropdownOpen, setRoleDropdownOpen] = useState(false);
  const roleRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (roleRef.current && !roleRef.current.contains(e.target as Node)) {
        setRoleDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleRoleChange = (role: Role) => {
    setCurrentRole(role);
    triggerRefresh();
    setRoleDropdownOpen(false);
  };

  const navLinks = [
    { to: "/", label: "工作台" },
    { to: "/batch/import", label: "批量导入" },
    { to: "/batch/update", label: "批量变更" },
    { to: "/stats", label: "统计" },
  ];

  const isActive = (to: string) => {
    if (to === "/") return location.pathname === "/";
    return location.pathname.startsWith(to);
  };

  return (
    <nav className="fixed top-0 left-0 right-0 h-16 bg-white border-b border-gray-200 shadow-sm z-40">
      <div className="h-full px-6 flex items-center justify-between">
        <div className="flex items-center gap-8">
          <Link to="/" className="flex items-center gap-2">
            <span className="text-2xl">🐷</span>
            <span className="text-lg font-bold text-gray-800">畜牧免疫管理系统</span>
          </Link>

          <div className="hidden md:flex items-center gap-1">
            {navLinks.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                  isActive(link.to)
                    ? "bg-blue-50 text-blue-600"
                    : "text-gray-600 hover:text-gray-800 hover:bg-gray-50"
                }`}
              >
                {link.label}
              </Link>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative" ref={roleRef}>
            <button
              onClick={() => setRoleDropdownOpen(!roleDropdownOpen)}
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 transition-colors"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
              <span className="text-sm font-medium">角色: {ROLE_LABEL[currentRole]}</span>
              <svg
                className={`w-4 h-4 transition-transform ${roleDropdownOpen ? "rotate-180" : ""}`}
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>
            {roleDropdownOpen && (
              <div className="dropdown-menu">
                <div className="px-4 py-2 border-b border-gray-100">
                  <p className="text-xs text-gray-500">切换角色视角</p>
                </div>
                {ROLE_ORDER.map((role) => (
                  <button
                    key={role}
                    onClick={() => handleRoleChange(role)}
                    className={`dropdown-item flex items-center justify-between ${
                      currentRole === role ? "bg-purple-50 text-purple-700" : ""
                    }`}
                  >
                    <span>{ROLE_LABEL[role]}</span>
                    {currentRole === role && (
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <div className="text-right">
              <p className="text-sm font-medium text-gray-800">{user?.name || user?.username || "用户"}</p>
              <p className="text-xs text-gray-500">@{user?.username}</p>
            </div>
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-400 to-blue-600 flex items-center justify-center text-white text-sm font-medium">
              {(user?.name || user?.username || "U").charAt(0).toUpperCase()}
            </div>
            <button
              onClick={logout}
              className="ml-2 px-3 py-1.5 rounded-lg text-sm font-medium text-gray-600 hover:bg-gray-100 hover:text-gray-800 transition-colors"
            >
              退出
            </button>
          </div>
        </div>
      </div>
    </nav>
  );
}
