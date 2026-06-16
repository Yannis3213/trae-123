import { ComponentChildren } from "preact";
import { UserInfo, ROLE_LABELS } from "../utils/types.ts";

interface LayoutProps {
  children: ComponentChildren;
  user: UserInfo | null;
  currentPage: string;
}

export default function Layout({ children, user, currentPage }: LayoutProps) {
  const getMenuItems = () => {
    if (!user) return [];

    const items: { key: string; label: string; href: string }[] = [
      { key: "dashboard", label: "统计概览", href: "/dashboard" },
    ];

    if (user.role === "clerk") {
      items.push({ key: "orders-initiate", label: "发起/补正", href: "/orders/initiate" });
    }
    if (user.role === "supervisor") {
      items.push({ key: "orders-handle", label: "办理", href: "/orders/handle" });
    }
    if (user.role === "reviewer") {
      items.push({ key: "orders-review", label: "复核归档", href: "/orders/review" });
    }

    items.push({ key: "orders-all", label: "全部补货计划单", href: "/orders" });
    items.push({ key: "batch-imports", label: "批量导入结果", href: "/batch-imports" });

    return items;
  };

  const menuItems = getMenuItems();

  return (
    <div class="min-h-screen bg-gray-50">
      <nav class="bg-white shadow-sm border-b">
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div class="flex justify-between h-16">
            <div class="flex items-center">
              <h1 class="text-xl font-bold text-primary-700">
                跨境电商-批量导入后校验补货计划单系统
              </h1>
            </div>
            {user && (
              <div class="flex items-center gap-4">
                <span class="text-sm text-gray-600">
                  <span class="font-medium">{user.real_name}</span>
                  <span class="mx-2 text-gray-300">|</span>
                  <span class="text-primary-600">{ROLE_LABELS[user.role]}</span>
                </span>
                <a
                  href="/login"
                  onClick={(e) => {
                    e.preventDefault();
                    localStorage.removeItem("token");
                    localStorage.removeItem("user");
                    window.location.href = "/login";
                  }}
                  class="text-sm text-gray-600 hover:text-red-600 cursor-pointer"
                >
                  退出登录
                </a>
              </div>
            )}
          </div>
        </div>
      </nav>

      {user && menuItems.length > 0 && (
        <div class="bg-white border-b">
          <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div class="flex gap-1">
              {menuItems.map((item) => (
                <a
                  key={item.key}
                  href={item.href}
                  class={`px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
                    currentPage === item.key
                      ? "border-primary-500 text-primary-600"
                      : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                  }`}
                >
                  {item.label}
                </a>
              ))}
            </div>
          </div>
        </div>
      )}

      <main class="max-w-7xl mx-auto py-6 px-4 sm:px-6 lg:px-8">
        {children}
      </main>
    </div>
  );
}
