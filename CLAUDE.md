# CANsensus: rules for anyone building here

CANsensus is a free, no-stakes Canadian prediction and polling app. People make probability calls ("62% chance") on Canadian questions and see where Canada lands, split by province. It has no money anywhere. The quality bar is a $10M-budget app: the code is advanced (typed, tested, fast, accessible) and the design is articulate (one design system, intentional type and spacing, and every screen says one thing).

## Hard rules (never break these)

1. **No betting language, anywhere:** UI, code names, comments, commits, test data. Banned: bet, wager, odds, parlay, slip, payout, stake, jackpot, pick (as a noun for a forecast), lock (as "lock in"), buy/sell (for a forecast), price, cents (¢), P&L, profit. Use: call, forecast, probability, "62% chance", crowd, "Canada says", "Make your call", "Called it!". `tests/unit/vocabulary.test.ts` enforces this on every dictionary string.
2. **Everything is EN and FR.** No user-facing string is hard-coded in a component. Every string lives in `src/i18n/dictionaries/{en,fr}.ts`, and both files must have the same keys (enforced by a test). French is Quebec French, written for real readers. See the `consensa-voice` skill.
3. **Play money, no value.** Points and scores can never be bought, sold, cashed out, transferred or redeemed. Never write copy implying they might be later. Every surface carries "Free · No money · No prizes · 18+" (see Legal guardrails below).
4. **AI explains, never tips.** "Why it moved" copy describes what changed and cites sources. It never says what to call.
5. **Branch-only.** Never commit to `main`. Work on a branch and open a PR. CI must be green before merge.
6. **Nothing deleted without asking.** Don't delete files, data, branches or migrations unless zack asked for that specific deletion.
7. **Data stays in Canada.** Supabase runs in ca-central-1 (Montreal). Product analytics, if switched on, is only the self-hosted PostHog in Montreal (`src/lib/analytics.ts`). Never add a tracker, font CDN or analytics script that sends user data elsewhere without a privacy review. Server functions run in Montréal (`yul1`, `vercel.json`). The one approved exception (zack, 2026-11-11): Vercel, a US company, keeps short request logs with IP addresses. The PIA and Vercel's DPA cover it. Any other flow out of Canada needs LEX's check and zack's sign-off.
8. **No gambling advertisers or links.** No sportsbook, casino, lottery, prediction-market or crypto-trading ads, affiliates or links.

## Legal guardrails (LEX)

Full checklist: `docs/legal/consensa-build-guardrails.md`. Read it before touching points, ads, prizes, signup, data exports or partners. **The one rule:** we copy Polymarket and Kalshi's product and UX, never their money mechanics. Nothing a user has, earns or does may ever be worth money.

- No purchase, top-up, cash-out, redemption, transfer or gifting of points or scores. Block it at the database level, and build no API that moves points between users. A premium tier sells features only (stats, history, no ads).
- Every question screen shows the no-value label from the dictionary (`legal.noValue`): "Free to play. No cash value. No purchase necessary." / « Gratuit. Aucune valeur monétaire. Aucun achat requis. » If points are ever added, switch to LEX's exact wording: "Play points. No cash value. No purchase necessary."
- Leaderboards rank accuracy (Brier or log score), never points "won".
- Ads: block gambling, betting, prediction-market and crypto-trading categories at the ad network. An ad never gates a forecast. No public "real money" or "coming soon" copy.
- Questions: nothing on unlawful activity, private lives, deaths or tragedies. Sports only with probability framing and no sportsbook links. Elections are allowed as forecasts and polls, but they're off at launch as a product choice, and never persuasive.
- Prizes are off at launch and behind a feature flag that defaults to off. Turning one on needs legal sign-off.
- Signup: an 18+ gate and three separate, unticked consents: terms, aggregated-data licensing, and marketing email (CASL). Privacy policy linked. EN/FR parity for terms, privacy and support.
- Data exports are aggregates only, with a minimum cell size. Never export at user level.
- **Stop and ask LEX** before merging anything that adds payments, moves value between users, adds prizes, adds gambling or crypto ads, uses odds or payout language, exports user-level data, or involves a gaming partner.

## Stack

