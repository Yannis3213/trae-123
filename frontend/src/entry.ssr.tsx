import { renderToStream } from '@builder.io/qwik/server';
import Root from './root';
import { manifest } from '@qwik-client-manifest';

export default function (opts: any) {
  return renderToStream(<Root />, {
    manifest,
    ...opts,
  });
}
