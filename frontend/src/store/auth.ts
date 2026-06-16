import { createSignal, createEffect } from "solid-js";
import { api } from "../lib/api";

export interface User {
  id: string;
  username: string;
  role: string;
  name: string;
}

const [user, setUser] = createSignal<User | null>(null);
const [token, setToken] = createSignal<string | null>(null);
const [loading, setLoading] = createSignal(false);

createEffect(() => {
  const savedToken = localStorage.getItem("token");
  const savedUser = localStorage.getItem("user");
  if (savedToken && savedUser) {
    setToken(savedToken);
    try {
      setUser(JSON.parse(savedUser));
    } catch (e) {
      console.error("Failed to parse saved user:", e);
    }
  }
});

export const authStore = {
  user,
  token,
  loading,

  login: async (username: string, password: string) => {
    setLoading(true);
    try {
      const response = await api.login(username, password);
      setToken(response.token);
      setUser(response.user);
      localStorage.setItem("token", response.token);
      localStorage.setItem("user", JSON.stringify(response.user));
      return response;
    } finally {
      setLoading(false);
    }
  },

  logout: () => {
    setToken(null);
    setUser(null);
    localStorage.removeItem("token");
    localStorage.removeItem("user");
  },

  fetchMe: async () => {
    try {
      const userData = await api.getMe();
      setUser(userData);
      return userData;
    } catch (e) {
      console.error("Failed to fetch user:", e);
      return null;
    }
  },

  isCommissioner: () => user()?.role === "commissioner",
  isSupervisor: () => user()?.role === "supervisor",
  isDirector: () => user()?.role === "director",

  canAssign: () => user()?.role === "supervisor",
  canReview: () => user()?.role === "supervisor",
  canConfirm: () => user()?.role === "director",
  canEdit: () => user()?.role === "commissioner",
};
