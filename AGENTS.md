# Skillpath project guidelines

## Collaboration

- Delegate independent work to subagents in separate threads when available. Give each a concrete deliverable, distinct file ownership and verification steps. Keep the main chat available for questions and steering.
- The lead agent integrates changes, runs the combined checks and reports remaining gaps. Preserve concurrent edits. Avoid simultaneous builds that write to the same `dist/`.

## Product and code

- Keep the app in German and use Angular 20 with PrimeNG. Preserve static hosting and offline access to locally saved progress. See [README.md](README.md) for setup and catalog examples.
- Keep roadmap navigation in the page with the skill list on the left and detail on the right. Make both accessible on narrow screens. Training and feedback use full pages. Support keyboard navigation, visible focus and reduced motion.
- Keep scheduling logic in `src/review.ts` independent of rendering and storage. Use local calendar days and explicit test dates. Distinguish research findings from product choices such as exact intervals.
- Schedule learned skills for recurring practice, including older profiles without a review history. Respect prerequisites, prioritize overdue reviews and retain a focus block. Keep pauses and feedback outside active practice time. Only learned skills can earn records.

## Catalog and data

- Edit `src/skills.json` for moves and `src/catalog.json` for levels and initial dances. Array order controls progression. Give each new move an unused numeric ID above the existing maximum. Never renumber or recycle IDs.
- Check level indices, prerequisite references, measurable German goals, record units and tutorial links. Mark demonstration clips with `demo: true`. Preserve chapter timestamps and external fallbacks.
- Keep existing local and Drive JSON readable. Default missing fields and test older saves. Keep guest and Google profiles separate. Confirm before replacing a different save. Protect unsynced local changes on network or authentication failures.
- Keep Google login separate from optional Drive app-data consent. Only the public OAuth client ID belongs in the app. Never store tokens, secrets, credentials or personal progress in source, fixtures or logs.

## Verification

- Install with `npm ci --legacy-peer-deps` when needed. Run `npm start` for local development.
- After app changes, run `npm run build` then `node smoke.mjs` with local Edge. This checks the built app in a temporary profile with external requests blocked. Report live sign-in, Drive and video playback separately.
- Check changed flows on desktop and mobile. For scheduling changes cover early, due, overdue and repeated same-day ratings, missed days, maximum intervals, short sessions and persistence after reload.
