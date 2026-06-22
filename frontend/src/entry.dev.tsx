/*
 * WHAT IS THIS FILE?
 *
 * Development entry point using only client-side modules:
 * - Do NOT use this pattern in production!
 * - Use entry.ssr.tsx for a true server side rendering or static rendering.
 */
import { render, type RenderOptions } from "@builder.io/qwik";
import Root from "./root";

export default function (opts: RenderOptions) {
  return render(document, <Root />, opts);
}
