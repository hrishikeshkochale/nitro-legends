/// <reference types="vite/client" />
declare module 'virtual:nitro-assets' {
  export const carModels: string[];
  export const music: string[];
}
interface ImportMetaEnv {
  readonly VITE_SERVER_URL?: string;
}
