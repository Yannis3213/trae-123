import { renderToString, type RenderToStreamOptions } from '@builder.io/qwik/server';
import { Root } from './root';

export default function (opts: RenderToStreamOptions) {
  return renderToString(<Root />, opts);
}
