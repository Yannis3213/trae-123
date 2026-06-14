import { defineConfig } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';

export default defineConfig({
  plugins: [pluginReact()],
  server: {
    port: 3106,
    proxy: {
      '/api': {
        target: 'http://localhost:8106',
        changeOrigin: true,
      },
    },
  },
  source: {
    entry: {
      index: './src/main.tsx',
    },
  },
  html: {
    title: '生鲜超市-月底集中处理损耗记录系统',
    tags: [
      {
        tag: 'link',
        attrs: {
          rel: 'preconnect',
          href: 'https://fonts.googleapis.com',
        },
        head: true,
      },
      {
        tag: 'link',
        attrs: {
          rel: 'preconnect',
          href: 'https://fonts.gstatic.com',
          crossorigin: '',
        },
        head: true,
      },
      {
        tag: 'link',
        attrs: {
          rel: 'stylesheet',
          href: 'https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@300;400;500;600;700&display=swap',
        },
        head: true,
      },
    ],
  },
  tools: {
    rspack: {
      resolve: {
        alias: {
          '@': './src',
          '@shared': './shared',
        },
      },
    },
  },
});
