import type { RenderOptions } from '@builder.io/qwik';
import { renderToString } from '@builder.io/qwik/server';
import { manifest } from '@qwik-client-manifest';
import Root from './root';

export function extractBase({ serverData }: RenderOptions): string {
  if (!serverData) {
    return '/';
  }
  return serverData.url;
}

export default function (opts: RenderOptions) {
  return renderToString(<Root />, {
    manifest,
    ...opts,
    // Use container attributes to set attributes on the html tag.
    containerAttributes: {
      lang: 'zh-CN',
      ...opts.containerAttributes,
    },
    serverData: opts.serverData,
  });
}
