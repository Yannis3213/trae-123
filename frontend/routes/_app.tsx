import { AppProps } from "$fresh/server.ts";

export default function App({ Component }: AppProps) {
  return (
    <html lang="zh-CN">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>跨境电商-批量导入后校验补货计划单系统</title>
      </head>
      <body>
        <Component />
        <script type="module" src="/static/client.ts"></script>
      </body>
    </html>
  );
}
