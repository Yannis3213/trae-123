import React from 'react';
import { createRootRoute, Outlet, HeadContent, Scripts } from '@tanstack/react-router';

export const Route = createRootRoute({
  component: RootComponent,
});

function RootComponent() {
  return (
    <html lang="zh-CN">
      <head>
        <HeadContent />
        <meta charSet="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>小贷公司 - 贷后跟进单处理系统</title>
        <script src="https://cdn.tailwindcss.com" />
      </head>
      <body className="bg-gray-50 min-h-screen">
        <Outlet />
        <Scripts />
      </body>
    </html>
  );
}
