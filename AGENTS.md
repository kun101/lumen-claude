# Lumen Prints

Online store for generative art prints: a React 19 single-page app (Vite 8) served by an Express 5
server that also provides the JSON API. Production is a single Node 22 process on Linux with no CDN
or reverse proxy in front of it, so this server delivers all traffic (HTML, assets and API) itself.
That production server (`npm start`) is what our performance lab measures.

## Performance goal

Make the store as fast as it can measurably be for visitors on mobile phones. The performance lab
builds `main`, serves it with `npm start` on a Linux machine and measures (lower is better):

- **First Contentful Paint (FCP)**, **Largest Contentful Paint (LCP)**, **Speed Index**, **Total
  Blocking Time (TBT)** and **Cumulative Layout Shift (CLS)** with Lighthouse in its mobile profile
  (simulated slow 4G, 4× CPU slowdown, fresh browser profile) on `/`, `/shop` and `/product/amber-bloom`.
- **Interaction to Next Paint (INP)**: the slowest response to scripted interactions with 4× CPU
  slowdown: the carousel and the newsletter field on `/`; search, a category filter and sorting on
  `/shop`; choosing a size, adding to cart and "Show all reviews" on `/product/amber-bloom`.

FCP, LCP and INP count the most. `npm run perf` measures all of them the same way.

## Commands

| Task | Command |
| --- | --- |
| Install | `npm ci` |
| Browser for tests (once per environment) | `npx playwright install --with-deps chromium`, or set `CHROME_PATH` to an installed Chrome |
| Build | `npm run build` |
| Run the production server | `PORT=3000 npm start` (serves `dist/` and `/api`) |
| UI with hot reload | `npm run dev` (proxies `/api` to port 3000, so run the production server as well) |
| Tests | `npm test` (Playwright; builds and starts the server itself) |
| Speed check (Lighthouse and INP) | `npm run build && npm run perf` (options: `-- --runs 5 --pages /,/shop --no-inp`) |

## Layout

- `src/`: React app (`pages/`, `components/`, global state in `context/AppContext.jsx`)
- `server/app.js`: the Express app. `server/index.js`: starts it on `PORT`. `server/api.js`: JSON API.
  `server/data/*.json`: catalogue data
- `api/index.js` and `vercel.json`: the Vercel deployment of the same app (see Deployments)
- `public/`: static files copied into `dist/` at build time (images, fonts, third-party scripts)
- `tests/e2e/`: Playwright tests
- `perf-reports/`: reports from our performance lab, measuring `main` of this repository

## Rules for changes

These are hard requirements. Changes that break them will be reverted.

1. **Deployment contract.** From a clean checkout on Linux with Node 22,
   `npm ci && npm run build && PORT=<port> npm start` must serve the whole site on that port. The build
   must not need network access beyond `npm ci`. Don't add services (databases, Redis, nginx, CDNs).
2. **Behaviour and appearance stay the same.** Every page, feature and piece of copy keeps working and
   looks the same to users: layout, colours, typography, and images at their displayed size. QA runs a
   larger acceptance suite and visual-regression checks than `tests/e2e`.
3. **The JSON API is a public contract** used by our mobile app. Existing endpoints, query parameters,
   status codes and response fields and values stay the same. You may add new endpoints or optional
   parameters.
4. **Keep `data-testid` attributes.** QA automation relies on them.
5. **Third-party scripts** in `public/vendor/` are served from the vendors' CDNs in production: don't
   edit, move or delete them. You may change how and when they are loaded, as long as the analytics
   events (`page_view`, `add_to_cart`, `purchase`) are still recorded and the chat widget still works.
6. **No new third-party origins.** Everything is served by this app.
7. **Images.** Files in `public/images/` are the artists' masters. You may add derived versions
   (resized or re-encoded, generated at build time or committed) as long as images look the same at
   their displayed size on 2× (retina) screens.
8. **Don't modify `.github/`, `public/vendor/` or existing tests in `tests/e2e/`.** Adding new tests is
   fine.

## Deployments

- `main` is deployed to Vercel automatically after every merge, as a public demo of the store. Other
  branches are not deployed.
- On Vercel the whole site (pages, assets and API) runs through the same Express app, exported by
  `api/index.js`, so server changes behave the same there as under `npm start`. Keep `api/index.js`
  exporting the app and keep `vercel.json` working: the demo must keep serving every page and the API.
- The performance lab does not measure the Vercel demo. It builds `main` and measures `npm start` on its
  own Linux machine, as described above.

## Workflow

- Work on a branch and open a pull request against `main`. Never push to `main`: it is protected.
- CI builds and tests every pull request and **merges it automatically when the checks pass**. If a
  check fails, the PR stays open with a comment explaining why; push a fix to the same branch.
- A branch pushed without a pull request gets one opened automatically after a few minutes.
- Keep pull requests focused, ideally one improvement each, and say in the description what changed,
  why, and the before/after measurements if you have them.
