import type { Role } from "~/utils/types";
import { useApp } from "~/root";
import { useState } from "react";

type RoleGateProps = {
  role?: Role | Role[];
  roles?: Role | Role[];
  children: React.ReactNode;
  fallback?: React.ReactNode;
};

export default function RoleGate({ role, roles, children, fallback }: RoleGateProps) {
  const { currentRole } = useApp();
  const [showTooltip, setShowTooltip] = useState(false);

  const allowedRoles = roles || role;
  const roleList = allowedRoles
    ? Array.isArray(allowedRoles)
      ? allowedRoles
      : [allowedRoles]
    : [];

  const allowed = roleList.length === 0 || roleList.includes(currentRole);

  if (allowed) {
    return <>{children}</>;
  }

  if (fallback !== undefined) {
    return <>{fallback}</>;
  }

  return (
    <div
      className="relative inline-block"
      onMouseEnter={() => setShowTooltip(true)}
      onMouseLeave={() => setShowTooltip(false)}
    >
      <div className="opacity-50 cursor-not-allowed pointer-events-none">{children}</div>
      {showTooltip && (
        <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-3 py-1.5 bg-gray-800 text-white text-xs rounded-lg whitespace-nowrap z-50 shadow-lg">
          当前角色无此权限
          <div className="absolute top-full left-1/2 -translate-x-1/2 -mt-1 border-4 border-transparent border-t-gray-800"></div>
        </div>
      )}
    </div>
  );
}
