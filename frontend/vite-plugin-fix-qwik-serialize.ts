import type { Plugin } from 'vite';

const GLOBAL_SAFE_STRINGIFY_INJECTION = `
<script>
(function() {
  if ((window as any).__SAFE_STRINGIFY_INSTALLED__) return;
  (window as any).__SAFE_STRINGIFY_INSTALLED__ = true;
  const _origStringify = JSON.stringify;
  let _guard = false;
  const BLOCKED_KEYS = new Set([
    'socket','parser','_httpMessage','_httpAgent','_events','_eventsCount',
    '_maxListeners','client','_consuming','_dumped','req','res',
    'connection','readable','writable','server','domain','_readableState',
    '_writableState','allowHalfOpen','httpModule','httpParser',
    'rawHeaders','rawTrailers','joinDuplicateHeaders','aborted',
    'upgrade','clientConn','sharedMap','originalUrl','_parsedUrl',
    'statusCode','statusMessage','loadedRoute','node','_qContext','_qObj'
  ]);
  const BLOCKED_TYPES = new Set([
    'Socket','Server','HTTPParser','IncomingMessage','ServerResponse',
    'Transform','Readable','Writable','Duplex','Domain','TLSSocket'
  ]);
  JSON.stringify = function(obj, replacer, space) {
    if (_guard || obj === null || typeof obj !== 'object') {
      return _origStringify.call(this, obj, replacer, space);
    }
    _guard = true;
    try {
      const seen = new WeakSet();
      const wrappedReplacer = function(key, val) {
        let v = val;
        if (typeof replacer === 'function') {
          v = replacer.call(this, key, v);
        } else if (Array.isArray(replacer)) {
          if (key !== '' && !replacer.includes(key)) return undefined;
        }
        if (key !== '' && BLOCKED_KEYS.has(key)) {
          return '[' + (typeof v) + ']';
        }
        if (v !== null && typeof v === 'object') {
          const cn = v.constructor && v.constructor.name;
          if (cn && BLOCKED_TYPES.has(cn)) return '[' + cn + ']';
          if (seen.has(v)) return '[Circular Reference]';
          seen.add(v);
        }
        return v;
      };
      return _origStringify.call(this, obj, wrappedReplacer, space);
    } finally {
      _guard = false;
    }
  };
})();
</script>
`;

export default function fixQwikSerialize(): Plugin {
  return {
    name: 'fix-qwik-serialize',
    enforce: 'pre',
    transformIndexHtml(html) {
      if (!html.includes('__SAFE_STRINGIFY_INSTALLED__')) {
        return {
          html: html.replace('<head>', `<head>${GLOBAL_SAFE_STRINGIFY_INJECTION}`),
          tags: [],
        };
      }
      return html;
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const chunks: Buffer[] = [];
        const origWrite = res.write.bind(res);
        const origEnd = res.end.bind(res);
        let hasPatched = false;
        let isHtml = false;

        (res as any).write = function (chunk: any, ...args: any[]) {
          if (!hasPatched && chunk) {
            const str = Buffer.isBuffer(chunk) ? chunk.toString('utf-8') : String(chunk);
            if (!isHtml) {
              const contentType = res.getHeader('content-type');
              if (contentType && String(contentType).includes('text/html')) {
                isHtml = true;
              }
            }
            if (isHtml && (str.includes('serverData') || str.includes('JSON.parse'))) {
              chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(str, 'utf-8'));
              return true;
            }
          }
          return origWrite(chunk, ...args);
        };

        (res as any).end = function (chunk: any, ...args: any[]) {
          if (!hasPatched && (chunks.length > 0 || chunk)) {
            if (chunk) {
              const str = Buffer.isBuffer(chunk) ? chunk.toString('utf-8') : String(chunk);
              if (str.includes('serverData') || str.includes('JSON.parse')) {
                chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(str, 'utf-8'));
                chunk = null;
              }
            }

            if (chunks.length > 0) {
              hasPatched = true;
              const html = Buffer.concat(chunks).toString('utf-8');
              const safeReplacer = '((k,v)=>{try{const s=new WeakSet();return JSON.stringify(v,(kk,vv)=>{if(typeof vv==="object"&&vv!==null){const cn=vv.constructor&&vv.constructor.name;if(cn&&["Socket","Server","HTTPParser","IncomingMessage","ServerResponse","TLSSocket"].includes(cn))return"["+cn+"]";if(s.has(vv))return"[Circular]";s.add(vv);}return vv;})}catch(e){return"null"}})(0,';
              const patched = html.replace(
                /JSON\.stringify\(serverData\)/g,
                `${safeReplacer}serverData)`
              );
              return origEnd(Buffer.from(patched, 'utf-8'), ...args);
            }
          }
          return origEnd(chunk, ...args);
        };
        next();
      });
    },
  };
}
