// This file can be used to add references for global types like `vite/client`.

// Add global Qwik types
import type { QwikCityEnvData } from '@builder.io/qwik-city';

declare global {
  interface QwikCityPlatform {}
  interface ImportMetaEnv {
    readonly VITE_BACKEND_URL: string;
  }
  interface ImportMeta {
    readonly env: ImportMetaEnv;
  }
}

export {};
