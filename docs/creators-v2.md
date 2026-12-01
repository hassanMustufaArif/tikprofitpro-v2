# Creators v2 + Free blur (app side)

Behind two build-time flags (Cloudflare Pages env vars, redeploy after changing):

- `VITE_CREATORS_V2=true`: the product drawer shows "Creators selling this" (exact + similar + Find more).
- `VITE_FREE_BLUR=true`: for Free users, blurred revenue/units after the top 3 rows, "10 of N" upgrade rows, a supplier teaser (count + margin range, cost and link locked), masked creator emails, and the unlock button ("Unlock this product for $1 / or go Pro for unlimited").

Both off = the app is unchanged. The API enforces every lock itself (CREATORS_V2_ENABLED / FREE_BLUR_ENABLED);
blurred cells are fake placeholders because the API never sends the locked values.

Code: `src/lib/flags.ts`, `src/components/ProductUnlock.tsx`, `src/pages/Products.tsx`, new calls in `src/lib/api.ts`.
After an unlock checkout Lemon Squeezy returns to `/products?unlock=success&product=<id>`; the page re-reads access for up to 2 minutes.
Full setup, env vars and the Windows test guide: `CREATORS_V2.md` in the API repo (profitscout).
