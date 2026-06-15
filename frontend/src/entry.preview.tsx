import { renderToStream } from "@builder.io/qwik/server";
import { App } from "./app";
import "./global.css";

export default function (opts: any) {
  return renderToStream(<App />, {
    ...opts,
  });
}
