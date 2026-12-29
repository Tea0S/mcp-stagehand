import { z } from "zod";
import type { StagehandClient } from "../client.js";
import { errText, okJson, type ToolResult } from "./types.js";

const GuildOnly = z.object({ guild_id: z.string().optional() });

export async function challengesExportHandler(
  args: unknown,
  client: StagehandClient
): Promise<ToolResult> {
  try {
    const a = GuildOnly.parse(args ?? {});
    const guildId = client.resolveGuildId(a.guild_id);
    const data = await client.getJson("/v1/stagehand/challenges/export", {
      guild_id: guildId,
    });
    return okJson(data);
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}

const ChallengesImportSchema = z.object({
  guild_id: z.string().optional(),
  actor_id: z.string().optional(),
  payload: z.record(z.unknown()).optional(),
  data: z.unknown().optional(),
});

export async function challengesImportHandler(
  args: unknown,
  client: StagehandClient
): Promise<ToolResult> {
  try {
    const a = ChallengesImportSchema.parse(args);
    const body = a.payload || (typeof a.data === "object" && a.data ? a.data : args);
    const data = await client.postJson("/v1/stagehand/challenges/import", {
      guild_id: client.resolveGuildId(a.guild_id),
      actor_id: client.resolveActorId(a.actor_id),
      ...(typeof body === "object" && body ? body : {}),
    });
    return okJson(data);
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}

const ChallengesCopySchema = z.object({
  guild_id: z.string().optional(),
  actor_id: z.string().optional(),
  source_guild_id: z.string().min(1),
});

export async function challengesCopyHandler(
  args: unknown,
  client: StagehandClient
): Promise<ToolResult> {
  try {
    const a = ChallengesCopySchema.parse(args);
    const data = await client.postJson("/v1/stagehand/challenges/copy-from", {
      guild_id: client.resolveGuildId(a.guild_id),
      actor_id: client.resolveActorId(a.actor_id),
      source_guild_id: a.source_guild_id,
    });
    return okJson(data);
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}

const ChallengesPostFinishSchema = z.object({
  guild_id: z.string().optional(),
  actor_id: z.string().optional(),
  channel_id: z.string().optional(),
  payload: z.record(z.unknown()).optional(),
});

export async function challengesPostFinishHandler(
  args: unknown,
  client: StagehandClient
): Promise<ToolResult> {
  try {
    const a = ChallengesPostFinishSchema.parse(args);
    const data = await client.postJson("/v1/stagehand/challenges/post-finish-button", {
      guild_id: client.resolveGuildId(a.guild_id),
      actor_id: client.resolveActorId(a.actor_id),
      channel_id: a.channel_id,
      ...(a.payload || {}),
    });
    return okJson(data);
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}

export async function iftttPendingListHandler(
  args: unknown,
  client: StagehandClient
): Promise<ToolResult> {
  try {
    const a = GuildOnly.parse(args ?? {});
    const guildId = client.resolveGuildId(a.guild_id);
    const data = await client.getJson("/v1/stagehand/ifttt/pending-reminders", {
      guild_id: guildId,
    });
    return okJson(data);
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}

const IftttCancelSchema = z.object({
  guild_id: z.string().optional(),
  actor_id: z.string().optional(),
  reminder_id: z.string().min(1).optional(),
  id: z.string().min(1).optional(),
});

export async function iftttPendingCancelHandler(
  args: unknown,
  client: StagehandClient
): Promise<ToolResult> {
  try {
    const a = IftttCancelSchema.parse(args);
    const rid = a.reminder_id || a.id;
    if (!rid) return errText("reminder_id required");
    const data = await client.postJson("/v1/stagehand/ifttt/pending-reminders/cancel", {
      guild_id: client.resolveGuildId(a.guild_id),
      actor_id: client.resolveActorId(a.actor_id),
      reminder_id: rid,
      id: rid,
    });
    return okJson(data);
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}

export async function dicePresetsLiveHandler(
  args: unknown,
  client: StagehandClient
): Promise<ToolResult> {
  try {
    const a = GuildOnly.parse(args ?? {});
    const guildId = client.resolveGuildId(a.guild_id);
    const data = await client.getJson(
      `/v1/stagehand/live/guilds/${guildId}/dice-presets`
    );
    return okJson(data);
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}

/** `{ "Strength": 3, "Magic": "+4", "Fate": "1d4" }` — keyed by button label. */
const DiceModifierMap = z.record(z.union([z.number(), z.string()]));

const DicePresetsPostSchema = z.object({
  guild_id: z.string().optional(),
  actor_id: z.string().optional(),
  preset_name: z.string().min(1),
  channel_id: z.string().min(1),
  dice_set: z.string().optional(),
  modifiers: DiceModifierMap.optional(),
  label_prefix: z.string().max(50).optional(),
  bind_results_to_target: z.boolean().optional(),
});

export async function dicePresetsPostHandler(
  args: unknown,
  client: StagehandClient
): Promise<ToolResult> {
  try {
    const a = DicePresetsPostSchema.parse(args);
    const data = await client.postJson("/v1/stagehand/dice/presets/post", {
      guild_id: client.resolveGuildId(a.guild_id),
      actor_id: client.resolveActorId(a.actor_id),
      preset_name: a.preset_name,
      channel_id: a.channel_id,
      ...(a.dice_set ? { dice_set: a.dice_set } : {}),
      ...(a.modifiers ? { modifiers: a.modifiers } : {}),
      ...(a.label_prefix !== undefined ? { label_prefix: a.label_prefix } : {}),
      ...(a.bind_results_to_target ? { bind_results_to_target: true } : {}),
    });
    return okJson(data);
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}

const DicePostedListSchema = z.object({
  guild_id: z.string().optional(),
  channel_id: z.string().optional(),
  preset_name: z.string().optional(),
});

/** Posted dice-button messages (newest first) with their current labels and modifiers. */
export async function dicePostedListHandler(
  args: unknown,
  client: StagehandClient
): Promise<ToolResult> {
  try {
    const a = DicePostedListSchema.parse(args ?? {});
    const query: Record<string, string> = { guild_id: client.resolveGuildId(a.guild_id) };
    if (a.channel_id) query.channel_id = a.channel_id;
    if (a.preset_name) query.preset_name = a.preset_name;
    const data = await client.getJson("/v1/stagehand/dice/buttons/list", query);
    return okJson(data);
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}

const DicePostedEditSchema = z.object({
  guild_id: z.string().optional(),
  actor_id: z.string().optional(),
  message_id: z.string().min(1),
  modifiers: DiceModifierMap.optional(),
  label_prefix: z.string().max(50).optional(),
});

/** Edit modifiers (by button label) and/or label prefix on an already-posted dice-button message. */
export async function dicePostedEditHandler(
  args: unknown,
  client: StagehandClient
): Promise<ToolResult> {
  try {
    const a = DicePostedEditSchema.parse(args);
    if (!a.modifiers && a.label_prefix === undefined) {
      return errText("Pass modifiers (label → modifier) and/or label_prefix.");
    }
    const data = await client.postJson("/v1/stagehand/dice/buttons/edit", {
      guild_id: client.resolveGuildId(a.guild_id),
      actor_id: client.resolveActorId(a.actor_id),
      message_id: a.message_id,
      ...(a.modifiers ? { modifiers: a.modifiers } : {}),
      ...(a.label_prefix !== undefined ? { label_prefix: a.label_prefix } : {}),
    });
    return okJson(data);
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}

export async function calendarLiveHandler(
  args: unknown,
  client: StagehandClient
): Promise<ToolResult> {
  try {
    const a = GuildOnly.parse(args ?? {});
    const guildId = client.resolveGuildId(a.guild_id);
    const data = await client.getJson(`/v1/stagehand/live/guilds/${guildId}/calendar`);
    return okJson(data);
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}

export async function reputationLiveHandler(
  args: unknown,
  client: StagehandClient
): Promise<ToolResult> {
  try {
    const a = z
      .object({ guild_id: z.string().optional(), muse_id: z.string().optional() })
      .parse(args ?? {});
    const guildId = client.resolveGuildId(a.guild_id);
    const path = a.muse_id
      ? `/v1/stagehand/live/guilds/${guildId}/reputation/${a.muse_id}`
      : `/v1/stagehand/live/guilds/${guildId}/reputation`;
    const data = await client.getJson(path);
    return okJson(data);
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}

const ListClaimsSchema = z.object({
  guild_id: z.string().optional(),
  pool: z.string().optional(),
  include_claims: z.boolean().optional(),
});

/** List Flow Builder claim pools (phone, locker, …) and optional claim rows (includes claimId + pool settings). */
export async function listClaimsHandler(
  args: unknown,
  client: StagehandClient
): Promise<ToolResult> {
  try {
    const a = ListClaimsSchema.parse(args ?? {});
    const guildId = client.resolveGuildId(a.guild_id);
    const q: Record<string, string> = {
      include_claims: a.include_claims === false ? "0" : "1",
    };
    if (a.pool?.trim()) q.pool = a.pool.trim();
    const data = await client.getJson(
      `/v1/stagehand/live/guilds/${guildId}/claims`,
      q
    );
    return okJson(data);
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}

const ClaimsAssignSchema = z.object({
  guild_id: z.string().optional(),
  pool: z.string().min(1),
  subject: z.string().min(1).describe("Muse id or id:<museId> subject key"),
  value: z.string().min(1),
  label: z.string().optional(),
  owner_id: z.union([z.string(), z.number()]).optional(),
  fields: z.record(z.string()).optional().describe("Extra claim columns e.g. { Visibility: Public }"),
});

export async function claimsAssignHandler(
  args: unknown,
  client: StagehandClient
): Promise<ToolResult> {
  try {
    const a = ClaimsAssignSchema.parse(args);
    const guildId = client.resolveGuildId(a.guild_id);
    const data = await client.postJson(
      `/v1/stagehand/live/guilds/${guildId}/claims/assign`,
      {
        pool: a.pool,
        subject: a.subject,
        value: a.value,
        label: a.label || "",
        ownerId: a.owner_id,
        fields: a.fields || {},
      }
    );
    return okJson(data);
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}

/** Max claims per upsert call (matches StageHand bot). */
export const CLAIMS_UPSERT_BATCH_MAX = 25;
/** Pause between upsert tool calls during backfill (generous Discord-safe gap). */
export const CLAIMS_UPSERT_CALL_GAP_MS = 2000;

let lastClaimsUpsertAt = 0;

async function paceClaimsUpsert(): Promise<void> {
  const now = Date.now();
  const wait = lastClaimsUpsertAt + CLAIMS_UPSERT_CALL_GAP_MS - now;
  if (wait > 0) {
    await new Promise((r) => setTimeout(r, wait));
  }
  lastClaimsUpsertAt = Date.now();
}

const ClaimsUpsertItemSchema = z.object({
  pool: z.string().min(1),
  subject: z.string().min(1).optional().describe("Muse id or id:<museId>"),
  value: z.string().min(1).optional(),
  label: z.string().optional(),
  owner_id: z.union([z.string(), z.number()]).optional(),
  claim_id: z.string().optional().describe("Update this claim id (multi-claim pools)"),
  claimId: z.string().optional(),
  claimID: z.string().optional(),
  fields: z.record(z.string()).optional(),
});

function upsertClaimId(raw: { claim_id?: string; claimId?: string; claimID?: string }): string {
  return String(raw.claim_id || raw.claimId || raw.claimID || "").trim();
}

const ClaimsUpsertSchema = z.object({
  guild_id: z.string().optional(),
  /** Single-claim shorthand (same fields as one claims[] entry). */
  pool: z.string().optional(),
  subject: z.string().optional(),
  value: z.string().optional(),
  label: z.string().optional(),
  owner_id: z.union([z.string(), z.number()]).optional(),
  claim_id: z.string().optional(),
  claimId: z.string().optional(),
  claimID: z.string().optional(),
  fields: z.record(z.string()).optional(),
  claims: z.array(ClaimsUpsertItemSchema).max(CLAIMS_UPSERT_BATCH_MAX).optional(),
  refresh_directories: z
    .boolean()
    .optional()
    .describe("Refresh living claim directories after changes (default true; paced per pool)"),
});

/**
 * Create or update claims (backfill). Prefer claims[] batches of ≤25.
 * Unlike assign, single-pool subjects already holding a value get updated.
 * Enforces a ~2s gap between upsert tool calls.
 */
export async function claimsUpsertHandler(
  args: unknown,
  client: StagehandClient
): Promise<ToolResult> {
  try {
    const a = ClaimsUpsertSchema.parse(args ?? {});
    const guildId = client.resolveGuildId(a.guild_id);
    let claims = a.claims ? [...a.claims] : [];
    const shorthandId = upsertClaimId(a);
    if (!claims.length && a.pool && ((a.subject && a.value) || shorthandId)) {
      claims = [
        {
          pool: a.pool,
          subject: a.subject || "",
          value: a.value || "",
          label: a.label,
          owner_id: a.owner_id,
          claim_id: shorthandId,
          fields: a.fields,
        },
      ];
    }
    if (!claims.length) {
      return errText("Provide claims[] (≤25), pool+subject+value, or pool+claim_id");
    }
    if (claims.length > CLAIMS_UPSERT_BATCH_MAX) {
      return errText(
        `Max ${CLAIMS_UPSERT_BATCH_MAX} claims per upsert. Split the backfill and wait ~2s between calls.`
      );
    }
    await paceClaimsUpsert();
    const data = await client.postJson(
      `/v1/stagehand/live/guilds/${guildId}/claims/upsert`,
      {
        claims: claims.map((c) => ({
          pool: c.pool,
          subject: c.subject || "",
          value: c.value || "",
          label: c.label || "",
          ownerId: c.owner_id,
          claimId: upsertClaimId(c),
          fields: c.fields || {},
        })),
        refreshDirectories: a.refresh_directories !== false,
      }
    );
    return okJson(data);
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}

const ClaimsReleaseSchema = z.object({
  guild_id: z.string().optional(),
  pool: z.string().min(1),
  subject: z.string().optional(),
  value: z.string().optional(),
  claim_id: z.string().optional(),
});

export async function claimsReleaseHandler(
  args: unknown,
  client: StagehandClient
): Promise<ToolResult> {
  try {
    const a = ClaimsReleaseSchema.parse(args);
    if (!a.subject && !a.value && !a.claim_id) {
      return errText("Provide subject, value, and/or claim_id");
    }
    const guildId = client.resolveGuildId(a.guild_id);
    const data = await client.postJson(
      `/v1/stagehand/live/guilds/${guildId}/claims/release`,
      {
        pool: a.pool,
        subject: a.subject,
        value: a.value,
        claimId: a.claim_id,
      }
    );
    return okJson(data);
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}

const ClaimsPurgeSchema = z.object({
  guild_id: z.string().optional(),
  pool: z.string().optional(),
  confirm: z.boolean().optional(),
});

export async function claimsPurgeHandler(
  args: unknown,
  client: StagehandClient
): Promise<ToolResult> {
  try {
    const a = ClaimsPurgeSchema.parse(args ?? {});
    const guildId = client.resolveGuildId(a.guild_id);
    const data = await client.postJson(
      `/v1/stagehand/live/guilds/${guildId}/claims/purge`,
      { pool: a.pool, confirm: Boolean(a.confirm) }
    );
    return okJson(data);
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}

const ClaimsPostSchema = z.object({
  guild_id: z.string().optional(),
  pool: z.string().optional(),
  message: z.string().optional(),
  confirm: z.boolean().optional(),
});

export async function claimsPostHandler(
  args: unknown,
  client: StagehandClient
): Promise<ToolResult> {
  try {
    const a = ClaimsPostSchema.parse(args ?? {});
    const guildId = client.resolveGuildId(a.guild_id);
    const data = await client.postJson(
      `/v1/stagehand/live/guilds/${guildId}/claims/post`,
      {
        pool: a.pool,
        message: a.message || "",
        confirm: Boolean(a.confirm),
      }
    );
    return okJson(data);
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}

const ClaimsPoolSettingsSchema = z.object({
  guild_id: z.string().optional(),
  pool: z.string().min(1),
  settings: z
    .object({
      claimsPerSubject: z.enum(["single", "multiple"]).optional(),
      maxClaimsPerSubject: z.number().nullable().optional(),
      uniqueValues: z.boolean().optional(),
      caseSensitiveValues: z.boolean().optional(),
      subjectType: z.enum(["muse", "player", "custom"]).optional(),
      allowClaimEditing: z.boolean().optional(),
      allowClaimRelease: z.boolean().optional(),
      directoryDisplay: z.enum(["text", "gallery", "both"]).optional(),
      galleryFieldKey: z.string().optional(),
      directoryGroupBy: z.enum(["subject", "value", "party"]).optional(),
      directorySortBy: z.string().optional(),
      /** "collapsible" = text directory as V2 cards, one collapsed group per muse; "" = plain text. */
      directoryGroups: z.enum(["", "collapsible"]).optional(),
      fieldSchema: z
        .array(
          z.object({
            key: z.string(),
            label: z.string().optional(),
            type: z.string().optional(),
            required: z.boolean().optional(),
            placeholder: z.string().optional(),
            /** Text fields: several-line box in the Discord form, up to 1000 characters. */
            multiline: z.boolean().optional(),
            options: z.array(z.unknown()).optional(),
            /** Upload fields (type "file"). */
            accept: z.array(z.enum(["image", "video", "audio", "pdf", "text"])).optional(),
            max_files: z.number().int().min(1).max(10).optional(),
            max_mb: z.number().min(1).max(100).optional(),
            allow_remove: z.boolean().optional(),
          })
          // fieldSchema replaces the whole list, so a key dropped here would be lost for good.
          .passthrough()
        )
        .optional(),
    })
    .optional(),
});

/** Get or patch pool settings. Omit settings to GET; pass settings to PATCH. */
export async function claimsPoolSettingsHandler(
  args: unknown,
  client: StagehandClient
): Promise<ToolResult> {
  try {
    const a = ClaimsPoolSettingsSchema.parse(args);
    const guildId = client.resolveGuildId(a.guild_id);
    const path = `/v1/stagehand/live/guilds/${guildId}/claims/pools/${encodeURIComponent(a.pool)}/settings`;
    if (a.settings) {
      const data = await client.patchJson(path, { settings: a.settings });
      return okJson(data);
    }
    const data = await client.getJson(path);
    return okJson(data);
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}

const LookupClaimSchema = z.object({
  guild_id: z.string().optional(),
  pool: z.string().min(1),
  query: z.string().min(1),
});

/** Look up one claim in a pool by muse name, label, or value fragment. */
export async function lookupClaimHandler(
  args: unknown,
  client: StagehandClient
): Promise<ToolResult> {
  try {
    const a = LookupClaimSchema.parse(args);
    const guildId = client.resolveGuildId(a.guild_id);
    const data = await client.getJson(
      `/v1/stagehand/live/guilds/${guildId}/claims/lookup`,
      { pool: a.pool, q: a.query }
    );
    return okJson(data);
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}

const MuseClaimsSchema = z.object({
  guild_id: z.string().optional(),
  muse_id: z.string().min(1),
  pools: z.string().optional().describe("Optional comma-separated pool names"),
});

/** Claims held by one muse across pools. */
export async function museClaimsHandler(
  args: unknown,
  client: StagehandClient
): Promise<ToolResult> {
  try {
    const a = MuseClaimsSchema.parse(args);
    const guildId = client.resolveGuildId(a.guild_id);
    const q: Record<string, string> | undefined = a.pools?.trim()
      ? { pools: a.pools.trim() }
      : undefined;
    const data = await client.getJson(
      `/v1/stagehand/live/guilds/${guildId}/claims/muse/${encodeURIComponent(a.muse_id)}`,
      q
    );
    return okJson(data);
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}

const MuseLinkGetSchema = z.object({
  guild_id: z.string().optional(),
  muse_id: z.string().min(1),
});

/** Read a muse's per-server link: dice preset binding + per-button modifier overrides. */
export async function museLinkGetHandler(
  args: unknown,
  client: StagehandClient
): Promise<ToolResult> {
  try {
    const a = MuseLinkGetSchema.parse(args);
    const guildId = client.resolveGuildId(a.guild_id);
    try {
      const data = await client.getJson(
        `/v1/stagehand/live/guilds/${guildId}/muse-links/${encodeURIComponent(a.muse_id)}`
      );
      return okJson(data);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg.includes("StageHand API 404")) {
        return okJson({
          guildId,
          museId: a.muse_id,
          link: null,
          missing: true,
        });
      }
      throw e;
    }
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}

const MuseLinkModifier = z.union([z.number(), z.string(), z.null()]);

const MuseLinkSetSchema = z.object({
  guild_id: z.string().optional(),
  muse_id: z.string().min(1),
  dice_preset_id: z.string().optional(),
  thread_id: z.string().optional(),
  modifiers: z.array(MuseLinkModifier).max(25).optional(),
  attributes: z
    .array(z.object({ name: z.string(), value: z.string().optional() }))
    .max(8)
    .optional(),
  merge: z.boolean().optional(),
});

/**
 * Set a muse's per-server link. `modifiers` is positional: index N overrides the preset's
 * button N (null/"" keeps the preset's own modifier). Sending `modifiers` replaces the whole
 * list; an empty array clears all overrides. Fields not sent are kept (merge defaults to true).
 */
export async function museLinkSetHandler(
  args: unknown,
  client: StagehandClient
): Promise<ToolResult> {
  try {
    const a = MuseLinkSetSchema.parse(args);
    const guildId = client.resolveGuildId(a.guild_id);
    const body: Record<string, unknown> = {};
    if (a.dice_preset_id !== undefined) body.dicePresetId = a.dice_preset_id;
    if (a.thread_id !== undefined) body.threadId = a.thread_id;
    if (a.modifiers !== undefined) body.modifiers = a.modifiers;
    if (a.attributes !== undefined) body.attributes = a.attributes;
    if (a.merge !== undefined) body.merge = a.merge;
    if (Object.keys(body).filter((k) => k !== "merge").length === 0) {
      return errText(
        "Nothing to set. Pass modifiers, dice_preset_id, thread_id, or attributes."
      );
    }
    const data = await client.putJson(
      `/v1/stagehand/live/guilds/${guildId}/muse-links/${encodeURIComponent(a.muse_id)}`,
      body
    );
    return okJson(data);
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}

export async function birthdaysListHandler(
  args: unknown,
  client: StagehandClient
): Promise<ToolResult> {
  try {
    const a = GuildOnly.parse(args ?? {});
    const guildId = client.resolveGuildId(a.guild_id);
    const data = await client.getJson(`/v1/stagehand/live/guilds/${guildId}/birthdays`);
    return okJson(data);
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}

const BirthdayCreateSchema = z.object({
  guild_id: z.string().optional(),
  payload: z.record(z.unknown()),
});

export async function birthdayCreateHandler(
  args: unknown,
  client: StagehandClient
): Promise<ToolResult> {
  try {
    const a = BirthdayCreateSchema.parse(args);
    const guildId = client.resolveGuildId(a.guild_id);
    const data = await client.postJson(
      `/v1/stagehand/live/guilds/${guildId}/birthdays`,
      a.payload
    );
    return okJson(data);
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}

const BirthdayPatchSchema = z.object({
  guild_id: z.string().optional(),
  birthday_id: z.string().min(1),
  payload: z.record(z.unknown()),
});

export async function birthdayPatchHandler(
  args: unknown,
  client: StagehandClient
): Promise<ToolResult> {
  try {
    const a = BirthdayPatchSchema.parse(args);
    const guildId = client.resolveGuildId(a.guild_id);
    const data = await client.patchJson(
      `/v1/stagehand/live/guilds/${guildId}/birthdays/${a.birthday_id}`,
      a.payload
    );
    return okJson(data);
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}

const BirthdayDeleteSchema = z.object({
  guild_id: z.string().optional(),
  birthday_id: z.string().min(1),
});

export async function birthdayDeleteHandler(
  args: unknown,
  client: StagehandClient
): Promise<ToolResult> {
  try {
    const a = BirthdayDeleteSchema.parse(args);
    const guildId = client.resolveGuildId(a.guild_id);
    const data = await client.deleteJson(
      `/v1/stagehand/live/guilds/${guildId}/birthdays/${a.birthday_id}`
    );
    return okJson(data);
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}

const BirthdaySettingsSchema = z.object({
  guild_id: z.string().optional(),
  payload: z.record(z.unknown()),
});

export async function birthdaySettingsHandler(
  args: unknown,
  client: StagehandClient
): Promise<ToolResult> {
  try {
    const a = BirthdaySettingsSchema.parse(args);
    const guildId = client.resolveGuildId(a.guild_id);
    const data = await client.patchJson(
      `/v1/stagehand/live/guilds/${guildId}/birthdays/settings`,
      a.payload
    );
    return okJson(data);
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}
