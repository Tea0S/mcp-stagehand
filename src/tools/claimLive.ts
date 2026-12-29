import { StagehandApiError, type StagehandClient } from "../client.js";
import { apiFailure } from "./recaps.js";
import { errText, okJson, type ToolResult } from "./types.js";

function asRecord(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return raw as Record<string, unknown>;
}

export async function claimsCardHandler(args: unknown, client: StagehandClient): Promise<ToolResult> {
  try {
    const top = asRecord(args);
    const a = { ...top, ...asRecord(top.args) };
    const guildId = client.resolveGuildId(typeof a.guild_id === "string" ? a.guild_id : null);
    const pool = String(a.pool || "").trim();
    const claimId = String(a.claim_id ?? a.claimId ?? "").trim();
    const op = String(a.op || "post").trim().toLowerCase();
    if (!pool || !claimId) return errText("pool and claim_id are required.");
    const body: Record<string, unknown> = { pool, claim_id: claimId, op };
    const channel = String(a.channel_id ?? a.channelId ?? "").trim();
    if (channel) body.channel_id = channel;
    if (a.card && typeof a.card === "object") body.card = a.card;
    return okJson(await client.postJson(`/v1/stagehand/live/guilds/${guildId}/claims/card`, body));
  } catch (e) {
    if (e instanceof StagehandApiError && e.status >= 400 && e.status !== 401 && e.status !== 403) return apiFailure(e);
    return errText(e instanceof Error ? e.message : String(e));
  }
}

export async function claimsMergeHandler(args: unknown, client: StagehandClient): Promise<ToolResult> {
  try {
    const top = asRecord(args);
    const a = { ...top, ...asRecord(top.args) };
    const guildId = client.resolveGuildId(typeof a.guild_id === "string" ? a.guild_id : null);
    const pool = String(a.pool || "").trim();
    const canonical = String(a.canonical_claim_id ?? a.canonicalClaimId ?? a.claim_id ?? a.claimId ?? "").trim();
    const duplicates = a.duplicate_claim_ids ?? a.duplicateClaimIds ?? a.duplicates;
    if (!pool || !canonical) return errText("pool and canonical_claim_id are required.");
    const apply = a.apply === true || a.apply === "true";
    return okJson(
      await client.postJson(`/v1/stagehand/live/guilds/${guildId}/claims/merge`, {
        pool,
        canonical_claim_id: canonical,
        duplicate_claim_ids: duplicates,
        apply,
      })
    );
  } catch (e) {
    if (e instanceof StagehandApiError && e.status >= 400 && e.status !== 401 && e.status !== 403) return apiFailure(e);
    return errText(e instanceof Error ? e.message : String(e));
  }
}

export async function claimsMigrateHandler(args: unknown, client: StagehandClient): Promise<ToolResult> {
  try {
    const top = asRecord(args);
    const a = { ...top, ...asRecord(top.args) };
    const guildId = client.resolveGuildId(typeof a.guild_id === "string" ? a.guild_id : null);
    const spec = a.spec && typeof a.spec === "object" ? a.spec : a;
    const apply = a.apply === true || a.apply === "true";
    return okJson(
      await client.postJson(`/v1/stagehand/live/guilds/${guildId}/claims/migrate`, {
        spec,
        apply,
        preview: !apply,
      })
    );
  } catch (e) {
    if (e instanceof StagehandApiError && e.status >= 400 && e.status !== 401 && e.status !== 403) return apiFailure(e);
    return errText(e instanceof Error ? e.message : String(e));
  }
}
