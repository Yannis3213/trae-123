interface User {
  id: number;
  username: string;
  name: string;
  role: string;
  department: string;
}

interface AuthState {
  user: User | null;
  token: string | null;
}

export const useAuth = () => {
  const user = useState<User | null>('auth_user', () => null);
  const token = useCookie('auth_token');
  const router = useRouter();

  const roleLabels: Record<string, string> = {
    registrar: '护理计划登记员',
    supervisor: '护理计划审核主管',
    reviewer: '养老护理院复核负责人',
    admin: '系统管理员',
  };

  const roleLabel = computed(() => {
    if (!user.value) return '';
    return roleLabels[user.value.role] || user.value.role;
  });

  const isLoggedIn = computed(() => !!token.value && !!user.value);

  const login = async (username: string, password: string) => {
    try {
      const res: any = await $fetch('/auth/login', {
        baseURL: useRuntimeConfig().public.apiBase,
        method: 'POST',
        body: { username, password },
      });
      user.value = res.user;
      token.value = res.token;
      return res;
    } catch (err: any) {
      throw new Error(err.data?.error || '登录失败');
    }
  };

  const logout = () => {
    user.value = null;
    token.value = null;
    router.push('/login');
  };

  const fetchUser = async () => {
    if (!token.value) return null;
    try {
      const res: any = await useApi('/auth/me');
      user.value = res.user;
      return res.user;
    } catch {
      token.value = null;
      user.value = null;
      return null;
    }
  };

  const hasRole = (...roles: string[]) => {
    if (!user.value) return false;
    return roles.includes(user.value.role);
  };

  return {
    user,
    token,
    isLoggedIn,
    roleLabel,
    login,
    logout,
    fetchUser,
    hasRole,
    roleLabels,
  };
};