Versions and libraries are in `package.json`. The rules that aren't:

- Components use PRISM's tokens only (see Design system): no raw hex colours or one-off pixel values.
- Zod validates every external input (route params, API bodies, data from the source feeds).
- No Sentry or other outside error tracker (LEX, 2026-11-17, data residency): errors go to our own Supabase error log.

## Layout rules

- `src/lib/` and `src/engine/` (PULSE, the question engine; see `docs/engine/README.md`) stay framework-free and unit-tested.
- Every question in `src/content/` has EN and FR text, an official resolution source and a close date.
- A component in `src/components/` gets its strings as props or from the dictionary, never inline.

## Design system (PRISM's brand kit is the source of truth)

- **Never redefine tokens.** They live in `brand/tokens/tokens.css` (`--cn-*`), and `brand/tokens/shadcn-theme.css` bridges them to shadcn/Tailwind. `src/styles/globals.css` only maps app utility names onto PRISM's *semantic* tokens. Use semantic tokens, never raw scale steps (`--cn-teal-600`) or hex values.
- Utilities: `bg-paper`, `bg-surface`, `bg-sunken`, `text-ink`/`ink-2`/`ink-3`, `border-line`, `bg-side-a` (teal = yes), `bg-side-b` (violet = no), `text-canada` (red, a rare pin only: the live dot, the logo point, the "Canada says" label), `rounded-card`, `rounded-control`, `shadow-card`. Type uses `text-caption` … `text-stat`.
- Fonts: Manrope (`font-display`) for headlines and the numbers that matter. Inter (`font-sans`, the default) for UI. Use `tabular` wherever digits update.
- Logo: `brand/logo/`. The `Wordmark` component uses the symbol paths. Never recolour the halves, swap their sides, or add a maple leaf.
- No party colours on neutral questions. No sportsbook look. Design at French length first.
- Every screen states its one message and one action in a comment at the top of the page file before it's built.
- The plan and quality bars are in `docs/BUILD_PLAN.md`. The original prototype is in `docs/design/`.

## Definition of done for any screen

- [ ] EN and FR complete, and the FR layout checked (French runs about 20% longer).
- [ ] Empty, loading, error and closed or resolved states designed.
- [ ] Keyboard and screen-reader usable, with a text summary for every chart. `pnpm test:e2e` axe check passes.
- [ ] Phone (390px) and desktop look right in light and dark mode.
- [ ] `pnpm check` and `pnpm build` pass.

## Commands

`pnpm check` runs typecheck, lint and unit tests. `pnpm test:e2e` builds and serves the app for Playwright (run `fuser -k 3100/tcp` first, see below). Other scripts are in `package.json`.

## When something goes wrong

Add a rule to this file so it doesn't happen twice.

