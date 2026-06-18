import {
  createSignal, createContext, useContext,
  onMount, onCleanup, createMemo,
  untrack,
} from 'solid-js';

const RouterContext = createContext();
const OutletContext = createContext(() => null);

function parseSearch() {
  const s = {};
  if (typeof window === 'undefined') return s;
  const q = window.location.search.slice(1);
  if (!q) return s;
  q.split('&').forEach(kv => {
    const [k, v] = kv.split('=');
    if (k) s[decodeURIComponent(k)] = decodeURIComponent(v || '');
  });
  return s;
}

function matchPattern(pattern, pathname) {
  const names = [];
  const regexStr = '^' + pattern
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\\:([^\\/]+)/g, (_, name) => {
      names.push(name);
      return '([^/]+)';
    })
    .replace(/\\\*/g, '.*') + '$';
  const regex = new RegExp(regexStr);
  const m = pathname.match(regex);
  if (!m) return null;
  const params = {};
  names.forEach((n, i) => { params[n] = m[i + 1]; });
  return params;
}

function matchPatternPrefix(pattern, pathname) {
  if (pattern === '/' || pattern === '') return {};
  const names = [];
  const regexStr = '^' + pattern
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\\:([^\\/]+)/g, (_, name) => {
      names.push(name);
      return '([^/]+)';
    })
    .replace(/\\\*/g, '.*') + '(/|$)';
  const regex = new RegExp(regexStr);
  const m = pathname.match(regex);
  if (!m) return null;
  const params = {};
  names.forEach((n, i) => { params[n] = m[i + 1]; });
  return params;
}

function renderRoutes(routes, pathname, parentParams, setParams) {
  for (const route of routes) {
    const hasChildren = route.children && route.children.length > 0;

    if (!hasChildren) {
      const p = matchPattern(route.path, pathname);
      if (p === null) continue;
      const params = { ...parentParams, ...p };
      untrack(() => setParams(params));
      const el = route.element;
      return typeof el === 'function' ? el() : el;
    }

    const p = matchPatternPrefix(route.path, pathname);
    if (p === null) continue;
    const params = { ...parentParams, ...p };

    const childResult = renderRoutes(route.children, pathname, params, setParams);
    if (childResult !== null) {
      const childOutlet = () => childResult;
      const el = route.element;
      const parentEl = typeof el === 'function' ? el() : el;
      return (
        <OutletContext.Provider value={childOutlet}>
          {parentEl}
        </OutletContext.Provider>
      );
    }
  }
  return null;
}

export function Router(props) {
  const [pathname, setPathname] = createSignal(
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );
  const [search, setSearch] = createSignal(
    typeof window !== 'undefined' ? parseSearch() : {}
  );
  const [params, setParams] = createSignal({});

  function onPop() {
    setPathname(window.location.pathname);
    setSearch(parseSearch());
  }
  onMount(() => {
    window.addEventListener('popstate', onPop);
  });
  onCleanup(() => window.removeEventListener('popstate', onPop));

  function navigate(to, options) {
    if (options?.replace) history.replaceState({}, '', to);
    else history.pushState({}, '', to);
    const [pathPart, searchPart] = to.split('?');
    setPathname(pathPart || '/');
    const s = {};
    if (searchPart) {
      searchPart.split('&').forEach(kv => {
        const [k, v] = kv.split('=');
        if (k) s[decodeURIComponent(k)] = decodeURIComponent(v || '');
      });
    }
    setSearch(s);
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch {}
  }

  const routes = props.routes || [];

  const value = {
    pathname,
    navigate,
    params,
    setParams,
    search,
    routes,
  };

  function topOutlet() {
    return renderRoutes(routes, pathname(), {}, setParams);
  }

  return (
    <RouterContext.Provider value={value}>
      <OutletContext.Provider value={topOutlet}>
        {topOutlet()}
      </OutletContext.Provider>
    </RouterContext.Provider>
  );
}

export function Outlet() {
  const outlet = useContext(OutletContext);
  return outlet ? outlet() : null;
}

export function Navigate(props) {
  const { navigate } = useRouter();
  onMount(() => {
    navigate(props.href, { replace: props.replace ?? true });
  });
  return null;
}

export function useRouter() {
  const ctx = useContext(RouterContext);
  if (!ctx) throw new Error('useRouter must be used inside Router');
  return ctx;
}

export function useNavigate() { return useRouter().navigate; }
export function useParams() { return useRouter().params(); }

export function useLocation() {
  const { pathname, search } = useRouter();
  return {
    pathname,
    search: () => {
      const s = search();
      return Object.keys(s).length
        ? '?' + Object.entries(s).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&')
        : '';
    }
  };
}

export function A(props) {
  const { navigate } = useRouter();
  function onClick(e) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    if (props.target && props.target !== '_self') return;
    const href = props.href;
    if (!href || href.startsWith('http://') || href.startsWith('https://') || href.startsWith('mailto:')) return;
    e.preventDefault();
    navigate(href);
    if (props.onClick) props.onClick(e);
  }
  return (
    <a {...props} onClick={onClick} classList={{ ...(props.classList || {}) }}>
      {props.children}
    </a>
  );
}

export { Router as default };
