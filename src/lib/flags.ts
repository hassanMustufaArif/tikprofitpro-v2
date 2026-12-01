/**
 * Feature flags read at build time (Cloudflare Pages > Settings > Environment variables).
 * Both off = the app looks and behaves exactly as before. The server enforces every lock on its own
 * (CREATORS_V2_ENABLED / FREE_BLUR_ENABLED on the API); these only decide what the UI renders.
 */
const on = (v: unknown) => ["1", "true", "yes", "on"].includes(String(v ?? "").trim().toLowerCase());

export const CREATORS_V2 = on(import.meta.env.VITE_CREATORS_V2);
export const FREE_BLUR = on(import.meta.env.VITE_FREE_BLUR);
