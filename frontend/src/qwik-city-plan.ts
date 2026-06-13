/* @public */
export type Plan = {
  routes: PlanRoute[];
  menus: any;
  redirects: any;
  breadcrumbs: any;
  cacheControl: any;
  basePathname: string;
  trailingSlash: boolean;
  buildDir: string;
  exactClientUrls?: string[];
  debug?: boolean;
};

export type PlanRoute = {
  pattern: RegExp;
  paramNames: string[];
  layoutIds: string[];
  routeId?: string;
  loaders?: string[];
  actions?: string[];
  endpoint?: string;
};

export const routes: PlanRoute[] = [];

export const menus = {};

export const redirects = [];

export const breadcrumbs = {};

export const cacheControl = {};

export const basePathname = '/';

export const trailingSlash = false;

export const buildDir = 'build';

export const debug = false;

export const qwikCityPlan: Plan = {
  routes,
  menus,
  redirects,
  breadcrumbs,
  cacheControl,
  basePathname,
  trailingSlash,
  buildDir,
  debug,
};

export default qwikCityPlan;
