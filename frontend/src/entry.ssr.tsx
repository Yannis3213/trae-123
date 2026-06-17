import {
  createQwikCity,
  type PlatformNode,
} from '@builder.io/qwik-city/middleware/node';
import Root from './root';
import qwikCityPlan from '@qwik-city-plan';
import { manifest } from '@qwik-client-manifest';

declare global {
  interface QwikCityPlatform extends PlatformNode {}
}

export default createQwikCity({
  render: Root,
  qwikCityPlan,
  manifest,
  static: {
    generate: false,
  },
});
