import type { StagehandClient } from "./client.js";
import { toolHandlers } from "./toolHandlers.js";
import { diceResultEmbedHelpHandler } from "./tools/diceResultEmbed.js";
import { flowCardHelpHandler } from "./tools/flowCard.js";
import { FLOW_GROUP_ACTIONS } from "./tools/flowGroups.js";
import { FLOW_RUN_ACTIONS, flowRunHandler } from "./tools/flowRun.js";
import { flowStateHandler } from "./tools/flowState.js";
import { flowGroupsHandler } from "./tools/flows.js";
import { packSystemsHandler } from "./tools/packSystems.js";
import { recapsHandler } from "./tools/recaps.js";
import { errText, okJson, type ToolHandler, type ToolResult } from "./tools/types.js";

function asRecord(args: unknown): Record<string, unknown> {
  if (!args || typeof args !== "object" || Array.isArray(args)) return {};
  return args as Record<string, unknown>;
}

function mergeArgs(args: unknown): Record<string, unknown> {
  const top = asRecord(args);
  const inner = asRecord(top.args);
  return { ...top, ...inner };
}

function pick(map: Record<string, string>, key: string): string | null {
  const raw = key.trim();
  if (!raw) return null;
  return map[raw] || map[raw.replace(/^stagehand_/, "")] || null;
}

async function dispatch(
  map: Record<string, string>,
  keyName: "action" | "op",
  args: unknown,
  client: StagehandClient
): Promise<ToolResult> {
  const merged = mergeArgs(args);
  const key = String(merged[keyName] || "").trim();
  const toolName = pick(map, key);
  if (!toolName) {
    return errText(`Unknown ${keyName} "${key}". Use one of: ${Object.keys(map).join(", ")}`);
  }
  const handler = toolHandlers[toolName];
  if (!handler) return errText(`No handler for ${toolName}`);
  return handler(merged, client);
}

const INDEX_ACTIONS: Record<string, string> = {
  list: "stagehand_list_indexes",
  upsert: "stagehand_index_upsert",
  group_upsert: "stagehand_group_index_upsert",
  layered_upsert: "stagehand_layered_index_upsert",
  delete: "stagehand_index_delete",
  group_delete: "stagehand_group_index_delete",
  layered_delete: "stagehand_layered_index_delete",
  refresh: "stagehand_index_refresh_all",
  materialize_thumbs: "stagehand_index_materialize_thumbs",
};

const LORE_ACTIONS: Record<string, string> = {
  panel_upsert: "stagehand_lore_panel_upsert",
  panel_delete: "stagehand_lore_panel_delete",
  snippet_upsert: "stagehand_lore_snippet_upsert",
  snippet_delete: "stagehand_lore_snippet_delete",
  carousel_upsert: "stagehand_lore_carousel_upsert",
  carousel_delete: "stagehand_lore_carousel_delete",
  selector_upsert: "stagehand_lore_selector_upsert",
  selector_delete: "stagehand_lore_selector_delete",
  export: "stagehand_lore_export",
  import: "stagehand_lore_import",
  validate_layout: "stagehand_lore_validate_layout",
};

const FLOW_ACTIONS: Record<string, string> = {
  list: "stagehand_flows_list",
  get: "stagehand_flow_get",
  upsert: "stagehand_flow_upsert",
  delete: "stagehand_flow_delete",
  node_catalog: "stagehand_flow_node_catalog",
};

const FORM_ACTIONS: Record<string, string> = {
  upsert: "stagehand_form_upsert",
  delete: "stagehand_form_delete",
  post_panel: "stagehand_forms_post_panel",
  export: "stagehand_form_export",
  import: "stagehand_form_import",
};

const MAILBOX_ACTIONS: Record<string, string> = {
  upsert: "stagehand_mailbox_upsert",
  delete: "stagehand_mailbox_delete",
  refresh: "stagehand_mailbox_refresh",
  opener_presets: "stagehand_mailbox_opener_presets",
};

const ROLE_ACTIONS: Record<string, string> = {
  sync: "stagehand_roles_sync",
  post_panel: "stagehand_roles_post_panel",
};

const CLAIM_ACTIONS: Record<string, string> = {
  list: "stagehand_list_claims",
  lookup: "stagehand_lookup_claim",
  muse: "stagehand_muse_claims",
  assign: "stagehand_claims_assign",
  upsert: "stagehand_claims_upsert",
  release: "stagehand_claims_release",
  purge: "stagehand_claims_purge",
  post: "stagehand_claims_post",
  pool_settings: "stagehand_claims_pool_settings",
  card: "stagehand_claims_card",
  migrate: "stagehand_claims_migrate",
  merge: "stagehand_claims_merge",
};

