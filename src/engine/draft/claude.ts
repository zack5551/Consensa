/**
 * Drafts questions with the Claude API. Server-only: it needs ANTHROPIC_API_KEY.
 *
 * - Model: Claude Opus 5.6 (zack, 2026-12-22: same cost per try as 5.5, better writing). Bilingual writing and rule judgment are the hard part here, and a
 *   cycle drafts only a handful of stories, so quality beats cost.
 * - Structured output: the response is constrained to `llmOutputSchema` and then re-validated against the strict
 *   `draftSchema`. The model's output is never trusted: the safety screen and validator run on it afterwards.
 * - Prompt caching on the frozen system prompt.
 * - Refusals: server-side fallback is on, and a refusal that still comes back is a skip, not an error.
 */
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { categories } from "@/lib/question";
import { OUT_OF_CREDIT, type DraftContext, type DraftOutcome, type Drafter } from "@/engine/draft/drafter";
import { SYSTEM_PROMPT, userMessage } from "@/engine/draft/prompt";
import { newsFrom } from "@/engine/news";
import { comparators, draftSchema, resolverSchema, type Resolver, type Story } from "@/engine/types";

export const DRAFT_MODEL = "claude-opus-5-6";

const pair = z.object({ en: z.string(), fr: z.string() });

/**
 * What the model fills in. Kept flat and simple (no unions, nullable fields) so it fits the structured-output
 * grammar; `toDraft` turns it into the strict schema.
 */
export const llmOutputSchema = z.object({
  decision: z.enum(["draft", "skip"]),
  reason: z.string(),
  draft: z
    .object({
      slug: z.string(),
      category: z.enum(categories),
      question: pair,
      scored: z.boolean(),
      closesAt: z.string().describe("ISO 8601 UTC, e.g. 2026-12-09T14:30:00Z"),
      startsAt: z.string().nullable().describe("Sports only: ISO 8601 UTC start of the game or event. null for every other category."),
      season: z.boolean().nullable().describe("Sports only: true for a whole-season question (standings, playoffs, awards, a team's season total), false for one game. null for every other category."),
      resolution: z.object({
        source: z.object({ name: pair, url: z.string() }),
        rule: pair,
        resolvesAt: z.string().describe("ISO 8601 UTC"),
      }),
      resolver: z.object({
        kind: z.enum(["boc-policy-rate", "statcan-vector", "eccc-daily-climate", "manual"]),
        decisionDate: z.string().nullable(),
        direction: z.enum(["cut", "hike", "hold"]).nullable(),
        vectorId: z.number().int().nullable(),
        refPeriod: z.string().nullable(),
        comparator: z.enum(comparators).nullable(),
        threshold: z.number().nullable(),
        unit: z.string().nullable(),
        climateId: z.string().nullable(),
        element: z.enum(["TOTAL_SNOW", "TOTAL_PRECIPITATION", "MAX_TEMPERATURE", "MIN_TEMPERATURE"]).nullable(),
        aggregate: z.enum(["sum", "max", "min"]).nullable(),
        from: z.string().nullable(),
        to: z.string().nullable(),
        check: z.string().nullable(),
      }),
      editorNote: z.string(),
      news: z
        .object({
          en: z.string().describe("One line in your own words on what the outlet reported, under 180 characters."),
          fr: z.string().describe("The same line in Quebec French, under 180 characters."),
          signal: z.number().int().describe("The number (#) of the story item this line summarises."),
        })
        .nullable(),
    })
    .nullable(),
});
export type LlmOutput = z.infer<typeof llmOutputSchema>;

type LlmResolver = NonNullable<LlmOutput["draft"]>["resolver"];

function toResolver(r: LlmResolver): Resolver {
  const { kind, ...rest } = r;
  const fields = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== null));
  return resolverSchema.parse({ kind, ...fields });
}

/**
 * Model output → strict draft, or the reason it doesn't qualify. With the story, the writer's news pick becomes the
 * news line (outlet, link and date from the feed item); a pick that can't be shown is dropped, never the question.
 */
