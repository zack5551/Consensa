# PULSE: the question engine

Owner: PULSE. Code: `src/engine/`. Tests: `tests/unit/engine/`.

PULSE keeps Consensa's slate fresh. Every 15 minutes it reads what Canada is talking about, finds the stories that can become a fair, checkable forecast, drafts each one in English and Quebec French with Claude, checks it, and puts it in front of an editor. Once a question is live, PULSE reads the official source when the result is due and settles it. **Nothing an AI writes reaches forecasters without a person approving it.**

## The cycle

```
 feeds ─▶ signals ─▶ stories ─▶ story screen ─▶ pick ─▶ draft (Claude) ─▶ checks ─▶ review queue ─▶ editor ─▶ published
 (RSS,     (validated  (clustered,  (no deaths,     (hottest,  (EN + FR,       (safety,   (pending)      approves    │
  Atom,     items)      heat 0–100)  crime, private  2 per      resolver,       dates,                              │
  trends)                            lives)          category)  or declines)    dedup)                              ▼
                                                                                                    official source ─▶ resolved
                                                                                                    (two matching reads) (public log)
```

| Step | File | What it does |
|---|---|---|
| Ingest | `sources/registry.ts`, `sources/feed.ts` | Six news scouts, about 50 feeds (zack, 2026-11-25): **money** (CBC Business, The Globe and Mail Business, Radio-Canada Économie, StatCan *The Daily* EN/FR, Bank of Canada), **regions** (CBC, Radio-Canada and the Globe national plus every regional edition, Global), **planet** (ECCC, CBC Technology, Radio-Canada Environnement, Science, Techno), **culture** (CBC Arts, Radio-Canada Culture, Cinéma, Musique, Télé, Livres), **sports** (CBC Sports, NHL, CFL, soccer, curling; Radio-Canada Sports, Hockey) and **social** (Google Trends Canada: what Canadians search, aggregates only). Social sites come later and only through their free, allowed APIs: YouTube needs a key, Reddit needs approval, X and Meta need paid or reviewed access. Every item is Zod-validated; bad items are dropped, a failed feed never fails the cycle. |
| Cluster | `stories.ts` | Groups signals about the same thing across outlets **and languages** (an FR→EN alias table joins "La Banque du Canada baisse son taux" with "Bank of Canada cuts rate"). |
| Heat | `stories.ts` `heatOf` | 0–100 from weighted volume, distinct outlets, EN+FR coverage and an official source, halving every 18 hours. |
| Story screen | `safety/safety.ts` `screenStory` | Before any model call: blocks deaths, violence, crime and private lives. Saves cost and keeps those stories away from the model entirely. |
| Plan | `pipeline.ts` `planDesks`, `draft/desks.ts` | Five writing desks: economy and business; provinces, cities and housing; weather and science; culture and trends; sports. A story goes to its topic's desk, or, with no clear topic, to the desk its scout works for (regions → provinces desk, social → culture). Each takes its own undrafted stories over the heat floor, hottest first, then cold backfill from the official release calendar when its news runs thin. |
| Draft | `draft/desks.ts`, `draft/claude.ts`, `draft/prompt.ts` | One Claude Opus 5.6 writer per desk (Opus 5.5 until 2026-12-22): the shared rules plus the desk's brief, both cached. Desks run in parallel; each gets a slice of the run by its share (culture and trends counts double, zack 2026-11-25) and stops at its target (4 questions, 8 for culture; with auto-approve on, only questions that went live count, 2026-11-29) with at most 1 release-calendar story, under a cap of 24 writer calls per cycle (`ENGINE_MAX_DRAFTS`), 50 a day (`ENGINE_DAILY_DRAFTS`, Toronto day) and a monthly budget (`ENGINE_MONTHLY_BUDGET_USD`, default US$95, lowered to keep `ENGINE_CREDIT_FLOOR_USD` of the `ENGINE_API_CREDIT_USD` credit untouched: US$10 of US$100, so US$90; a "credit balance too low" refusal stops the run at once) and a 170-second limit on starting new drafts (the host allows 300 seconds a run). Writers still decline any story that can't carry a fair question. |
| Risk check | `check/checker.ts`, `check/prompt.ts` | A second Opus 5.5 call rates every draft an editor could see, 1–10, in five areas: legal and regulatory, gambling language or feel, accuracy and how it settles, political or sensitive, French quality. At or over the line (`ENGINE_CHECK_THRESHOLD`, default 7) the draft gets a `check-risk` review flag and goes in the email; a draft it couldn't rate gets `check-unavailable`. It never blocks. With auto-approve on, a draft it rates low everywhere (`autoApprovable` in `pipeline.ts`) is approved without a person. A draft held only over wording (accuracy or French at or over the line, or a fixable phrasing flag) gets one rewrite with the checker's reasons, rated again from scratch (`rewriteReasons`); legal, gambling and sensitive holds are never rewritten. One rewrite per story, counted in every cap. |
| Email | `notify/digest.ts`, `notify/ses.ts` | After each real run: a summary (new drafts, flagged drafts first, errors, open questions on the site against a target of 8, rough cost) and an alert if a run fails. Amazon SES in Montréal, signed with SigV4, no SDK. Off until the SES settings exist (`GOING-LIVE.md` step 4b). |
| Checks | `safety/safety.ts` `screenDraft`, `validate.ts`, `dedup.ts` | Gambling and trading words (EN+FR), tips, persuasion, fake urgency, harm; sports only as pre-game fan forecasts; elections held for review; official-domain sources only; closes ≥ 24 h out and before the result; "?" with Quebec typography; EN and FR carry the same numbers; duplicates by wording or by the data point they settle on. |
| Review | `review.ts`, `notify/review-page.ts` | The review page (`/api/engine/review`, signed link from the email) lists drafts waiting for a person with Approve / Reject. `pending → approved → published`, or `rejected` / `needsChanges`. Blocked drafts are `autoRejected` and kept for the audit. Editors must acknowledge each review flag by name; an edit re-runs every check. Every step is logged with who and why. |
| Resolve | `resolve/resolvers.ts`, `resolve/policy.ts` | Bank of Canada Valet (V39079), StatCan WDS vectors, ECCC daily climate. Resolves automatically only on **two matching reads 10+ minutes apart**; a value exactly on the threshold, a disagreement, three errors in a row or a manual question go to an editor. Emits `{ outcome, publishedAt, disputed }` for FORGE's public resolution log. |

