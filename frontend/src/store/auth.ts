import { createSignal, createEffect } from "solid-js";
import { User, Role } from "~/lib/types";
import { authApi } from "~/lib/api";

const [user, setUser] = createSignal<User | null>(null);
const [token, setToken] = createSignal<string | null>(null);
const [loading, setLoading] = createSignal(false);

const storedToken = localStorage.getItem("token");
const storedUser = localStorage.getItem("user");

if (storedToken) {
  setToken(storedToken);
}
if (storedUser) {
  try {
    setUser(JSON.parse(storedUser));
  } catch (e) {
    console.error("Failed to parse stored user", e);
  }
}

createEffect(() => {
  if (token()) {
    localStorage.setItem("token", token()!);
  } else {
    localStorage.removeItem("token");
  }
  if (user()) {
    localStorage.setItem("user", JSON.stringify(user()));
  } else {
    localStorage.removeItem("user");
  }
});

export const authStore = () => {
  const login = async (username: string, password: string): Promise<User> => {
    setLoading(true);
    try {
      const response = await authApi.login({ username, password });
      if (response.code === 200 && response.data) {
        setUser(response.data);
        setToken(response.data.token!);
        return response.data;
      }
      throw new Error(response.message || "登录失败");
    } catch (error: any) {
      throw new Error(error.response?.data?.message || error.message || "登录失败");
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    setUser(null);
    setToken(null);
    localStorage.removeItem("token");
    localStorage.removeItem("user");
  };

  const fetchUser = async () => {
    if (!token()) return null;
    try {
      const response = await authApi.getMe();
      if (response.code === 200 && response.data) {
        setUser(response.data);
        return response.data;
      }
    } catch (error) {
      console.error("Failed to fetch user", error);
    }
    return null;
  };

  const isInRole = (role: Role | Role[]): boolean => {
    const currentUser = user();
    if (!currentUser) return false;
    if (Array.isArray(role)) {
      return role.includes(currentUser.role);
    }
    return currentUser.role === role;
  };

  const isEnterpriseCustomerService = () => isInRole("enterprise_customer_service");
  const isEngineeringSupervisor = () => isInRole("engineering_supervisor");
  const isParkManager = () => isInRole("park_manager");

  return {
    user,
    token,
    loading,
    login,
    logout,
    fetchUser,
    isInRole,
    isEnterpriseCustomerService,
    isEngineeringSupervisor,
    isParkManager,
  };
};
