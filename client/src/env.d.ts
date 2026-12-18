/// <reference types="vite/client" />
declare module 'virtual:nitro-assets' {
  export const carModels: string[];
  export const music: string[];
}
interface ImportMetaEnv {
  readonly VITE_SERVER_URL?: string;
}
/** Build date/time stamp, shown in the menu so players can tell which version they run. */
declare const __BUILD_ID__: string;