`POST /api/engine/cycle` runs a cycle (bearer `ENGINE_CRON_SECRET`; 404 until set). With no keys it runs on `sources/sample-feeds.ts` and the mock drafter, which is what CI and previews use.

## Guardrails, and where each is enforced

| Rule | Enforced in |
|---|---|
| No gambling language (CLAUDE.md 1) | `safety/lexicon.json` (`gambling`, `trading`), told to the model, re-checked on every string |
| Every question EN + FR | `draftSchema` requires both; `validate.ts` checks FR typography and number parity |
| AI explains, never tips (rule 4) | `lexicon.json` `tip`; prompt rule 3 |
| No deaths, violence, private lives, unlawful activity (LEX) | `screenStory` before drafting, `screenDraft` after |
| Sports are scored, pre-game fan forecasts only ([sports rules](../legal/sports-questions-rules.md)) | `screenDraft` blocks live wording, spreads, totals, exact scores and player props, amateur and junior sports, odds formats and sportsbook talk, and flags every sports draft for review; `validateDraft` blocks a sports draft with no `startsAt` or `closesAt` after it; `screenExplanation` blocks naming a winner or what to call |
| Any "why it moved" text passes `screenExplanation` before it reaches the editor queue | `explain.ts` runs every wording rule on sports text and the tip check on the rest |
| Season questions close at playoff start; playoff interest goes in pre-series questions that close before game 1; postponed or cancelled games are voided, never resolved NO | Convention for editors; `startsAt` and `closesAt` are checked in `validateDraft` |
| Elections off at launch, never persuasive | `elections` is a review flag; `persuasion` blocks |
| No gambling sources or links (rule 8) | Not in the registry; resolution sources must be on `resolutionDomains` |
| Data stays in Canada (rule 7) | The engine only reads public feeds and sends no user data anywhere. The Claude API receives public headlines only. |
| No unreviewed AI text (M4) | Only `publishApproved` publishes, and only `approved` items. With `ENGINE_AUTO_APPROVE` (zack, 2026-11-25) `autoApprovable` may approve a draft as `pulse-auto`, only when the checker rated it low in every area and no rule held it; sports, elections and anything flagged still need a person |
| Nothing deleted (rule 6) | The store interface has no delete; rejected drafts and every read are kept |

