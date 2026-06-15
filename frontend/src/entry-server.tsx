import { createHandler, StartServer } from "@solidjs/start/server";

export default createHandler(() => (
  <StartServer
    document={({ assets, children, scripts }) => (
      <html lang="zh-CN">
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <link rel="icon" href="/favicon.ico" />
          <title>B2B批发平台 - 批量导入后校验授信申请系统</title>
          <script src="https://cdn.tailwindcss.com"></script>
          {assets}
        </head>
        <body class="bg-gray-50">
          <div id="app">{children}</div>
          {scripts}
        </body>
      </html>
    )}
  />
));
