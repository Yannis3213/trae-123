"use client";
import React, { createContext, useContext, useEffect, useState } from "react";
import type { UserInfo, Role } from "./types";
import {
  listUsers as apiListUsers,
  switchRole as apiSwitchRole,
  getCurrentUser,
  setCurrentUser as apiSetCurrentUser,
} from "./api";

interface AuthCtx {
  currentUser: UserInfo | null;
  users: UserInfo[];
  loading: boolean;
  switchRole: (username: string) => Promise<void>;
  refresh: () => Promise<void>;
  canEditRisk: () => boolean;
  canEditFollowUp: () => boolean;
  canEditConfirmation: () => boolean;
  allowedActions: (status: string) => string[];
}

const AuthContext = createContext<AuthCtx | null>(null);

const RISK_ROLES: Role[] = ["renewal_registrar", "customer_success_manager", "cs_head"];
const FOLLOWUP_ROLES: Role[] = ["renewal_registrar", "customer_success_manager", "delivery_consultant", "cs_head"];
const CONFIRM_ROLES: Role[] = ["renewal_registrar", "renewal_auditor", "cs_head"];

const ACTION_ROLES: Record<string, Role[]> = {
  "提交核验": ["renewal_registrar"],
  "核验通过": ["renewal_auditor"],
  "核验失败": ["renewal_auditor"],
  "补正后重提": ["renewal_registrar"],
  "提交复核": ["renewal_auditor"],
  "复核归档": ["cs_review_lead"],
  "复核退回": ["cs_review_lead"],
  "补正后重提复核": ["renewal_auditor"],
};

const STATUS_ACTIONS: Record<string, string[]> = {
  draft: ["提交核验"],
  pending_verification: ["核验通过", "核验失败"],
  verification_failed: ["补正后重提"],
  verified: ["提交复核"],
  pending_review: ["复核归档", "复核退回"],
  review_failed: ["补正后重提复核"],
  archived: [],
};

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [users, setUsers] = useState<UserInfo[]>([]);
  const [currentUser, setCurrentUser] = useState<UserInfo | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
    setLoading(true);
    try {
      const resp = await apiListUsers();
      if (resp.success && resp.data) {
        setUsers(resp.data);
        const { username, role } = getCurrentUser();
        const found = resp.data.find((u) => u.username === username);
        if (found) {
          setCurrentUser(found);
        } else if (resp.data.length > 0) {
          const first = resp.data[0];
          apiSetCurrentUser(first.username, first.role);
          setCurrentUser(first);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refresh();
  }, []);

  const switchRole = async (username: string) => {
    const resp = await apiSwitchRole(username);
    if (resp.success && resp.data) {
      apiSetCurrentUser(resp.data.username, resp.data.role);
      setCurrentUser(resp.data);
    }
  };

  const myRole = currentUser?.role;

  const canEditRisk = () => !!myRole && RISK_ROLES.includes(myRole);
  const canEditFollowUp = () => !!myRole && FOLLOWUP_ROLES.includes(myRole);
  const canEditConfirmation = () => !!myRole && CONFIRM_ROLES.includes(myRole);

  const allowedActions = (status: string) => {
    const all = STATUS_ACTIONS[status] || [];
    return all.filter((a) => {
      const rs = ACTION_ROLES[a] || [];
      return !!myRole && rs.includes(myRole);
    });
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        users,
        loading,
        switchRole,
        refresh,
        canEditRisk,
        canEditFollowUp,
        canEditConfirmation,
        allowedActions,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
