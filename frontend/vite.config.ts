import { defineConfig } from 'vite';
import { qwikCity } from '@builder.io/qwik-city/vite';
import { qwikVite } from '@builder.io/qwik/optimizer';
import path from 'path';
import { fileURLToPath } from 'url';
import fixQwikSerialize, { applyQwikSerializePatch } from './vite-plugin-fix-qwik-serialize';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

(function installGlobalSafeStringify() {
  const _orig = JSON.stringify;
  let _guard = false;
  const BLOCKED_KEYS = new Set([
    'socket', 'parser', '_httpMessage', '_httpAgent', '_events', '_eventsCount',
    '_maxListeners', 'client', '_consuming', '_dumped', 'req', 'res',
    'connection', 'readable', 'writable', 'server', 'domain', '_readableState',
    '_writableState', 'allowHalfOpen', 'httpModule', 'httpParser',
    'rawHeaders', 'rawTrailers', 'joinDuplicateHeaders', 'aborted',
    'upgrade', 'clientConn', 'sharedMap', 'originalUrl', '_parsedUrl',
    'statusCode', 'statusMessage', 'loadedRoute', 'node',
  ]);
  const BLOCKED_TYPES = new Set([
    'Socket', 'Server', 'HTTPParser', 'IncomingMessage', 'ServerResponse',
    'Transform', 'Readable', 'Writable', 'Duplex', 'Domain',
  ]);
  (JSON as any).stringify = function (value: any, replacer?: any, space?: any) {
    if (_guard) return _orig.call(this, value, replacer, space);
    _guard = true;
    try {
      const seen = new WeakSet();
      const wrappedReplacer = function (this: any, key: string, val: any) {
        let v = val;
        if (typeof replacer === 'function') {
          v = replacer.call(this, key, v);
        } else if (Array.isArray(replacer)) {
          if (key !== '' && !replacer.includes(key)) return undefined;
        }
        if (key !== '' && BLOCKED_KEYS.has(key)) {
          return `[${typeof v}]`;
        }
        if (v !== null && typeof v === 'object') {
          const cn = v.constructor?.name;
          if (cn && BLOCKED_TYPES.has(cn)) {
            return `[${cn}]`;
          }
          if (seen.has(v)) return '[Circular Reference]';
          seen.add(v);
        }
        return v;
      };
      return _orig.call(this, value, wrappedReplacer, space);
    } finally {
      _guard = false;
    }
  };
})();

const patchApplied = applyQwikSerializePatch(__dirname);
if (patchApplied) {
  console.log('[fix-qwik-serialize] Applied patch at startup');
}

export default defineConfig(() => {
  return {
    plugins: [
      fixQwikSerialize(),
      qwikCity(),
      qwikVite(),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    server: {
      port: 3009,
      host: true,
      proxy: {
        '/api': {
          target: 'http://localhost:8009',
          changeOrigin: true,
        },
      },
    },
    preview: {
      port: 3009,
    },
  };
});
