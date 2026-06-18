import { useAuth } from "~/lib/auth";
import { RoleDisplay } from "~/types";
import type { Role } from "~/types";

export function RoleSwitcher() {
  const { user, switchRole } = useAuth();

  const roles: Role[] = [
    "material_clerk",
    "quality_engineer",
    "production_manager",
  ];

  if (!user) return null;

  return (
    <div className="flex items-center gap-4">
      <div className="text-sm">
        <span className="text-gray-500">当前用户：</span>
        <span className="font-medium text-gray-900">{user.username}</span>
        <span className="ml-2 text-blue-600">({user.role_display})</span>
      </div>
      <div className="flex items-center gap-2">
        <span className="text-sm text-gray-500">切换角色：</span>
        <div className="flex rounded-lg shadow-sm">
          {roles.map((role) => (
            <button
              key={role}
              onClick={() => switchRole(role)}
              className={`px-3 py-1.5 text-sm font-medium border first:rounded-l-lg last:rounded-r-lg transition-colors ${
                user.role === role
                  ? "bg-blue-600 text-white border-blue-600"
                  : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"
              }`}
            >
              {RoleDisplay[role]}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export default RoleSwitcher;
