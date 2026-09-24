# @hbac/backend — Google Apps Script

The Sheet is the database. This package holds the Apps Script sources, pushed
with `clasp` instead of pasted into the web editor.

## First-time setup

```bash
cp .clasp.json.example .clasp.json     # then paste the real scriptId
npx clasp login
```

`.clasp.json` is gitignored: the scriptId identifies one specific deployment,
so staging and production each keep their own.

## Deploy

```bash
npm run deploy -w @hbac/backend        # clasp push && clasp deploy
```

`clasp deploy` creates a **new version of the existing deployment**, so the
`/exec` URL does not change and the frontend's `VITE_WEB_APP_URL` keeps working.

> **Do not edit these files in the Apps Script web editor.** `clasp push`
> overwrites whatever is there, so an edit made in the browser is lost without
> warning at the next deploy.

## File order matters

Apps Script concatenates files in the order the project lists them, so
`filePushOrder` in `.clasp.json` pins it. The numeric prefixes keep that order
obvious at a glance.

`98_actions.generated.js` is generated — run `npm run gen:router` from the repo
root after changing `shared/contract`, and never edit it by hand.