The banned-word lists live **only** in `safety/lexicon.json`. `tests/unit/vocabulary.test.ts` bans those words from `.ts` source, so the prompt reads them from the JSON. When a bad draft gets through, add a pattern there and the draft to `tests/fixtures/engine/banned-wording.json`.

## What I need from zack

| Key | What for | Where it goes |
|---|---|---|
| `ANTHROPIC_API_KEY` | Turns on the Claude drafter (otherwise the mock runs). From console.anthropic.com, in a workspace with a monthly spend limit. | Host env vars (Vercel / server), never in the repo |
| `ENGINE_CRON_SECRET` | 32+ random characters. Turns on the cycle endpoint; the scheduler sends it. | Host env vars and the scheduler |
| Supabase (ca-central-1) | So the queue and resolution records persist (today each run is a dry run in memory). | Same project FORGE needs for M2 |
| `ENGINE_LIVE_FEEDS=1` | Switch from sample feeds to live feeds, once the above exist. | Host env vars |

No key is needed for Google Trends, StatCan, the Bank of Canada or ECCC: they are public.

**Cost.** A draft is about 2–3k input tokens (the system prompt is cached) and 1–2k output, so roughly 4–6 US cents on Opus 5.5; a decline is about 2–3 cents; a risk check about 3 cents. A run makes at most 24 writer calls, so about US$1.20–1.90. Two scheduled runs a day (10 AM and 6 PM Toronto) are about US$2.40–3.80 a day, so the US$95 budget may pause drafting in the last days of a long month. **Measured 2026-12-18: one full run billed US$2.54** (writer and checker both on Opus 5.5, rewrites included; the writer moved to Opus 5.6 on 2026-12-22 at the same API cost), about 10.6 cents per writer try, so the estimates above were low. The monthly budget counts this month's writer calls at 11 cents each (it used to be 8, which counted the writer only) and stops drafting at the cap: US$90 by default (the US$95 budget, held under the US$100 credit minus the US$10 floor). At two full runs a day that is about 17–18 days of drafting a month (zack chose to keep two Opus runs a day, 2026-12-19). Each story is drafted once at most. The summary email shows each run's rough cost and the month so far.

## Tables

Live in `supabase/migrations/20261110000000_engine.sql` (the sketch below is the original proposal). Setup steps: `docs/engine/GOING-LIVE.md`.

### Original proposal

All in Supabase ca-central-1, RLS on every table, readable only by the `editor` role except the public log. No table touches points or users.

```sql
create table engine_signals (
  id text primary key, source_id text not null, kind text not null, lang text not null check (lang in ('en','fr')),
  title text not null, summary text not null default '', url text not null, published_at timestamptz not null,
  weight real not null, fetched_at timestamptz not null default now()
);
create table engine_story_runs (          -- one row per story the engine handled, so it never pays to draft twice
  story_id text primary key, outcome text not null, decided_at timestamptz not null
);
create table engine_queue (
  id text primary key, story_id text not null, slug text not null, draft jsonb not null, flags jsonb not null,
  provenance text[] not null, priority smallint not null, drafter text not null,
  status text not null check (status in ('pending','approved','rejected','needsChanges','published','autoRejected')),
  created_at timestamptz not null
);
create table engine_review_events (       -- append-only audit trail
  id bigint generated always as identity primary key, item_id text not null references engine_queue(id),
  at timestamptz not null, actor text not null, from_status text, to_status text not null, note text
);
create table engine_resolution_reads (    -- every read of an official source; feeds the public resolution log
  id bigint generated always as identity primary key, slug text not null, at timestamptz not null, read jsonb not null
);
create table engine_resolutions (
  slug text primary key, state text not null, outcome text check (outcome in ('yes','no')),
  resolved_at timestamptz, resolved_by text, disputed boolean not null default false
);
```

## Next PRs

1. **Editor queue screen** (`/[locale]/editor`, EN/FR, behind editor auth from M2): the queue sorted by priority, flags with plain-English detail, side-by-side EN/FR, approve / request changes / reject, and the resolution queue for anything escalated.
2. **Supabase store** implementing `EngineStore`, plus the scheduler (Supabase cron or Vercel cron, every 15 minutes).
3. **Live calendar sync** from the Bank of Canada schedule and StatCan's release calendar, replacing the sample dates in `sources/calendar.ts`.
4. **"Why it moved" drafts** on the same rails: swing detection, a Claude draft that describes and cites, editor approval (CLAUDE.md rule 4).
