declare const __APP_VERSION__: string

interface ImportMetaEnv {
  /** Address and public key of the account server; empty: no accounts. See src/lib/cloud.ts. */
  readonly VITE_CLOUD_URL?: string
  readonly VITE_CLOUD_KEY?: string
}
