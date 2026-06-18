import {
  createSignal, createContext, useContext,
  onMount, onCleanup, children as childrenFn,
} from 'solid-js';

const RouterContext = createContext();

function pathToRegex(path) {
  const names = [];
  const regex = new RegExp(
    '^' + path.replace(/:([^/]+)/g, (_m, name) => {
      names.push(name);
      return '([^/]+)';
    }).replace(/\*/g, '.*') + '$'
  );
  return { regex, names };
}

function matchRoute(pattern, pathname) {
  const { regex, names } = pathToRegex(pattern);
  const match = pathname.match(regex);
  if (!match) return null;
  const params = {};
  names.forEach((name, i) => { params[name] = match[i + 1]; });
  return params;
}

function parseSearch() {
  const s = {};
  const q = (window.location?.search || '').slice(1);
  if (!q) return s;
  q.split('&').forEach(kv => {
    const [k, v] = kv.split('=');
    if (k) s[decodeURIComponent(k)] = decodeURIComponent(v || '');
  });
  return s;
}

export function Router(props) {
  const [pathname, setPathname] = createSignal(window.location?.pathname || '/');
  const [params, setParams] = createSignal({});
  const [search, setSearch] = createSignal(
    typeof window !== 'undefined' ? parseSearch() : {}
  );

  function onPop() {
    setPathname(window.location.pathname);
    setSearch(parseSearch());
    setParams({});
  }
  onMount(() => {
    window.addEventListener('popstate', onPop);
    onPop();
  });
  onCleanup(() => window.removeEventListener('popstate', onPop));

  function navigate(to, options) {
    if (options?.replace) {
      history.replaceState({}, '', to);
    } else {
      history.pushState({}, '', to);
    }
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
    setParams({});
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch {}
  }

  function setMatchedParams(p) {
    setParams(p);
  }

  const value = {
    pathname, navigate, params, search,
    _setParams: setMatchedParams,
  };

  return (
    <RouterContext.Provider value={value}>
      {props.children}
    </RouterContext.Provider>
  );
}

export function useRouter() {
  const ctx = useContext(RouterContext);
  if (!ctx) throw new Error('useRouter must be used inside Router');
  return ctx;
}

export function useNavigate() { return useRouter().navigate; }
export function useLocation() {
  const { pathname, search } = useRouter();
  return {
    pathname,
    search: () => Object.keys(search()).length
      ? '?' + Object.entries(search()).map(([k,v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&')
      : ''
  };
}
export function useParams() { return useRouter().params(); }
export function useMatch(pattern) {
  const { pathname } = useRouter();
  return () => matchRoute(pattern, pathname());
}

export function Routes(props) {
  const { pathname, _setParams } = useRouter();
  const c = childrenFn(() => props.children);
  const ch = c.toArray();
  for (const child of ch) {
    if (child && child.props && typeof child.props.path === 'string') {
      const matched = matchRoute(child.props.path, pathname());
      if (matched) {
        _setParams(matched);
        return child;
      }
    }
  }
  return null;
}

export function Route(_) {
  return _.element;
}

export function Navigate(props) {
  const { navigate } = useRouter();
  onMount(() => {
    navigate(props.href, { replace: props.replace ?? true });
  });
  return null;
}

export function A(props) {
  const { navigate } = useRouter();
  function onClick(e) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    if (props.target && props.target !== '_self') return;
    const href = props.href;
    if (href.startsWith('http://') || href.startsWith('https://') || href.startsWith('mailto:')) return;
    e.preventDefault();
    navigate(href);
    if (props.onClick) props.onClick(e);
  }
  return (
    <a
      {...props}
      onClick={onClick}
      classList={{ ...(props.classList || {}) }}
    >
      {props.children}
    </a>
  );
}