export function toDraft(out: LlmOutput, story?: Pick<Story, "signals">): { ok: true; draft: z.infer<typeof draftSchema> } | { ok: false; reason: string } {
  if (out.decision === "skip" || !out.draft) return { ok: false, reason: out.reason || "declined" };
  try {
    const { startsAt, season, news: pick, ...rest } = out.draft;
    const news = story ? newsFrom(story, pick, rest.category) : null;
    const draft = draftSchema.parse({ ...rest, ...(startsAt ? { startsAt } : {}), ...(season ? { season: true } : {}), ...(news ? { news } : {}), resolver: toResolver(out.draft.resolver) });
    return { ok: true, draft };
  } catch (err) {
    const detail = err instanceof z.ZodError ? err.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") : String(err);
    return { ok: false, reason: `invalid draft: ${detail}` };
  }
}

export interface ClaudeDrafterOptions {
  apiKey?: string;
  model?: string;
  effort?: "low" | "medium" | "high" | "xhigh" | "max";
  client?: Anthropic;
  /**
   * A desk's beat, sent as a second system block after the shared rules. Frozen per desk, so each desk's prompt
   * caches on its own while the shared rules stay the common prefix.
   */
  brief?: string;
}

export class ClaudeDrafter implements Drafter {
  readonly id: string;
  private readonly client: Anthropic;
  private readonly effort: NonNullable<ClaudeDrafterOptions["effort"]>;
  private readonly system: Anthropic.Beta.BetaTextBlockParam[];

  constructor(opts: ClaudeDrafterOptions = {}) {
    this.client = opts.client ?? new Anthropic(opts.apiKey ? { apiKey: opts.apiKey } : {});
    this.id = opts.model ?? DRAFT_MODEL;
    this.effort = opts.effort ?? "high";
    const cache = { type: "ephemeral", ttl: "1h" } as const;
    this.system = [
      { type: "text", text: SYSTEM_PROMPT, cache_control: cache },
      ...(opts.brief ? [{ type: "text" as const, text: opts.brief, cache_control: cache }] : []),
    ];
  }

  async draft(story: Story, ctx: DraftContext): Promise<DraftOutcome> {
    let response;
    try {
      response = await this.client.beta.messages.parse({
        model: this.id,
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        thinking: { type: "adaptive" },
        output_config: { effort: this.effort, format: betaZodOutputFormat(llmOutputSchema) },
        system: this.system,
        messages: [{ role: "user", content: userMessage(story, ctx.now, ctx.releases, ctx.existing, ctx.fast, ctx.liked, ctx.idea, ctx.repair, ctx.category, { ...(ctx.breaking ? { breaking: true } : {}), ...(ctx.event ? { event: ctx.event } : {}), ...(ctx.lessons?.length ? { lessons: ctx.lessons } : {}) }) }],
      });
    } catch (err) {
      if (err instanceof Anthropic.RateLimitError) return { status: "error", reason: "rate limited", drafter: this.id };
      if (err instanceof Anthropic.AuthenticationError) return { status: "error", reason: "bad ANTHROPIC_API_KEY", drafter: this.id };
      // The API refuses every call once the credit is used up (a 400 saying the credit balance is too low).
      if (err instanceof Anthropic.APIError && /credit balance/i.test(err.message)) return { status: "error", reason: OUT_OF_CREDIT, drafter: this.id };
      if (err instanceof Anthropic.APIError) return { status: "error", reason: `API ${err.status}: ${err.message}`, drafter: this.id };
      return { status: "error", reason: err instanceof Error ? err.message : String(err), drafter: this.id };
    }

    const usage = {
      inputTokens: response.usage.input_tokens,
      outputTokens: response.usage.output_tokens,
      cacheReadTokens: response.usage.cache_read_input_tokens ?? 0,
    };
    const drafter = response.model ?? this.id;
    if (response.stop_reason === "refusal") return { status: "skip", reason: "model declined (refusal)", drafter, usage };
    if (response.stop_reason === "max_tokens") return { status: "error", reason: "output cut off at max_tokens", drafter, usage };
    if (!response.parsed_output) return { status: "error", reason: "no structured output", drafter, usage };

    const result = toDraft(response.parsed_output, story);
    return result.ok ? { status: "draft", draft: result.draft, drafter, usage } : { status: "skip", reason: result.reason, drafter, usage };
  }
}
