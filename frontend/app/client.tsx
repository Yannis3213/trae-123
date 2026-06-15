import { StartClient } from "@tanstack/start";
import { hydrateRoot, createRoot } from "react-dom/client";
import createRouter from "./router";
import "./styles/globals.css";

const router = createRouter();

// @ts-expect-error - TanStack Start 1.52 internal types mismatch, runtime works
const component = <StartClient router={router} />;

const rootEl = document.getElementById("root")!;
if (rootEl.innerHTML) {
  hydrateRoot(rootEl, component);
} else {
  createRoot(rootEl).render(component);
}
