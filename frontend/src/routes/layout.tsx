import {
  component$,
  createContextId,
  useContext,
  useContextProvider,
  useStore,
  useTask$,
  useVisibleTask$,
  $,
  type Signal,
  useSignal,
  Slot,
} from '@builder.io/qwik';
import type { RequestHandler } from '@builder.io/qwik-city';
import type { UserInfo, BorrowOrder, OrderListResponse } from '~/api';
import { api, clearAuth, getUser, getToken, setToken, setUser } from '~/api';

export const AppContext = createContextId<AppState>('app-context');

export interface AppState {
  user: UserInfo | null;
  token: string | null;
  currentOrders: BorrowOrder[];
  selectedIds: Set<string>;
  filterParams: Record<string, string>;
  lastListResponse: OrderListResponse | null;
  login: (username: string, password: string) => Promise<any>;
  logout: () => void;
  setSelected: (ids: Set<string>) => void;
  refreshList: () => Promise<void>;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  toasts: { id: number; msg: string; type: string }[];
}

export const onRequest: RequestHandler = async ({ next, sharedMap }) => {
  sharedMap.set('app-name', '高校实验室-月底集中处理仪器借用单系统');
  await next();
};

export default component$(() => {
  const toastId = useSignal(0);
  const store = useStore<AppState>({
    user: null,
    token: null,
    currentOrders: [],
    selectedIds: new Set(),
    filterParams: {},
    lastListResponse: null,
    toasts: [],
    login: $(async function (this: AppState, username: string, password: string) {
      const r = await api.login({ username, password });
      if (r.code === 0) {
        setToken(r.data.token);
        setUser(r.data.user);
        this.user = r.data.user;
        this.token = r.data.token;
      }
      return r;
    }),
    logout: $(function (this: AppState) {
      clearAuth();
      this.user = null;
      this.token = null;
      this.selectedIds = new Set();
      if (typeof window !== 'undefined') {
        window.location.href = '/';
      }
    }),
    setSelected: $(function (this: AppState, ids: Set<string>) {
      this.selectedIds = new Set(ids);
    }),
    refreshList: $(async function (this: AppState) {
      const r = await api.getOrders(this.filterParams);
      if (r.code === 0) {
        this.currentOrders = r.data.list;
        this.lastListResponse = r.data;
      }
    }),
    showToast: $(function (this: AppState, msg: string, type: string = 'info') {
      const id = ++toastId.value;
      this.toasts.push({ id, msg, type });
      setTimeout(() => {
        this.toasts = this.toasts.filter(t => t.id !== id);
      }, 4000);
    }),
  });

  useVisibleTask$(() => {
    const t = getToken();
    const u = getUser();
    if (t && u) {
      store.token = t;
      store.user = u;
    }
  });

  useContextProvider(AppContext, store);

  return (
    <div class="app-root">
      <Slot />
      <div class="toast-container">
        {store.toasts.map(t => (
          <div key={t.id} class={`toast toast-${t.type}`}>
            {t.msg}
          </div>
        ))}
      </div>
    </div>
  );
});
