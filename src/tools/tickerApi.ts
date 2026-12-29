import { z } from "zod";
import type { StagehandClient } from "../client.js";
import { errText, okJson, type ToolResult } from "./types.js";

const Base = z.object({
  guild_id: z.string().optional(),
  actor_id: z.string().optional(),
  ticker_id: z.string().optional(),
  feed_id: z.string().optional(),
  date: z.string().optional(),
  override_id: z.string().optional(),
  start_date: z.string().optional(),
  end_date: z.string().optional(),
  content: z.string().optional(),
  items: z.array(z.string()).optional(),
  reason: z.string().optional(),
  replace: z.union([z.boolean(), z.string()]).optional(),
});

function flag(raw: unknown): boolean {
  if (typeof raw === "boolean") return raw;
  return ["1", "true", "yes"].includes(String(raw || "").trim().toLowerCase());
}

function tickerId(a: z.infer<typeof Base>): string {
  return (a.ticker_id || a.feed_id || "").trim();
}

function requireTicker(a: z.infer<typeof Base>): string | ToolResult {
  const id = tickerId(a);
  if (!id) return errText("ticker_id (or feed_id) is required.");
  return id;
}

export async function tickerStatusHandler(args: unknown, client: StagehandClient): Promise<ToolResult> {
  try {
    const a = Base.parse(args ?? {});
    const tid = requireTicker(a);
    if (typeof tid !== "string") return tid;
    const guild = client.resolveGuildId(a.guild_id);
    const data = await client.getJson(
      `/v1/stagehand/live/guilds/${encodeURIComponent(guild)}/tickers/${encodeURIComponent(tid)}/status`,
    );
    return okJson({
      ...(data as object),
      note: "Read-only. Prefer the native ticker engine over Flows or Discord posts.",
    });
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}

export async function tickerContentHandler(args: unknown, client: StagehandClient): Promise<ToolResult> {
  try {
    const a = Base.parse(args ?? {});
    const tid = requireTicker(a);
    if (typeof tid !== "string") return tid;
    const day = (a.date || "").trim();
    if (!day) return errText("date YYYY-MM-DD is required.");
    const guild = client.resolveGuildId(a.guild_id);
    const data = await client.getJson(
      `/v1/stagehand/live/guilds/${encodeURIComponent(guild)}/tickers/${encodeURIComponent(tid)}/content/${encodeURIComponent(day)}`,
    );
    return okJson({ ...(data as object), note: "Read-only supplied content and metadata." });
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}

export async function tickerPreviewHandler(args: unknown, client: StagehandClient): Promise<ToolResult> {
  try {
    const a = Base.parse(args ?? {});
    const tid = requireTicker(a);
    if (typeof tid !== "string") return tid;
    const guild = client.resolveGuildId(a.guild_id);
    const query = a.date ? { date: a.date } : undefined;
    const data = await client.getJson(
      `/v1/stagehand/live/guilds/${encodeURIComponent(guild)}/tickers/${encodeURIComponent(tid)}/resolved`,
      query,
    );
    return okJson({
      ...(data as object),
      note: "Read-only resolved preview. Does not publish.",
    });
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}

export async function tickerOverridesListHandler(args: unknown, client: StagehandClient): Promise<ToolResult> {
  try {
    const a = Base.parse(args ?? {});
    const tid = requireTicker(a);
    if (typeof tid !== "string") return tid;
    const guild = client.resolveGuildId(a.guild_id);
    const data = await client.getJson(
      `/v1/stagehand/live/guilds/${encodeURIComponent(guild)}/tickers/${encodeURIComponent(tid)}/overrides`,
    );
    return okJson({ ...(data as object), note: "Read-only override list." });
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}

export async function tickerOverrideCreateHandler(args: unknown, client: StagehandClient): Promise<ToolResult> {
  try {
    const a = Base.parse(args ?? {});
    const tid = requireTicker(a);
    if (typeof tid !== "string") return tid;
    if (!a.start_date || (!a.content && !(a.items && a.items.length))) {
      return errText("start_date and content or items are required.");
    }
    const guild = client.resolveGuildId(a.guild_id);
    const data = await client.postJson(
      `/v1/stagehand/live/guilds/${encodeURIComponent(guild)}/tickers/${encodeURIComponent(tid)}/overrides`,
      {
        start_date: a.start_date,
        end_date: a.end_date || a.start_date,
        content: a.content,
        items: a.items,
        reason: a.reason,
        replace: flag(a.replace),
        actor_id: client.resolveActorId(a.actor_id),
      },
    );
    return okJson({
      ...(data as object),
      note: "Changes future content. Does not publish immediately. Automated content is kept.",
    });
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}

export async function tickerOverrideUpdateHandler(args: unknown, client: StagehandClient): Promise<ToolResult> {
  try {
    const a = Base.parse(args ?? {});
    const tid = requireTicker(a);
    if (typeof tid !== "string") return tid;
    if (!a.override_id) return errText("override_id is required.");
    const guild = client.resolveGuildId(a.guild_id);
    const data = await client.patchJson(
      `/v1/stagehand/live/guilds/${encodeURIComponent(guild)}/tickers/${encodeURIComponent(tid)}/overrides/${encodeURIComponent(a.override_id)}`,
      {
        start_date: a.start_date,
        end_date: a.end_date,
        content: a.content,
        items: a.items,
        reason: a.reason,
        replace: a.replace == null ? undefined : flag(a.replace),
        actor_id: client.resolveActorId(a.actor_id),
      },
    );
    return okJson({
      ...(data as object),
      note: "Changes future content. Does not publish immediately.",
    });
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}

export async function tickerOverrideClearHandler(args: unknown, client: StagehandClient): Promise<ToolResult> {
  try {
    const a = Base.parse(args ?? {});
    const tid = requireTicker(a);
    if (typeof tid !== "string") return tid;
    if (!a.override_id) return errText("override_id is required.");
    const guild = client.resolveGuildId(a.guild_id);
    const data = await client.deleteJson(
      `/v1/stagehand/live/guilds/${encodeURIComponent(guild)}/tickers/${encodeURIComponent(tid)}/overrides/${encodeURIComponent(a.override_id)}`,
    );
    return okJson({
      ...(data as object),
      note: "Clears the override immediately. Does not publish.",
    });
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}
