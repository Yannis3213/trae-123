/*
 * WHAT IS THIS FILE?
 *
 * Development entry point using only client-side modules:
 * - Do NOT use this mode in production.
 * - Use this mode for rapid development and debugging (npm run dev)
 * - In this mode the server-side code WILL NOT be executed, and only the client-side modules are downloaded!
 * - For the SSR/WAF/ISR/Node.js server entry point, use `src/entry.ssr.tsx`.
 */
import { render, type RenderOptions } from '@builder.io/qwik';
import Root from './root';

export default function (opts: RenderOptions) {
  return render(document, <Root />, opts);
}
