import { useState, useCallback, useEffect } from "react";
import type { Role, UserInfo } from "~/types";
import { RoleDisplay } from "~/types";

const STORAGE_KEY = "factory_ticket_user";

const defaultUsers: Record<Role, UserInfo> = {
  material_clerk: {
    username: "物料员张三",
    role: "material_clerk",
    role_display: "物料员",
  },
  quality_engineer: {
    username: "品质工程师李四",
    role: "quality_engineer",
    role_display: "品质工程师",
  },
  production_manager: {
    username: "生产经理王五",
    role: "production_manager",
    role_display: "生产经理",
  },
};

export function getStoredUser(): UserInfo | null {
  if (typeof window === "undefined") return null;

  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      return JSON.parse(stored) as UserInfo;
    }
  } catch {
    // ignore
  }

  return null;
}

export function setStoredUser(user: UserInfo | null): void {
  if (typeof window === "undefined") return;

  if (user) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
  } else {
    localStorage.removeItem(STORAGE_KEY);
  }
}

export function switchRole(role: Role): UserInfo {
  const user = defaultUsers[role];
  setStoredUser(user);
  return user;
}

export function getCurrentUser(): UserInfo {
  const stored = getStoredUser();
  if (stored) return stored;

  const defaultRole: Role = "material_clerk";
  const user = defaultUsers[defaultRole];
  setStoredUser(user);
  return user;
}

export function useAuth() {
  const [user, setUser] = useState<UserInfo | null>(null);

  useEffect(() => {
    const stored = getStoredUser();
    if (stored) {
      setUser(stored);
    } else {
      const defaultUser = defaultUsers["material_clerk"];
      setUser(defaultUser);
      setStoredUser(defaultUser);
    }
  }, []);

  const handleSwitchRole = useCallback((role: Role) => {
    const newUser = switchRole(role);
    setUser(newUser);
  }, []);

  return {
    user,
    switchRole: handleSwitchRole,
    isLoggedIn: !!user,
  };
}

export { defaultUsers, RoleDisplay };
