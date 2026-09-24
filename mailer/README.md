# @hbac/mailer — SMTP service

## Why this exists

**Apps Script cannot speak SMTP.** The runtime offers `UrlFetchApp` (HTTP only)
and no raw sockets, so ports 587/465 are unreachable from there. Anything
calling itself "SMTP in Apps Script" is really an HTTP API call to a provider.

Real SMTP needs a Node process. This is it: one endpoint, deployed as a Vercel
function, that the Apps Script backend calls over HTTPS.

```
Apps Script ──HMAC-signed POST──▶ /api/send ──nodemailer──▶ SMTP provider ──▶ inbox
```

## What it buys over MailApp

| | `MailApp` | this service |
|---|---|---|
| Daily cap | 100 (consumer Gmail) / 2000 (Workspace) | the provider's, e.g. Brevo 300/day free |
| Sender | the Gmail account that deployed the script | your own domain with SPF + DKIM |
| Failures | swallowed; the caller logged "processed" either way | per-address SMTP error, logged and returned |

## Security

The endpoint is public — Apps Script cannot present a client certificate — so
the HMAC is the only thing in front of it:

- HMAC-SHA256 over `timestamp + "." + rawBody`, hex, in `X-HBAC-Signature`.
- Verified against the **raw** body, before JSON parsing.
- Timestamps more than 5 minutes old **or in the future** are rejected, which
  bounds replay.
- `to` must be a single address; a comma-separated list is refused so one
  compromised call cannot become a broadcast.
- `subject` may not contain CR/LF (header injection).

`test/signature-compat.test.ts` signs with the **real** Apps Script code and
verifies with the **real** mailer code. The two sides are separate
implementations of the same scheme, and that test is what stops them drifting —
a drift whose only production symptom would be "all email stopped".

## Setup

```bash
cp .env.example .env            # fill in the SMTP provider details
openssl rand -hex 32            # MAILER_SHARED_SECRET
npm run deploy -w @hbac/mailer  # vercel --prod
```

Then, on the Apps Script side (**Project Settings → Script Properties**, not the
`SystemConfig` sheet — that sheet is readable by anyone who can open the
spreadsheet):

| Property | Value |
|---|---|
| `MAILER_URL` | `https://<deployment>/api/send` |
| `MAILER_SHARED_SECRET` | the same secret |

## Switching traffic over

`MAIL_TRANSPORT` in the `SystemConfig` sheet decides the route:

- `mailapp` — MailApp only. **This is the default**, so deploying the backend
  does not change how mail is sent.
- `smtp` — use this service, falling back to MailApp if it fails.

Because it is a sheet value and not code, rolling back after an incident is
immediate and needs no redeploy.
