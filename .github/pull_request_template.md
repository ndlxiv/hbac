<!--
PR text is in English: a short title, then short bullets. No tool or bot sign-off lines (for example "Generated with ...").
-->

## Linked Issue

- Closes #<issue_number>

## Summary

- 

## Testing

- [ ] `npx tsc -b` clean
- [ ] `npm run test` green
- [ ] `npm run build && npm run e2e` green (when screens or the API change)
- [ ] Tried on staging after merging into `staging`

## Documentation & Touches

- [ ] Updated `/docs` (if API, database, or configuration changed)
- [ ] Notified BA/PM to update GitHub Wiki (if business flow or PRD changed)
- [ ] New migration (add tables or columns only; dropping or rebuilding a table is done by hand, see `.agents/rules/deploy.md`)
- [ ] New action in `shared/contract/src/actions.ts` (read `.agents/rules/api-contract.md`)
- [ ] Anything reachable without signing in (read `.agents/rules/public-surface.md`)
- [ ] On-screen text (no `·` or `—`, see `.agents/rules/ui-conventions.md`)
