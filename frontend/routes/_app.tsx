import { AppProps } from '$fresh/server.ts';

export default function App({ Component }: AppProps) {
  return (
    <html>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>物业服务中心 - 装修审批管理系统</title>
        <style>
          {`
            * { box-sizing: border-box; }
            body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; -webkit-font-smoothing: antialiased; color: #0f172a; }
            a { color: inherit; }
            input:focus, select:focus, textarea:focus, button:focus { outline: none; border-color: #3b82f6; box-shadow: 0 0 0 3px rgba(59,130,246,0.15); }
            ::-webkit-scrollbar { width: 8px; height: 8px; }
            ::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 4px; }
            ::-webkit-scrollbar-track { background: transparent; }
          `}
        </style>
      </head>
      <body>
        <Component />
      </body>
    </html>
  );
}
