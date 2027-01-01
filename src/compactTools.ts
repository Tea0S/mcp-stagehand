import type { Tool } from "@modelcontextprotocol/sdk/types.js";

const guild = { guild_id: { type: "string", description: "Guild snowflake; resolve names with stagehand_list_guilds." } };
const actor = { actor_id: { type: "string", description: "Optional; sh_ keys bind the owner." } };
const argsObj = {
  args: {
    type: "object",
    description: "Action-specific fields (ids, payloads, names).",
    additionalProperties: true,
  },
};

function tool(
  name: string,
  description: string,
  properties: Record<string, object>,
  required?: string[],
  readOnly = false
): Tool {
  return {
    name,
    description,
    inputSchema: {
      type: "object",
      properties,
      ...(required ? { required } : {}),
    },
    annotations: {
      title: name.replace(/^stagehand_/, "").replace(/_/g, " "),
      readOnlyHint: readOnly,
      destructiveHint: false,
      openWorldHint: true,
    },
  };
}

/** Advertised MCP surface — keep small so ChatGPT can load StageHand + BackDrop together. */
export const compactToolList: Tool[] = [
  tool("stagehand_auth_check", "Verify StageHand MCP auth. Call when setup fails.", { ...guild }, undefined, true),
  tool(
    "stagehand_catalog",
    "StageHand 2.0 engines map, native-engine requirement map, and feature checklist. Optional feature filter. Call before inventing write paths or Flows.",
    { feature: { type: "string", description: "Optional feature id such as flows, claims, trackers, recaps, dice." } },
    undefined,
    true
  ),
  tool(
    "stagehand_list_guilds",
    "List servers this user can manage. Use when the user names a server.",
    { query: { type: "string" }, name: { type: "string" } },
    undefined,
    true
  ),
  tool("stagehand_get_surface", "Read guild StageHand config. Reuse existing engines, records, and Flows before writing or inventing parallel state.", { ...guild }, undefined, true),
  tool("stagehand_list_channels", "List channels/roles StageHand can see. Never invent snowflakes.", { ...guild }, undefined, true),
  tool("stagehand_list_emojis", "List guild custom emojis.", { ...guild }, undefined, true),
  tool(
    "stagehand_guild_update",
    "Write one guild config section. Read surface first; merge_from_surface true. Dice presets: reuse existing unless the user asked for a new reusable preset.",
    {
      ...guild,
      ...actor,
      section: { type: "string" },
      guild_payload: { type: "object", additionalProperties: true },
      merge_from_surface: { type: "boolean" },
    },
    ["section", "guild_payload"]
  ),
  tool(
    "stagehand_upload_asset",
    "Upload StageHand art. Ask for a file first. kind: scene_image|dice_face|mailbox_header|ifttt_static|index_thumb|lore_banner.",
    {
      ...guild,
      ...actor,
      kind: { type: "string" },
      image_path: { type: "string" },
      image_base64: { type: "string" },
      ...argsObj,
    },
    ["kind"]
  ),
  tool(
    "stagehand_indexes",
    "Indexes engine. action: list|upsert|group_upsert|layered_upsert|delete|group_delete|layered_delete|refresh|materialize_thumbs.",
    { ...guild, ...actor, action: { type: "string" }, ...argsObj },
    ["action"]
  ),
  tool(
    "stagehand_lore",
    "Panels engine. action: panel_upsert|panel_delete|snippet_upsert|snippet_delete|carousel_upsert|carousel_delete|selector_upsert|selector_delete|export|import|validate_layout. Resolve panels by display name.",
    { ...guild, ...actor, action: { type: "string" }, ...argsObj },
    ["action"]
  ),
  tool(
    "stagehand_flows",
    "Flows engine (glue — coordinate native engines; do not reimplement Claims, Trackers, Dice, Forms, Reputation, or living cards). action: list|get|upsert|delete|node_catalog|card|run|run_status|flow_state|groups|group_create|group_rename|group_delete|group_reorder|group_move|muse_tags|muse_tags_ensure|muse_tag_create|muse_tag_update|muse_tag_delete. " +
      "Inspect catalog, surface, and the target engine before designing. Player muse choice uses native pickers / slash option type muse; never ask players for muse UUIDs or derive identity from display names. Two searchable muse fields in one step: wire two server_muse_pick nodes in a row, give each store_as, set the optional one required false. Flow Store is orchestration only. " +
      "run starts a Flow now — only Flows whose trigger is \"API request\" (event type api_call; config inputs [{name, required?, default?}], outputs, requires_muse) can run; staff opt a Flow in by giving it that trigger. Prefer native read/write endpoints over a read-only api_call Flow. HTTP completed is not the same as the requested engine operation succeeding. Read it with action=get first. " +
      "flow_state reads saved Flow Store values and cooldown timers in bulk (args.store and/or args.cooldown, up to 100 keys each). It never starts a Flow or a timer. " +
      "run args: flow_id, muse_id (MultiMuse muse id — never a display name; required when requires_muse), variables {name: string|number|bool} using only the declared inputs, request_id (1-120 chars A-Za-z0-9._:-; reuse the same one when retrying so the Flow runs once — a repeat returns the first result), optional user_id / channel_id / thread_id (Discord ids as strings), wait_seconds 0-25. " +
      "Answers status completed|failed with outputs in variables, posted messages and error; status running (202) means it outlasted the wait — poll run_status (flow_id, request_id, optional wait_seconds) until completed|failed. Errors come back with http_status and error code (flow_not_found, not_api_flow, flow_disabled, request_id_reused, unknown_variable, missing_variable, muse_required, too_many_runs). " +
      "Groups = the dashboard Flow Builder's sidebar folders (organization only; they never change how a Flow runs). groups lists folders with their Flows. group_create args.name (+ optional flow_ids to file them). group_rename args.group (id or name) + name. group_delete args.group — its Flows move to Ungrouped, nothing is deleted. group_reorder args.order = group ids/names top-first. group_move args.flow_ids (or flow_id) + group (id/name, or null/'ungrouped'). upsert also takes args.group (id or name; created when missing; null = Ungrouped) — omit it to keep the Flow's current folder. Flows in a system tab show under that system regardless of folder. " +
      "card = local reference for custom Components V2 cards on channel_message / forum_thread_create / message_edit / message_upsert_pinned / card_attach / generate_number / enter_claim / assign_claim / post_claim_list (config.card; claim steps also take config.card_kept): blocks heading|text|fields|meter|muses|spotlight|section|image|gallery|buttons|menu|select|details|claim_list|divider, actions that start a Flow (trigger card_action), show_if conditions, Variables, and starters (args.starter record_card|hunger_status|level_up|match_result|group_intro|announcement|phone_result|claim_result|claim_list); pass args.card to check a draft. upsert warns about card problems. " +
      "muse_tag* manage the server's MultiMuse muse tags (used by muse_tag_assign, prompt_create_muse tags, server_muse_pick tag_filter): muse_tags_ensure args.labels adds missing names before you save a Flow — never send staff to MultiMuse /server setup. Compose with Claims/Trackers/Calendar/Panels/Dice. " +
      "Dice in Flows: the 'dice_rolled' event reacts to any roll (filters preset/button/outcome/source/meter_id; vars {roll_total} {roll_natural} {roll_rolls} {roll_outcome} {roll_label}, muse in {selected_muse_key}/{muse_id}); the 'dice_roll' action rolls mid-flow (inline dice + custom_outcomes ranges like {\"1-5\":\"Frenzy\",\"13+\":\"Sated\"}, or preset+button) and posts in the trigger thread, then branch with a Value equals check on {roll_outcome}.",
    {
      ...guild,
      ...actor,
      action: { type: "string" },
      flow_id: { type: "string" },
      muse_id: { type: "string", description: "run: MultiMuse muse id (identity key), never a display name." },
      variables: {
        type: "object",
        additionalProperties: { type: ["string", "number", "boolean"] },
        description: "run: values for the Flow's declared API inputs.",
      },
      request_id: { type: "string", description: "run / run_status: idempotency key; reuse it when retrying." },
      wait_seconds: { type: "number", description: "run / run_status: seconds to wait for the outcome (0-25)." },
      ...argsObj,
    },
    ["action"]
  ),
  tool(
    "stagehand_forms",
    "Forms intake (native data collection). action: upsert|delete|post_panel|export|import. Modal fields: short|paragraph|number|radio_group|checkbox_group|select|file|color. type=select is a dropdown with up to 25 options. Prefer a form or Claims enter_claim over storing answers in Flow Store.",
    { ...guild, ...actor, action: { type: "string" }, ...argsObj },
    ["action"]
  ),
  tool(
    "stagehand_mailboxes",
    "Mailboxes. action: upsert|delete|refresh|opener_presets.",
    { ...guild, ...actor, action: { type: "string" }, ...argsObj },
    ["action"]
  ),
  tool(
    "stagehand_roles",
    "Roles utility. action: sync|post_panel.",
    { ...guild, ...actor, action: { type: "string" }, ...argsObj },
    ["action"]
  ),
  tool(
    "stagehand_claims",
    "Claims engine — persistent structured records. action: list|lookup|muse|assign|upsert|release|purge|post|pool_settings|card|migrate|merge. Inspect pools and extend fieldSchema before inventing parallel Flow Store state. MCP writes pass muse_id once resolved; never ask players for UUIDs. Prefer bulk upsert for backfill. " +
      "upsert with claim_id updates that exact claim; a missing claim_id fails and does not create a row. card (op post|update|delete|restore, pool, claim_id, optional channel_id and card) posts or redraws the Discord card bound to that claim and answers created|edited|missing|failed|deleted. migrate previews a Flow Store backfill unless apply=true; retries are safe and a saved 0 is kept. migrate spec.bindings [{claim_id, channel_id, message_id}] attaches an existing Discord message to that claim without posting or editing it. The claim and message must exist, and one message cannot bind to two claims. merge previews combining duplicate_claim_ids into canonical_claim_id unless apply=true; the canonical id, owner, artwork, and card stay, and Discord messages are not posted or edited.",
    { ...guild, ...actor, action: { type: "string" }, pool: { type: "string" }, ...argsObj },
    ["action"]
  ),
  tool(
    "stagehand_dice",
    "Dice play loop. action: presets_live|presets_post|posted_list|posted_edit|muse_link_get|muse_link_set|images_list|images_delete|result_embed. " +
      "Posted buttons carry their own modifiers: presets_post (preset_name + channel_id/thread id) accepts modifiers {\"Strength\": 3, \"Magic\": \"+4\", \"Fate\": \"1d4\"} keyed by button label, optional label_prefix, bind_results_to_target (rolls stay in that thread). " +
      "To change an existing post: posted_list (optional channel_id/thread id) finds message_id and current modifiers, then posted_edit (message_id + modifiers and/or label_prefix); unnamed buttons keep their value. Never create a new preset just to change modifiers. " +
      "muse_link_get/set only edit a MultiMuse card's server binding, not posted Discord buttons. " +
      "result_embed returns custom format variables, default template, and optional normalize of args.result_embed. Read live presets before creating a new preset. " +
      "Build dice once here, then reuse a preset button on a meter's living card (stagehand_trackers meter_upsert card.actions kind \"dice\" with dice_preset + dice_button) or inside a Flow (dice_roll action with preset + button; dice_rolled event) — no separate posted preset needed.",
    {
      ...guild,
      ...actor,
      action: { type: "string" },
      message_id: { type: "string", description: "Posted dice message for posted_edit." },
      modifiers: {
        type: "object",
        additionalProperties: { type: ["number", "string"] },
        description: "Button label → modifier, e.g. {\"Strength\": 3, \"Influence\": 0}.",
      },
      label_prefix: { type: "string", description: "Prepended to every button label; \"\" removes it." },
      muse_id: { type: "string", description: "For muse_link_get / muse_link_set." },
      preset_name: { type: "string" },
      channel_id: { type: "string" },
      dice_set: { type: "string" },
      ...argsObj,
    },
    ["action"]
  ),
  tool(
    "stagehand_muse_dice",
    "Read the signed-in user's muse-card / character-sheet dice. Reuse those presets instead of minting a one-off. Optional muse_id or name query. To change modifiers on dice buttons already posted in a thread, use stagehand_dice action=posted_edit.",
    { muse_id: { type: "string" }, query: { type: "string" }, ...actor },
    undefined,
    true
  ),
  tool(
    "stagehand_trackers",
    "Trackers engine — enrollment and numerical state. action: list|upsert|delete|settings|meters|meter_upsert|meter_subjects|meter_subject_get|meter_subject_upsert. Live bot APIs; may be guild-gated. Prefer this over Flow Store flags or extra claims for meters. Living cards: meter_subject_upsert publish_card refreshes the same Discord message. " +
      "meter_subjects (meter_id; optional q = name filter, sort = name|updated|<field>, order = asc|desc, limit <= 500, offset) lists every muse on a meter in one call with muse_id, display_name, values and living-card message ids. Use it instead of looping meter_subject_get — e.g. to find a player's muses on a meter, intersect with their MultiMuse muse ids. " +
      "meter_subject_get (meter_id, muse_id) reads one muse's meter values, change history and living-card message ids. " +
      "meter_subject_upsert (meter_id, muse_id; optional label, values = set exact numbers, adjust = deltas, publish_card, pin, thread_id) adds a muse at the meter's field defaults, changes values, and with publish_card/pin posts or refreshes that muse's living card — the same Discord message each time (it lives in the muse's linked thread unless thread_id is given; pin implies publish_card and needs Manage Messages). Always pass muse_id, never a display name. " +
      "A meter's card (card.body template, card.actions, owner_only, card.banner_url) is set through meter_upsert with skipIfExists=false. card.banner_url is an https picture shown full width across the top of every muse's card: ask the user for the art, upload it with stagehand_upload_asset kind=ifttt_static, and use the returned url. card.actions buttons are either flow buttons ({id,label,flow_id}) that start a Flow with the 'Meter card button' event, or dice buttons that roll in the muse's thread. Prefer pointing a dice button at a Dice-tab preset ({id,label,kind:\"dice\",dice_preset,dice_button,flow_id?}; read stagehand_dice presets_live for keys and button labels) — the preset's dice, modifier, outcomes and result look are read live on every press. Inline form: {id,label,kind:\"dice\",dice_notation,modifier?,custom_outcomes?,dice_format?,dice_result_embed?,face_weights?,flow_id?}. custom_outcomes keys are totals or ranges ({\"1-5\":\"Frenzy\",\"13+\":\"Sated\"}). A dice button with flow_id then runs that Flow with {roll_total} {roll_natural} {roll_rolls} {roll_outcome} {roll_formula}; without flow_id the roll fires the 'Dice rolled' flow event (source meter_card, filter by meter_id). Flows can also roll mid-run with the dice_roll action. " +
      "Post rules (meter_upsert activity: {subjects existing|any, rules:[...]}) move a meter as muses post in character. Rule keys: id, label, ops [{field, op inc|dec|set|reset, by|value}], posts_per_step, max_steps_per_day, drop_over_cap, posts_per_step_table. " +
      "posts_per_step_table {surface_id | pack_id, setting, row_field, column} reads posts per step per muse from a table setting on any system tab: surface_id for a custom tab (custom:…), pack_id for a tab a pack installed; the muse's row_field value picks the row (matched by the row's ranges), column is a number column, and posts_per_step is the fallback when the tab or row is missing. " +
      "Where a rule counts (any source matches): channels = channel, forum or category ids (threads count toward their forum and category); use_reputation_channels = Reputation's RP channels; inherit_scene_channels = wherever StageHand scenes are played (follows the Scenes setup, so new RP forums are covered with no rule edit). " +
      "exclude_channels (channel, forum or category ids, child threads included) and exclude_rule_channels (other rule ids on the meter whose picked channels this rule skips) always win over every source. require_channels=true makes a rule with no source count nothing (otherwise it counts anywhere). " +
      "day_clock: calendar (in-world calendar day, default) | real (server day) | scene (the scene's stored in-character date — each date charges a muse once per rule or day_group, even across real days, several scenes or out-of-order play; posts in scenes with no stored date never count). day_group shares one per-day allowance between rules. " +
      "Read the meter first and send every existing rule back — meter_upsert replaces the whole activity block.",
    {
      ...guild,
      ...actor,
      action: { type: "string" },
      tracker_id: { type: "string" },
      meter_id: { type: "string", description: "Meter id for meter_subjects / meter_subject_get / meter_subject_upsert." },
      muse_id: { type: "string", description: "MultiMuse muse id (identity key) for meter_subject_*." },
      ...argsObj,
    },
    ["action"]
  ),
  tool(
    "stagehand_recaps",
    "Recaps engine (scheduled daily/weekly recaps). StageHand collects, paginates, publishes and verifies; you only read and write. Sources: forum_messages, forum_threads, recap_posts, channel_messages (ordinary text channels; optional include_webhook_ids / include_author_ids / human_messages). " +
      "Workflow: action=status (recap_id) → action=collect (recap_id, page 1..total_pages; 202 status=collecting means wait retry_after_seconds and call again). Each page's source text is in `material`; if material is empty, call collect again for that same page. Then write from the material following page 1 instructions → " +
      "action=publish (recap_id, period from collect, sections:[{title, entries:[{title, body, sources:[thread ids]}]}]) — StageHand posts the title, header and replies split under 2,000 chars. " +
      "Only cite thread ids from sources_index. A 502 / status incomplete or a timeout: call action=retry (recap_id, period) — it resumes the same post, never duplicates. Done only when status is published (verified). " +
      "config / config_set (recaps:[...] merged by id, delete:[ids]) edit schedules, forums, titles and writer instructions. action aliases: recap_status|recap_collect|recap_publish|recap_retry.",
    {
      ...guild,
      action: { type: "string", description: "status|collect|publish|retry|config|config_set" },
      recap_id: { type: "string", description: "Recap id from config, e.g. daily-brew." },
      period: { type: "string", description: "Window end date YYYY-MM-DD; omit for the latest closed window." },
      page: { type: "number" },
      sections: { type: "array", items: { type: "object" }, description: "publish: [{title, entries:[{title, body, sources}]}]" },
      ...argsObj,
    },
    ["action"]
  ),
  tool(
    "stagehand_packs",
    "Packs and system tabs. No action (or browse): official packs/recipes plus this guild's library and installed tabs (pack_id narrows). " +
      "install_preview / upgrade_preview (pack_id): read-only plan — what would be added, kept (hand-built or edited pieces), turned off (retired old pieces), optionally rescaled, settings kept/added, command-root clashes. Never writes; staff apply in the dashboard and rebind channels/roles. " +
      "systems: list system tabs with the Flows each owns (Flow list → pack stamp → shared command root, same as the bot) and their meters/trackers. " +
      "system_get (surface_id): full tab — pages, widgets, settings with definitions and effective values, bound Flows/meters/trackers. " +
      "system_upsert (surface: {id?, label, blurb?, icon?, accent?, jobs?, widgets?, commandRoot?, settingDefs?}): create a custom tab (omit id) or edit one; widget types intro|heading|callout|stats|discordPreview|meter|tracker|claimsPool|flowActions|openEngine|systemHealth|systemSummary|systemRecords|settings|meterRoster|meterConfig, each with optional job (page id). " +
      "settingDefs declares the tab's own settings (any tab; a pack's own keys win on clashes), so a hand-built system works like a pack and exports as one: [{key a-z0-9_, label, kind choice|number|text|channel|channels|role|roles|dice|table, default, help?}]; choice needs options [{value,label}]; number may set min/max; table needs table {fields:[{key,label,kind number|text|color}], ranges:{label}} and a default {\"bands\":[{id,label,ranges:\"1\"|\"2-3\"|\"4+\",<field>:…}]} JSON string. Sending settingDefs replaces the list. " +
      "system_settings (surface_id, settings: {key: value}): change tab settings Flows read as {setting_<key>} (table_lookup reads table settings by key); validated against the definitions (pack's + the tab's own: channel/role/tag ids as digit strings, numbers clamped, tables as {bands:[…]} JSON, choices from the list). " +
      "system_bind (surface_id, flow_ids?, meter_ids?, tracker_names?, remove?): put Flows on the tab's Flow list (one tab owns each Flow, so it reads that tab's settings) and meters/trackers on its records. system_remove (surface_id): drop the tab only. " +
      "export (surface_id, version?): stagehand_engines_pack_v1 JSON built from live config — member Flows, meters (definitions, never muse values), trackers, Claims pool settings and field schemas (never live player claims), tab layout and settings as defaults — with Discord ids stripped; leftover guild ids in URLs, regex, or templates are reported; post rules reading a table on this tab are pointed at the new pack_id. " +
      "library_save (surface_id, pack_id?, version?, changelog?, draft?): create or update this server's library pack from the live tab (new version; installed tabs see Update available). " +
      "Always pass Discord ids as strings.",
    {
      ...guild,
      ...actor,
      action: { type: "string" },
      pack_id: { type: "string" },
      surface_id: { type: "string", description: "System tab id, e.g. pack:hunger-neglect-clocks:hunger (see action=systems)." },
      ...argsObj,
    }
  ),
  tool(
    "stagehand_live",
    "Live bot previews and native reads. action: calendar|reputation. Use these endpoints instead of a read-only Flow. Reputation is character activity and profile relationships.",
    { ...guild, action: { type: "string" } },
    ["action"],
    true
  ),
  tool(
    "stagehand_birthdays",
    "Birthdays utility (prefer Trackers recipes for new clocks). action: list|create|patch|delete|settings.",
    { ...guild, ...actor, action: { type: "string" }, ...argsObj },
    ["action"]
  ),
  tool(
    "stagehand_mia_hiatus",
    "MIA & Hiatus. action: surface|migration_mode|mia_enabled|hiatus_upsert|hiatus_end|mia_clear|mia_mark|policy_update|activity_touch|events|submit_config|post_staff_template.",
    { ...guild, ...actor, action: { type: "string" }, ...argsObj },
    ["action"]
  ),
  tool(
    "stagehand_challenges",
    "Challenges game loop. action: export|import|copy|post_finish.",
    { ...guild, ...actor, action: { type: "string" }, ...argsObj },
    ["action"]
  ),
  tool(
    "stagehand_ifttt",
    "Legacy Rules pending reminders. action: pending_list|pending_cancel. Prefer Flows for new automation.",
    { ...guild, ...actor, action: { type: "string" }, reminder_id: { type: "string" } },
    ["action"]
  ),
  tool(
    "stagehand_utility",
    "Rare utilities. action: honeypot|ticker_test|ticker_status|ticker_content|ticker_preview|ticker_overrides_list|ticker_override_create|ticker_override_update|ticker_override_clear|scene_image_delete|emoji_stats|emojis_delete. Ticker: always pass guild_id and ticker_id. Read-only: ticker_status, ticker_content, ticker_preview, ticker_overrides_list. Changes future content: ticker_override_create/update/clear. Publishes immediately: ticker_test. Prefer the native ticker engine over Flows, scheduled jobs, or Discord messages.",
    { ...guild, ...actor, action: { type: "string" }, ...argsObj },
    ["action"]
  ),
  tool(
    "stagehand_discord",
    "Discord guild ops for StageHand setup. op: capabilities|get_channel|create_category|edit_category|delete_category|create_text_channel|create_forum_channel|create_voice_channel|edit_channel|delete_channel|set_channel_permissions|remove_channel_permissions|list_roles|create_role|edit_role|delete_role|assign_role|remove_role|get_forum_channels|create_thread|create_forum_post|get_forum_post|list_forum_threads|reply_to_forum|update_forum_post|delete_forum_post|get_forum_tags|set_forum_tags|send|read_messages|edit_message|delete_message|add_reaction|add_multiple_reactions|remove_reaction|get_reaction_users|pin_message|unpin_message|list_pinned_messages|list_members|get_member|list_webhooks|create_webhook|edit_webhook|delete_webhook|send_webhook_message. Put ids and bodies in args. Check capabilities before mutations. Webhook tokens are never returned. Prefer Flow channel_message delivery=webhook for publishing identities instead of send_webhook_message. Do not use edit_message or a new post to simulate a stateful engine card — refresh via the engine or Flow message_edit on the bound card. A Discord message is not proof an engine write succeeded.",
    { ...guild, ...actor, op: { type: "string" }, ...argsObj },
    ["op"]
  ),
];
