# HBAC

[![CI](https://github.com/ndlxiv/hbac/actions/workflows/ci.yml/badge.svg)](https://github.com/ndlxiv/hbac/actions/workflows/ci.yml)
[![Deploy](https://github.com/ndlxiv/hbac/actions/workflows/deploy.yml/badge.svg)](https://github.com/ndlxiv/hbac/actions/workflows/deploy.yml)
![Node](https://img.shields.io/badge/node-22-339933?logo=node.js&logoColor=white)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare&logoColor=white)
![License](https://img.shields.io/badge/license-proprietary-lightgrey)

Website and internal system of HBAC (HUST Business Analytics Club): landing page, news, the HBAAC competition page and
a members' area (finance, events, tasks, documents, mail). The interface is in Vietnamese. Everything runs on
Cloudflare as a single Worker.

| Environment | URL | Branch |
|---|---|---|
| Production | https://hbac.io.vn | `main` |
| Staging | https://staging.hbac.io.vn | `staging` |

## Tech stack

- **Frontend:** React, Vite, TypeScript, Tailwind CSS
- **API:** Hono on Cloudflare Workers
- **Data:** D1, KV, R2, Durable Objects, Cron Triggers
- **Testing:** Vitest, Playwright

## Getting started

Requires Git and Node.js 22 (20 at least). No Cloudflare or mail account is needed to run locally.

```bash
git clone https://github.com/ndlxiv/hbac.git && cd hbac
npm ci
cp api/.dev.vars.example api/.dev.vars   # set AUTH_SECRET (32 characters or more)
npm run db:migrate:local
npm run build
npm run dev                              # http://localhost:8787
```

UI only, on mock data: `VITE_USE_MOCK=1 npm run dev:frontend`.

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Run the Worker locally on port 8787 |
| `npm run build` | Build the shared packages and the frontend |
| `npm run typecheck` | Type-check the whole repository |
| `npm run lint` | Run ESLint |
| `npm run test` | Run the unit tests of every workspace |
| `npm run e2e` | Run the end-to-end tests (build first) |
| `npm run db:migrate:local` | Apply migrations to the local database |
| `npm run deploy:staging` | Deploy to staging by hand |

## License

Proprietary, all rights reserved: see [LICENSE](LICENSE). The HBAC and HBAAC names, logos, images and content are not
covered by it; third-party libraries and fonts keep their own licenses.