const DICE_ACTIONS: Record<string, string> = {
  presets_live: "stagehand_dice_presets_live",
  presets_post: "stagehand_dice_presets_post",
  posted_list: "stagehand_dice_posted_list",
  posted_edit: "stagehand_dice_posted_edit",
  muse_link_get: "stagehand_muse_link_get",
  muse_link_set: "stagehand_muse_link_set",
  images_list: "stagehand_dice_images_list",
  images_delete: "stagehand_dice_images_delete",
};

const DICE_LOCAL_ACTIONS = new Set(["result_embed", "embed_help", "custom_embed"]);

export async function diceHandler(args: unknown, client: StagehandClient): Promise<ToolResult> {
  const merged = mergeArgs(args);
  const action = String(merged.action || "").trim();
  if (DICE_LOCAL_ACTIONS.has(action)) {
    return diceResultEmbedHelpHandler(merged);
  }
  const toolName = pick(DICE_ACTIONS, action);
  if (!toolName) {
    return errText(
      `Unknown action "${action}". Use one of: ${Object.keys(DICE_ACTIONS).join(", ")}, result_embed.`
    );
  }
  const handler = toolHandlers[toolName];
  if (!handler) return errText(`No handler for ${toolName}`);
  return handler(merged, client);
}

const LIVE_ACTIONS: Record<string, string> = {
  calendar: "stagehand_calendar_live",
  reputation: "stagehand_reputation_live",
};

const BIRTHDAY_ACTIONS: Record<string, string> = {
  list: "stagehand_birthdays_list",
  create: "stagehand_birthday_create",
  patch: "stagehand_birthday_patch",
  delete: "stagehand_birthday_delete",
  settings: "stagehand_birthday_settings",
};

const MIA_ACTIONS: Record<string, string> = {
  surface: "stagehand_mia_hiatus_surface",
  migration_mode: "stagehand_mia_hiatus_migration_mode",
  mia_enabled: "stagehand_mia_hiatus_mia_enabled",
  hiatus_upsert: "stagehand_mia_hiatus_hiatus_upsert",
  hiatus_end: "stagehand_mia_hiatus_hiatus_end",
  mia_clear: "stagehand_mia_hiatus_mia_clear",
  mia_mark: "stagehand_mia_hiatus_mia_mark",
  policy_update: "stagehand_mia_hiatus_policy_update",
  activity_touch: "stagehand_mia_hiatus_activity_touch",
  events: "stagehand_mia_hiatus_events",
  submit_config: "stagehand_mia_hiatus_submit_config",
  post_staff_template: "stagehand_mia_hiatus_post_staff_template",
};

const CHALLENGE_ACTIONS: Record<string, string> = {
  export: "stagehand_challenges_export",
  import: "stagehand_challenges_import",
  copy: "stagehand_challenges_copy",
  post_finish: "stagehand_challenges_post_finish",
};

const IFTTT_ACTIONS: Record<string, string> = {
  pending_list: "stagehand_ifttt_pending_list",
  pending_cancel: "stagehand_ifttt_pending_cancel",
};

const UTILITY_ACTIONS: Record<string, string> = {
  honeypot: "stagehand_verification_post_honeypot",
  ticker_test: "stagehand_ticker_test_post",
  ticker_status: "stagehand_ticker_status",
  ticker_content: "stagehand_ticker_content",
  ticker_preview: "stagehand_ticker_preview",
  ticker_overrides_list: "stagehand_ticker_overrides_list",
  ticker_override_create: "stagehand_ticker_override_create",
  ticker_override_update: "stagehand_ticker_override_update",
  ticker_override_clear: "stagehand_ticker_override_clear",
  scene_image_delete: "stagehand_scene_image_delete",
  emoji_stats: "stagehand_emoji_stats",
  emojis_delete: "stagehand_emojis_delete",
};

