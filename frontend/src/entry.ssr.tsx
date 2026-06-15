import { renderToStream, type RenderToStreamOptions } from "@builder.io/qwik/server";
import { App } from "./app";
import "./global.css";

export default function (opts: RenderToStreamOptions) {
  return renderToStream(<App />, {
    ...opts,
  });
}
