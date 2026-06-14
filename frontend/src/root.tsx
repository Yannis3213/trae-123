import { component$ } from '@builder.io/qwik';
import { QwikCityProvider, RouterOutlet, ServiceWorkerRegister } from '@builder.io/qwik-city';
import './global.css';

export const Root = component$(() => {
  return (
    <QwikCityProvider>
      <head>
        <meta charSet="utf-8" />
        <link rel="manifest" href="/manifest.json" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>电子元器件工厂 - 月底集中处理首检记录系统</title>
        <ServiceWorkerRegister />
      </head>
      <body lang="zh-CN">
        <RouterOutlet />
      </body>
    </QwikCityProvider>
  );
});
