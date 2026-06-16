import { createEffect } from 'solid-js';

export function parseHash() {
  const hash = window.location.hash.replace(/^#/, '') || '/';
  const [pathRaw, queryRaw = ''] = hash.split('?');
  const path = pathRaw || '/';
  const query = {};
  queryRaw.split('&').filter(Boolean).forEach(kv => {
    const [k, v] = kv.split('=');
    if (k) query[decodeURIComponent(k)] = decodeURIComponent(v || '');
  });
  return { path, query };
}

export function useNavigate() {
  return (to) => {
    if (to === -1) window.history.back();
    else window.location.hash = to.startsWith('#') ? to : '#' + to;
  };
}

export function useLocation() {
  return parseHash();
}

export function useParams() {
  const { path } = parseHash();
  const params = {};
  const detail = path.match(/^\/complaint\/(\d+)$/);
  if (detail) params.id = detail[1];
  return params;
}

export function Navigate({ href }) {
  createEffect(() => {
    window.location.hash = href.startsWith('#') ? href : '#' + href;
  });
  return null;
}
