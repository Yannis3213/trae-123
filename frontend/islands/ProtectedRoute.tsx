// ProtectedRoute island：客户端路由守卫（未登录跳 /login，无权限跳 /complaints）
import { useEffect } from "preact/hooks";
import { getAuthToken, getCurrentUser } from "../utils/auth.ts";

interface ProtectedRouteProps {
  children: any;
  allowedRoles?: string[];
}

export default function ProtectedRoute({ children, allowedRoles }: ProtectedRouteProps) {
  useEffect(() => {
    const token = getAuthToken();
    const user = getCurrentUser();

    if (!token || !user) {
      window.location.href = "/login";
      return;
    }

    if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
      window.location.href = "/complaints";
    }
  }, [allowedRoles]);

  return <div>{children}</div>;
}
