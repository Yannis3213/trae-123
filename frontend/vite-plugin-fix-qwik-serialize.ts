import type { Plugin } from 'vite';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const SAFE_STRINGIFY_FN = `function safeStringify(obj){const s=new WeakSet();return JSON.stringify(obj,(k,v)=>{if(typeof v==='object'&&v!==null){if(s.has(v))return'[Circular Reference]';s.add(v);}return v;})}`;

export function applyQwikSerializePatch(rootDir: string): boolean {
  let patched = false;
  try {
    const nodeModulesDir = path.join(rootDir, 'node_modules', '@builder.io', 'qwik', 'dist');
    if (!fs.existsSync(nodeModulesDir)) {
      return false;
    }

    const files = ['optimizer.mjs', 'optimizer.cjs'];
    for (const file of files) {
      const filePath = path.join(nodeModulesDir, file);
      if (!fs.existsSync(filePath)) continue;

      let content = fs.readFileSync(filePath, 'utf-8');
      if (!content.includes('JSON.stringify(serverData)') || content.includes('safeStringify')) {
        continue;
      }

      const result = content
        .replace(
          /function getViteDevIndexHtml\(entryUrl, serverData\)\s*\{/,
          `function getViteDevIndexHtml(entryUrl, serverData){${SAFE_STRINGIFY_FN}`
        )
        .replace(
          /JSON\.stringify\(serverData\)/g,
          'JSON.stringify(safeStringify(serverData))'
        );

      fs.writeFileSync(filePath, result, 'utf-8');
      patched = true;
    }
  } catch (e) {
    console.warn('[fix-qwik-serialize] Patch failed:', e);
  }
  return patched;
}

const GLOBAL_SAFE_STRINGIFY_INJECTION = `
<script>
(function() {
  const _origStringify = JSON.stringify;
  let _inSafeStringify = false;
  JSON.stringify = function(obj, replacer, space) {
    if (_inSafeStringify || !obj || typeof obj !== 'object') {
      return _origStringify.call(this, obj, replacer, space);
    }
    _inSafeStringify = true;
    try {
      const seen = new WeakSet();
      return _origStringify.call(this, obj, function(key, value) {
        if (typeof replacer === 'function') {
          value = replacer.call(this, key, value);
        }
        if (typeof value === 'object' && value !== null) {
          if (seen.has(value)) return '[Circular Reference]';
          seen.add(value);
        }
        return value;
      }, space);
    } finally {
      _inSafeStringify = false;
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
      if (html.includes('serverData') && !html.includes('_inSafeStringify')) {
        return {
          html: html.replace('<head>', `<head>${GLOBAL_SAFE_STRINGIFY_INJECTION}`),
          tags: [],
        };
      }
      return html;
    },
    configureServer(server) {
      const _send = server.httpServer?.emit.bind(server.httpServer);
      server.middlewares.use((req, res, next) => {
        const chunks: Buffer[] = [];
        const origWrite = res.write.bind(res);
        const origEnd = res.end.bind(res);
        let hasPatched = false;

        (res as any).write = function (chunk: any, ...args: any[]) {
          if (!hasPatched && chunk) {
            const str = Buffer.isBuffer(chunk) ? chunk.toString('utf-8') : String(chunk);
            if (str.includes('JSON.parse(') && str.includes('serverData')) {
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
              if (str.includes('JSON.parse(') && str.includes('serverData')) {
                chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(str, 'utf-8'));
                chunk = null;
              }
            }

            if (chunks.length > 0) {
              hasPatched = true;
              const html = Buffer.concat(chunks).toString('utf-8');
              const patched = html.replace(
                /\$\{JSON\.stringify\(serverData\)\}/g,
                '${(()=>{const s=new WeakSet();return JSON.stringify(serverData,(k,v)=>{if(typeof v==="object"&&v!==null){if(s.has(v))return"[Circular]";s.add(v);}return v;})})()}'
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
