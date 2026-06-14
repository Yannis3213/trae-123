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
  source: {
    entry: {
      index: './src/index.jsx',
    },
  },
  html: {
    title: '财务共享中心-批量导入后校验预算调整单系统',
  },
});
