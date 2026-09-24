# Rule — Deployment

**Applies to:** shipping anything. Three pieces deploy separately.

| Piece | Command | Notes |
|---|---|---|
| Frontend | `vercel --prod` (repo root) | Builds `frontend/`, publishes `frontend/dist` |
| Backend | `npm run deploy:backend` | `clasp push && clasp deploy` |
| Mailer | `npm run deploy:mailer` | Separate Vercel project, root `mailer/` |

## Order matters

Deploy the **backend first** when a change touches the contract. The frontend
build is typed against the contract, so a frontend that expects a new endpoint
will call one the deployed backend does not have yet.

## Apps Script

`clasp deploy` creates a **new version of the existing deployment**, so the
`/exec` URL is unchanged and the frontend's `VITE_WEB_APP_URL` keeps working.
Creating a *new deployment* in the web UI instead mints a different URL and
breaks the frontend until it is updated.

> **Never edit files in the Apps Script web editor.** `clasp push` overwrites
> whatever is there. An edit made in the browser is lost, silently, at the next
> deploy. This is the main thing the clasp migration bought and the main way to
> throw it away.

## Secrets

`MAILER_URL` and `MAILER_SHARED_SECRET` go in **Script Properties**
(Project Settings), never in the `SystemConfig` sheet — anyone who can open the
spreadsheet can read that sheet.

SMTP credentials live in the mailer's Vercel environment variables only.

## Switching mail transport

`MAIL_TRANSPORT` in the `SystemConfig` sheet: `mailapp` (default) or `smtp`.
It is read at call time, so flipping it takes effect immediately with no
redeploy. That is the rollback path if SMTP has an incident.
