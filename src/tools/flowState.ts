import { StagehandApiError, type StagehandClient } from "../client.js";
import { apiFailure } from "./recaps.js";
import { errText, okJson, type ToolResult } from "./types.js";

function asRecord(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return raw as Record<string, unknown>;
}

function keysOf(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map((x) => String(x || "").trim()).filter(Boolean);
  if (typeof raw === "string") return raw.split(/[\s,]+/).map((x) => x.trim()).filter(Boolean);
  return [];
}

/** Read saved Flow Store values and cooldown timers without running a Flow. */
export async function flowStateHandler(args: unknown, client: StagehandClient): Promise<ToolResult> {
  try {
    const top = asRecord(args);
    const a = { ...top, ...asRecord(top.args) };
    const guildId = client.resolveGuildId(typeof a.guild_id === "string" ? a.guild_id : null);
    const store = keysOf(a.store ?? a.store_keys ?? a.keys);
    const cooldown = keysOf(a.cooldown ?? a.cooldown_keys ?? a.cooldowns);
    if (!store.length && !cooldown.length) {
      return errText("Pass store and/or cooldown keys (up to 100 of each). Example: args.store = [\"daily-m1\"], args.cooldown = [\"practice-m1\"].");
    }
    if (store.length > 100 || cooldown.length > 100) {
      return errText("At most 100 store keys and 100 cooldown keys per call.");
    }
    // Repeat store=/cooldown= in the path so getJson keeps every key (it uses searchParams.set).
    const params = new URLSearchParams();
    for (const key of store) params.append("store", key);
    for (const key of cooldown) params.append("cooldown", key);
    const path = `/v1/stagehand/live/guilds/${guildId}/flow-state?${params.toString()}`;
    return okJson(await client.getJson(path));
  } catch (e) {
    if (e instanceof StagehandApiError && e.status >= 400 && e.status !== 401 && e.status !== 403) return apiFailure(e);
    return errText(e instanceof Error ? e.message : String(e));
  }
}
