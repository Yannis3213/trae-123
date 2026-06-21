import { Links, Meta, Outlet, Scripts, LiveReload } from "@remix-run/react";
import type { LinksFunction } from "@remix-run/node";

export const links: LinksFunction = () => [];

export default function App() {
  return (
    <html lang="zh-CN">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
      </head>
      <body style={{ margin: 0, fontFamily: "'PingFang SC', 'Microsoft YaHei', sans-serif", background: "#f0f2f5", color: "#333" }}>
        <Outlet />
        <Scripts />
        <LiveReload />
      </body>
    </html>
  );
}
