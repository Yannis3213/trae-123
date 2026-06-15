import {
  createStartHandler,
  defaultStreamHandler,
} from "@tanstack/start/server";
import { getRouterManifest } from "@tanstack/start/router-manifest";
import createRouter from "./router";

// @ts-expect-error - TanStack Start 1.52 internal types mismatch, runtime works
export default createStartHandler({
  createRouter,
  getRouterManifest,
})(defaultStreamHandler);
