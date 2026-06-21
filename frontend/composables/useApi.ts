export const useApi = <T>(path: string, options: any = {}) => {
  const config = useRuntimeConfig();
  const token = useCookie('auth_token');

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (token.value) {
    headers['Authorization'] = `Bearer ${token.value}`;
  }

  return $fetch<T>(`${config.public.apiBase}${path}`, {
    ...options,
    headers: {
      ...headers,
      ...(options.headers || {}),
    },
  });
};
