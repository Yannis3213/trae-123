import { QwikCityProvider, RouterOutlet, ServiceWorkerRegister } from '@builder.io/qwik-city';
import { Root as QwikRoot } from '@builder.io/qwik';
import './global.css';

export const Root: QwikRoot = () => {
  return (
    <QwikCityProvider>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>备件领用单系统</title>
      </head>
      <body lang="zh-CN">
        <RouterOutlet />
        <ServiceWorkerRegister />
      </body>
    </QwikCityProvider>
  );
};