- A stale `pnpm start` on port 3100 makes Playwright test the old build (Playwright reuses the server locally). Run `fuser -k 3100/tcp` before `pnpm test:e2e`.
- Fonts come from `brand/fonts` through `next/font/local` (`src/styles/fonts.ts`). Never use `next/font/google`: its build-time fetch from Google failed CI at random.
- Banned words (EN and FR) live only in `src/engine/safety/lexicon.json`. Code that needs them, such as the safety screen or the drafting prompt, reads them from there, because the vocabulary test bans them from `.ts` source. Even a word like "wagering" in a comment fails CI.
- No AI-drafted question or "why it moved" text is published without approval. `publishApproved` publishes approved items only. The one automatic approver (zack, 2026-11-25, `ENGINE_AUTO_APPROVE`, on by default) is `autoApprovable` in `src/engine/pipeline.ts`: a draft the checker rated under 7 in every area and 4 or less in legal, gambling and sensitive, not sports, with no flag that needs a person. Never loosen it without zack, and "why it moved" text always needs an editor.
- **French words that trip the vocabulary test (2026-11-06, ORBIT).** `tests/unit/vocabulary.test.ts` blocks *mise(s)* and *cote(s)* everywhere, including innocent phrases. Write « Dernière révision » (not « mise à jour »), « logements commencés » (not « mises en chantier ») and « auditoires » (not « cotes d’écoute »). Don't weaken the test.
- **No `loading.tsx` at the `[locale]` root (2026-11-06, ORBIT).** A root Suspense boundary streams every page, so `notFound()` returns 200 instead of 404. Put `loading.tsx` only in routes that stream data, and render `LoadingScreen` from `src/components/shell/loading-screen.tsx`.
- **Playwright install in CI (2026-11-11, PULSE).** `playwright install --with-deps` uses apt, and Ubuntu's mirror failed to resolve on GitHub's runner twice in a row, failing e2e before any test ran. CI falls back to `playwright install chromium` (the runner already has the libraries). Keep that fallback.
- **Renamed to Cansensa (zack, 2026-11-17), then CANsensus.** Old internal names stay on purpose: `consensa:` localStorage keys (renaming them would wipe people's saved calls, profile and theme), the `CONSENSA_LIVE_QUESTIONS` env var (set in Vercel), the `consensa-voice` skill folder, the repo name and the Supabase migrations.
- **Renamed to CANsensus (zack, 2026-11-19).** Written exactly "CANsensus": "CAN" in capitals, the rest lowercase, in EN and FR, in the wordmark too. The capitals are the emphasis, so never recolour "CAN". The name lives once in `BRAND_NAME` (`src/lib/brand.ts`); the logo SVGs come from `brand/scripts/build.py` (WORD) and the OG cards from `brand/scripts/render-app-assets.mjs`. Supabase migrations keep their old comments: never edit a migration to rename.
- **Share card fonts (2026-11-19, FORGE).** `ImageResponse` reads ttf, otf and woff, not woff2, and it fetches a fallback font from an outside service for any character its fonts lack. So `brand/fonts/ttf` holds fontTools unpacks of the brand woff2 files (same glyphs, nothing downloaded), `next.config.ts` ships them with the card route, and every string on a card goes through `cardSafe` (`src/lib/share.ts`). Add a face by unpacking the woff2 in `brand/fonts`, never by downloading one.
- **Real clock vs. test date (2026-11-23, FORGE).** The site reads the time from `siteNow()` (`src/lib/clock.ts`). Unit tests and the e2e build run on a fixed date (Nov 6, 2026). Settling a real question with its result can break e2e tests that used it for an open, closing-soon or closed state. Point those tests at the made-up fixtures in `src/content/test-fixtures.ts` (they're e2e only), and run `pnpm test:e2e` before opening the PR.
- **No `dynamicParams = false` in a layout (2026-11-27).** Next applies a layout's `dynamicParams = false` to every page below it, overriding the page's own `true`. In `[locale]/layout.tsx` it made every question published after the last build a 404. Lock params per page only; `tests/unit/route-params.test.ts` checks it.
- **Sign-up email with public sign-up off (2026-12-20).** Public sign-up is off in Supabase, so `signInWithOtp` for a just-created, unconfirmed account fails with `signup_disabled` and sends nothing, though the screen still says "check your email". `/api/auth/sign-up` sends new accounts the confirm-signup email with `auth.resend({ type: "signup" })` instead. Test auth changes against a local Supabase with `enable_signup` off (recipe in project memory, signup-functionality-test-2026-12-20), not only against mocks.
- **Fourteen topics, two of them sports (2026-12-23; Canada & the world added the same day).** Hockey and Sports both follow every sports rule. Never compare a topic with `"sports"`: call `isSports(category)` (`src/lib/question.ts`); `tests/unit/sports-labels.test.ts` fails on a direct comparison. A new topic needs an enum value, EN/FR name and description, and exactly one desk in `src/engine/draft/desks.ts` (`tests/unit/engine/news.test.ts` checks). Old questions in Supabase stay readable because no topic was removed: never remove or rename one without re-tagging the stored rows first. Canada & the world (`canada-world`) counts as policy (`isPolicy`: never sponsored) and follows LEX's list in the regions desk brief: official decisions and numbers only, never war, foreign elections, leaders' health or named private people.
- **News lines (2026-12-23).** The writer writes only the summary; the outlet, link and date come from the feed item (`src/engine/news.ts`), and a link with a gambling word in it is dropped. The line shows on the site only when a person approved the question (`personApproved` in `src/engine/live.ts`). Don't let the automatic approver publish it without zack.