const DISCORD_OPS: Record<string, string> = {
  capabilities: "stagehand_discord_bot_capabilities",
  get_channel: "stagehand_discord_get_channel",
  create_category: "stagehand_discord_create_category",
  edit_category: "stagehand_discord_edit_category",
  delete_category: "stagehand_discord_delete_category",
  create_text_channel: "stagehand_discord_create_text_channel",
  create_forum_channel: "stagehand_discord_create_forum_channel",
  create_voice_channel: "stagehand_discord_create_voice_channel",
  edit_channel: "stagehand_discord_edit_channel",
  delete_channel: "stagehand_discord_delete_channel",
  set_channel_permissions: "stagehand_discord_set_channel_permissions",
  remove_channel_permissions: "stagehand_discord_remove_channel_permissions",
  list_roles: "stagehand_discord_list_roles",
  create_role: "stagehand_discord_create_role",
  edit_role: "stagehand_discord_edit_role",
  delete_role: "stagehand_discord_delete_role",
  assign_role: "stagehand_discord_assign_role",
  remove_role: "stagehand_discord_remove_role",
  get_forum_channels: "stagehand_discord_get_forum_channels",
  create_thread: "stagehand_discord_create_thread",
  create_forum_post: "stagehand_discord_create_forum_post",
  get_forum_post: "stagehand_discord_get_forum_post",
  list_forum_threads: "stagehand_discord_list_forum_threads",
  reply_to_forum: "stagehand_discord_reply_to_forum",
  update_forum_post: "stagehand_discord_update_forum_post",
  delete_forum_post: "stagehand_discord_delete_forum_post",
  get_forum_tags: "stagehand_discord_get_forum_tags",
  set_forum_tags: "stagehand_discord_set_forum_tags",
  send: "stagehand_discord_send",
  read_messages: "stagehand_discord_read_messages",
  edit_message: "stagehand_discord_edit_message",
  delete_message: "stagehand_discord_delete_message",
  add_reaction: "stagehand_discord_add_reaction",
  add_multiple_reactions: "stagehand_discord_add_multiple_reactions",
  remove_reaction: "stagehand_discord_remove_reaction",
  get_reaction_users: "stagehand_discord_get_reaction_users",
  pin_message: "stagehand_discord_pin_message",
  unpin_message: "stagehand_discord_unpin_message",
  list_pinned_messages: "stagehand_discord_list_pinned_messages",
  list_members: "stagehand_discord_list_members",
  get_member: "stagehand_discord_get_member",
  list_webhooks: "stagehand_discord_list_webhooks",
  create_webhook: "stagehand_discord_create_webhook",
  edit_webhook: "stagehand_discord_edit_webhook",
  delete_webhook: "stagehand_discord_delete_webhook",
  send_webhook_message: "stagehand_discord_send_webhook_message",
};

export async function catalogHandler(args: unknown, client: StagehandClient): Promise<ToolResult> {
  const merged = mergeArgs(args);
  if (merged.feature) {
    return toolHandlers.stagehand_setup_requirements!(merged, client);
  }
  return toolHandlers.stagehand_capability_catalog!(merged, client);
}

