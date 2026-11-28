<!--
PR text is in English: a short title, then short bullets. No tool or bot sign-off lines (for example "Generated with ...").
-->

## Summary

- 

## Testing

- [ ] `npx tsc -b` clean
- [ ] `npm run test` green
- [ ] `npm run build && npm run e2e` green (when screens or the API change)
- [ ] Tried on staging after merging into `staging`

## Touches

- [ ] New migration (add tables or columns only; dropping or rebuilding a table is done by hand, see `.claude/rules/deploy.md`)
- [ ] New action in `shared/contract/src/actions.ts` (read `.claude/rules/api-contract.md`)
- [ ] Anything reachable without signing in (read `.claude/rules/public-surface.md`)
- [ ] On-screen text (no `·` or `—`, see `.claude/rules/ui-conventions.md`)
