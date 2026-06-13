import { defineConfig } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';

export default defineConfig({
  plugins: [pluginReact()],
  server: {
    port: 3105,
    host: '0.0.0.0',
  },
  preview: {
    port: 3105,
  },
  html: {
    title: '中医馆-月底集中处理复诊记录系统',
  },
  output: {
    assetPrefix: '/',
  },
});
