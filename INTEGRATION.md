# Serving the app at hobbyplate.com/jazzroutine

## How it is wired

The app is its own Vercel project, `ear-training-app` (team scope `mo-hi-puppyhood`). Visitors reach it through
the **hobbyplate** hub: a separate Vercel project (`~/Desktop/ai/hobbyplate/`) that owns `hobbyplate.com` and proxies
`/jazzroutine/*` to this project's production alias.

```
browser ── hobbyplate.com/jazzroutine/practice
              │  hub vercel.json rewrite (a proxy: the address bar keeps the hobbyplate.com URL)
              ▼
         ear-training-app-zeta.vercel.app/practice
              │  this repo's vercel.json: SPA fallback, so any unknown path serves index.html
              ▼
         index.html → React Router (basename = /jazzroutine) renders /practice
```

| Piece | Where | Setting |
|---|---|---|
| Hub rewrites | `hobbyplate/vercel.json` | `/jazzroutine`, `/jazzroutine/`, `/jazzroutine/:path*` → `https://ear-training-app-zeta.vercel.app/:path*` |
| Path prefix | Vercel → ear-training-app → Settings → Environment Variables | `PUBLIC_URL=/jazzroutine` (Config, Production) |
| CI warnings | same place | `CI=false` (Config, Production), so ESLint warnings don't fail `react-scripts build` |
| Router | `src/index.tsx` | `<BrowserRouter basename={process.env.PUBLIC_URL}>` |
| Assets | `public/index.html` | every link uses `%PUBLIC_URL%/…` |

## Why `PUBLIC_URL` matters

Create React App writes `PUBLIC_URL` into every asset URL (`/jazzroutine/static/js/main.*.js`) and into the
router's basename at build time. The browser requests those prefixed paths from hobbyplate.com, and the hub strips
`/jazzroutine` before forwarding, so they reach this project at `/static/...`.

Consequences:
- **Production builds only work under `/jazzroutine`.** `ear-training-app-zeta.vercel.app/` by itself loads a blank
  page, because its assets point at `/jazzroutine/static/...`. That's expected.
- **Local dev is unaffected.** `npm start` has no `PUBLIC_URL`, so it serves at `/`.
- **Internal links must go through React Router** (`<Link>`, `navigate()`), or use `process.env.PUBLIC_URL`. A
  hard-coded `href="/something"` would leave the app and hit the hub's landing page.
- New files in `public/` must be referenced as `%PUBLIC_URL%/file` (HTML) or `` `${process.env.PUBLIC_URL}/file` ``
  (TS).

## Deploying

```bash
vercel --prod --scope mo-hi-puppyhood      # from this folder; pass --scope, or the CLI says "Not authorized"
```

Or in the dashboard: Deployments → ⋯ → **Redeploy** on the latest production deployment, with the build cache off
after any environment-variable change. Git is not connected, so a push does not deploy.

- **A dashboard Redeploy rebuilds the old upload, not your latest code.** Before 2026-12-16 the live build predated
  `basename={process.env.PUBLIC_URL}` (commit `c610c01`), and the app showed `No routes matched location
  "/jazzroutine"` on a blank page. To ship new code, deploy from the CLI.
- `vercel --prod` uploads the working tree, uncommitted edits included. To ship only committed code, export a clean
  copy first: `git archive HEAD | tar -x -C <dir>`, then copy `.env` and `.vercel/` into it and deploy from there.
- The Firebase `REACT_APP_FIREBASE_*` values come from the git-ignored `.env`. They are not set on Vercel, so the
  upload must include `.env`.

## Firebase

If sign-in is used, `hobbyplate.com` must be listed under Firebase console → Authentication → Settings →
**Authorized domains**. Otherwise sign-in popups and redirects are refused on the live site.

## Checking it

1. `https://hobbyplate.com/jazzroutine` loads the app, not a blank page.
2. DevTools → Network: `main.*.js` and `main.*.css` load from `/jazzroutine/static/...` with status 200.
3. Navigate to another screen, then reload the page: the same screen comes back, with no 404.
4. Open a deep link (`hobbyplate.com/jazzroutine/<route>`) in a new tab: it opens on that screen.
5. `https://hobbyplate.com/` shows the hub, with a Jazz Routine card linking to `/jazzroutine`.

## Changing the path

To move the app to another path (say `/ear`), change all three together:
1. `PUBLIC_URL=/ear` in Vercel, then redeploy with the cache off;
2. the `/jazzroutine` rules and the card link in `hobbyplate/vercel.json` and `hobbyplate/index.html`, then
   redeploy the hub;
3. this file.