export async function museDiceHandler(args: unknown, client: StagehandClient): Promise<ToolResult> {
  try {
    const a = mergeArgs(args);
    const query: Record<string, string> = {};
    if (a.muse_id) query.muse_id = String(a.muse_id);
    if (a.query) query.query = String(a.query);
    const data = await client.getJson("/v1/stagehand/user/muse-dice", query);
    return okJson(data);
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}

export async function packsHandler(args: unknown, client: StagehandClient): Promise<ToolResult> {
  try {
    const a = mergeArgs(args);
    const action = String(a.action || "").trim();
    if (action && action !== "browse") return await packSystemsHandler(a, client);
    const query: Record<string, string> = {};
    if (a.pack_id) query.pack_id = String(a.pack_id);
    try {
      query.guild_id = client.resolveGuildId(typeof a.guild_id === "string" ? a.guild_id : null);
    } catch {
      /* guild optional for official browse */
    }
    const data = await client.getJson("/v1/stagehand/catalog/packs", query);
    return okJson(data);
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}

export async function trackersHandler(args: unknown, client: StagehandClient): Promise<ToolResult> {
  try {
    const a = mergeArgs(args);
    const action = String(a.action || "").trim();
    const guildId = client.resolveGuildId(typeof a.guild_id === "string" ? a.guild_id : null);
    const trackerId = String(a.tracker_id || a.id || "").trim();
    if (action === "list") {
      return okJson(await client.getJson(`/v1/stagehand/live/guilds/${guildId}/trackers`));
    }
    if (action === "settings") {
      const body = asRecord(a.settings && typeof a.settings === "object" ? a.settings : a);
      return okJson(
        await client.patchJson(`/v1/stagehand/live/guilds/${guildId}/trackers/settings`, {
          guild_id: guildId,
          ...body,
        })
      );
    }
    if (action === "upsert") {
      const body = asRecord(a.tracker && typeof a.tracker === "object" ? a.tracker : a);
      if (trackerId) {
        return okJson(
          await client.patchJson(`/v1/stagehand/live/guilds/${guildId}/trackers/${encodeURIComponent(trackerId)}`, {
            guild_id: guildId,
            ...body,
          })
        );
      }
      return okJson(
        await client.postJson(`/v1/stagehand/live/guilds/${guildId}/trackers`, {
          guild_id: guildId,
          ...body,
        })
      );
    }
    if (action === "delete") {
      if (!trackerId) return errText("tracker_id required");
      return okJson(
        await client.deleteJson(`/v1/stagehand/live/guilds/${guildId}/trackers/${encodeURIComponent(trackerId)}`, {
          query: { guild_id: guildId },
        })
      );
    }
    if (action === "meters") {
      return okJson(await client.getJson(`/v1/stagehand/live/guilds/${guildId}/meters`));
    }
    if (action === "meter_upsert") {
      const body = asRecord(a.meter && typeof a.meter === "object" ? a.meter : a);
      return okJson(
        await client.postJson(`/v1/stagehand/live/guilds/${guildId}/meters`, {
          guild_id: guildId,
          ...body,
        })
      );
    }
    if (action === "meter_subjects") {
      const meterId = String(a.meter_id || "").trim();
      if (!meterId) return errText("meter_id required (see action=meters)");
      const query: Record<string, string> = {};
      for (const key of ["q", "sort", "order", "limit", "offset"]) {
        const v = a[key];
        if ((typeof v === "string" && v.trim()) || typeof v === "number") query[key] = String(v).trim();
      }
      return okJson(
        await client.getJson(
          `/v1/stagehand/live/guilds/${guildId}/meters/${encodeURIComponent(meterId)}/subjects`,
          Object.keys(query).length ? query : undefined
        )
      );
    }
    if (action === "meter_subject_get" || action === "meter_subject_upsert") {
      const meterId = String(a.meter_id || "").trim();
      if (!meterId) return errText("meter_id required (see action=meters)");
      const museId = String(a.muse_id || a.museId || a.subject || "").trim();
      if (!museId) return errText("muse_id required (the MultiMuse muse id, not the display name)");
      const base = `/v1/stagehand/live/guilds/${guildId}/meters/${encodeURIComponent(meterId)}/subjects`;
      if (action === "meter_subject_get") {
        return okJson(await client.getJson(`${base}/${encodeURIComponent(museId)}`));
      }
      const body: Record<string, unknown> = { museId, source: "mcp" };
      if (typeof a.label === "string" && a.label.trim()) body.label = a.label.trim();
      if (a.values && typeof a.values === "object") body.values = a.values;
      if (a.adjust && typeof a.adjust === "object") body.adjust = a.adjust;
      const publish = a.publish_card ?? a.publishCard;
      if (publish !== undefined) body.publishCard = publish === true || publish === "true";
      if (a.pin !== undefined) body.pin = a.pin === true || a.pin === "true";
      const threadId = String(a.thread_id || a.threadId || "").trim();
      if (threadId) body.threadId = threadId;
      return okJson(await client.postJson(base, body));
    }
    return errText(
      "Unknown action. Use list|upsert|delete|settings|meters|meter_upsert|meter_subjects|meter_subject_get|meter_subject_upsert."
    );
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}

const MUSE_TAG_ACTIONS = ["muse_tags", "muse_tag_create", "muse_tags_ensure", "muse_tag_update", "muse_tag_delete"];

function tagNameList(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map((v) => String(v ?? "").trim()).filter(Boolean);
  if (typeof raw === "string") return raw.split(/[|,\n;]+/).map((v) => v.trim()).filter(Boolean);
  return [];
}

/** The server's MultiMuse muse tags — the list muse_tag_assign / prompt_create_muse tags / tag_filter use. */
export async function museTagsHandler(args: unknown, client: StagehandClient): Promise<ToolResult> {
  try {
    const a = mergeArgs(args);
    const action = String(a.action || "").trim();
    const guildId = client.resolveGuildId(typeof a.guild_id === "string" ? a.guild_id : null);
    const base = `/v1/stagehand/guilds/${guildId}/muse-tags`;
    const slug = String(a.slug || a.label || a.name || "").trim();
    if (action === "muse_tags") {
      return okJson(await client.getJson(base, a.counts ? { counts: "true" } : undefined));
    }
    if (action === "muse_tags_ensure") {
      const labels = tagNameList(a.labels ?? a.tags ?? a.names);
      if (!labels.length) return errText("labels required (tag names to add if missing)");
      return okJson(await client.postJson(`${base}/ensure`, { guild_id: guildId, labels }));
    }
    if (action === "muse_tag_create") {
      const label = String(a.label || a.name || "").trim();
      if (!label) return errText("label required");
      return okJson(
        await client.postJson(base, {
          guild_id: guildId,
          label,
          ...(a.description !== undefined ? { description: String(a.description) } : {}),
          ...(a.owner_can_self_assign !== undefined ? { owner_can_self_assign: Boolean(a.owner_can_self_assign) } : {}),
        })
      );
    }
    if (action === "muse_tag_update") {
      if (!slug) return errText("slug (or label) required");
      const body: Record<string, unknown> = { guild_id: guildId };
      for (const key of ["label", "description", "owner_can_self_assign", "sort_order"]) {
        if (a[key] !== undefined && !(key === "label" && !a.slug)) body[key] = a[key];
      }
      return okJson(await client.patchJson(`${base}/${encodeURIComponent(slug.toLowerCase())}`, body));
    }
    if (action === "muse_tag_delete") {
      if (!slug) return errText("slug (or label) required");
      return okJson(
        await client.deleteJson(`${base}/${encodeURIComponent(slug.toLowerCase())}`, { query: { guild_id: guildId } })
      );
    }
    return errText(`Unknown action. Use ${MUSE_TAG_ACTIONS.join("|")}.`);
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}

const FLOW_LOCAL_ACTIONS = new Set(["card", "card_help", "cards"]);

export async function flowsHandler(args: unknown, client: StagehandClient): Promise<ToolResult> {
  const action = String(mergeArgs(args).action || "").trim();
  if (MUSE_TAG_ACTIONS.includes(action)) return museTagsHandler(args, client);
  if (FLOW_LOCAL_ACTIONS.has(action)) return flowCardHelpHandler(mergeArgs(args));
  if ((FLOW_GROUP_ACTIONS as readonly string[]).includes(action)) return flowGroupsHandler(mergeArgs(args), client);
  if ((FLOW_RUN_ACTIONS as readonly string[]).includes(action)) return flowRunHandler(mergeArgs(args), client);
  if (action === "flow_state") return flowStateHandler(mergeArgs(args), client);
  return dispatch(FLOW_ACTIONS, "action", args, client);
}

export const compactHandlers: Record<string, ToolHandler> = {
  stagehand_catalog: catalogHandler,
  stagehand_indexes: (args, client) => dispatch(INDEX_ACTIONS, "action", args, client),
  stagehand_lore: (args, client) => dispatch(LORE_ACTIONS, "action", args, client),
  stagehand_flows: flowsHandler,
  stagehand_forms: (args, client) => dispatch(FORM_ACTIONS, "action", args, client),
  stagehand_mailboxes: (args, client) => dispatch(MAILBOX_ACTIONS, "action", args, client),
  stagehand_roles: (args, client) => dispatch(ROLE_ACTIONS, "action", args, client),
  stagehand_claims: (args, client) => dispatch(CLAIM_ACTIONS, "action", args, client),
  stagehand_dice: diceHandler,
  stagehand_muse_dice: museDiceHandler,
  stagehand_trackers: trackersHandler,
  stagehand_recaps: recapsHandler,
  stagehand_packs: packsHandler,
  stagehand_live: (args, client) => dispatch(LIVE_ACTIONS, "action", args, client),
  stagehand_birthdays: (args, client) => dispatch(BIRTHDAY_ACTIONS, "action", args, client),
  stagehand_mia_hiatus: (args, client) => dispatch(MIA_ACTIONS, "action", args, client),
  stagehand_challenges: (args, client) => dispatch(CHALLENGE_ACTIONS, "action", args, client),
  stagehand_ifttt: (args, client) => dispatch(IFTTT_ACTIONS, "action", args, client),
  stagehand_utility: (args, client) => dispatch(UTILITY_ACTIONS, "action", args, client),
  stagehand_discord: (args, client) => dispatch(DISCORD_OPS, "op", args, client),
};
