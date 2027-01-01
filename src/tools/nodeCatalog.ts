/**
 * Offline fallback Flow Builder node catalog.
 * Live SoT is StageHand ``GET /api/v1/flows/node-catalog`` via control plane
 * ``/v1/stagehand/live/flows/node-catalog``. Prefer the live payload; keep this
 * list only for when the bot/CP is unreachable.
 */

export type CatalogNode = {
  kind: "event" | "condition" | "action";
  type: string;
  summary: string;
  config_hints?: Record<string, string>;
};

export const FLOW_NODE_CATALOG: CatalogNode[] = [
  // Events
  {
    kind: "event",
    type: "member_join",
    summary: "Member joined the server",
  },
  {
    kind: "event",
    type: "member_remove",
    summary: "Member left the server",
  },
  {
    kind: "event",
    type: "member_role_added",
    summary: "Role added to a member",
    config_hints: { role_ids: "optional filter", mode: "any | all" },
  },
  {
    kind: "event",
    type: "member_role_removed",
    summary: "Role removed from a member",
  },
  {
    kind: "event",
    type: "thread_created",
    summary: "Forum thread created",
    config_hints: { forum_id: "optional forum filter" },
  },
  {
    kind: "event",
    type: "form_submitted",
    summary: "Form finished (thread posted)",
    config_hints: { workflow_id: "optional form filter" },
  },
  {
    kind: "event",
    type: "claim_changed",
    summary:
      "A claim was assigned, edited, or released (Flow, dashboard, or API). Use to coordinate other engines — do not rebuild the claim in Flow Store.",
    config_hints: { pool: "optional filter" },
  },
  {
    kind: "event",
    type: "tracker_fired",
    summary:
      "A Trackers schedule posted (optional meter_tick). Coordinate follow-up here; meter values stay on the Tracker.",
    config_hints: { tracker_id: "optional", meter_id: "optional" },
  },
  {
    kind: "event",
    type: "api_call",
    summary:
      "Authorized HTTP starts this Flow. Use only when a write must coordinate engines. Prefer native read/write endpoints for records. HTTP success is not the engine operation succeeding. muse_id sets the selected muse; owner is the trigger unless user_id is sent.",
    config_hints: {
      inputs: "[{name, required?, default?}]",
      outputs: "optional variable names to return",
      requires_muse: "optional — reject calls without muse_id",
    },
  },
  {
    kind: "event",
    type: "form_submission_approved",
    summary: "Staff accepted a form submission",
    config_hints: { workflow_id: "optional form filter" },
  },
  {
    kind: "event",
    type: "form_submission_rejected",
    summary: "Staff rejected a form submission",
    config_hints: { workflow_id: "optional form filter" },
  },
  {
    kind: "event",
    type: "scene_opened",
    summary: "StageHand opened a scene",
    config_hints: {
      forum_id: "optional",
      scene_mode: "any | new_thread | persistent_hub",
    },
  },
  {
    kind: "event",
    type: "scene_end",
    summary: "StageHand closed a scene",
  },
  {
    kind: "event",
    type: "guild_channel_create",
    summary: "Channel or category created",
  },
  {
    kind: "event",
    type: "panel_button",
    summary: "Lore panel button pressed (link panel to this flow)",
  },
  {
    kind: "event",
    type: "card_action",
    summary:
      "Someone used a button, menu, or select on a posted Flow card set to this flow; clicker = trigger, card's muse = selected muse. Sets {card_message_id} {card_link} {card_action} {card_choice} {card_owner} {claim_id} {claim_pool} + the card's vars. A form (enter_claim) as the first step opens straight from the click",
  },
  {
    kind: "event",
    type: "meter_button",
    summary:
      "Button on a Trackers meter's living card pressed (set the button's flow_id in the meter's card.actions). The card's muse is {selected_muse_key}/{selected_muses}/{muse_id}; {meter_<field>} are set",
  },
  {
    kind: "event",
    type: "meter_activity",
    summary:
      "In-character posts moved a Trackers meter (post rules on the meter). Vars: {meter_activity_steps} {meter_activity_rule} {meter_activity_rules} {meter_day_clock} {meter_day} (the day key the step counted on) {meter_day_ymd} (scene date as YYYYMMDD, else today); for day_clock scene rules also {meter_scene_date} {meter_scene_ymd} {meter_scene_thread_id}. Scene-clock rules fire once per muse per in-character date",
    config_hints: { meter_id: "optional", rule_id: "optional" },
  },
  {
    kind: "event",
    type: "dice_rolled",
    summary:
      "A die was rolled (preset button, panel/card dice button, /r; not rolls made by a flow's own dice_roll step). Vars: {roll_total} {roll_natural} {roll_rolls} {roll_outcome} {roll_label} {roll_preset} {roll_source} {roll_channel_id} {roll_thread_id}; the muse is {selected_muse_key}/{muse_id} when known",
    config_hints: {
      preset: "optional dice preset key",
      button: "optional button label",
      outcome: "optional exact outcome text",
      source: "optional preset | panel | command | meter_card",
      meter_id: "optional (meter-card rolls)",
    },
  },
  {
    kind: "event",
    type: "custom_slash_command",
    summary: "Custom guild slash command (/namespace subcommand)",
    config_hints: {
      command_name: "required lowercase subcommand",
      command_description: "shown in Discord",
      slash_options:
        "optional [{name,type,description,required,choices?,own_only?}]; types: user|string|integer|boolean|channel|role|mentionable|number|muse. A user option becomes the trigger member; staff runner is {invoker}. String choices expose {option_name}. A muse option is a native muse picker (autocomplete by display name, value = muse_id) that sets {selected_muse_key} {selected_muses} {muse_id}; own_only (default true) limits players to their own muses, Manage Server or the system's staff_role setting pick any.",
    },
  },
  {
    kind: "event",
    type: "subflow",
    summary:
      "Called by another Flow (never starts on its own). Shares the caller's Variables both ways — use for shared steps a slash command and a button both need.",
  },
  {
    kind: "event",
    type: "custom_prefix_command",
    summary: "Custom !command / @bot command",
    config_hints: { command_name: "required", channel_id: "optional restrict" },
  },
  {
    kind: "event",
    type: "message_reaction_add",
    summary: "Reaction on a specific message",
    config_hints: { channel_id: "required", message_id: "required", emoji: "optional" },
  },
  { kind: "event", type: "mia_marked", summary: "Player added to MIA list" },
  { kind: "event", type: "mia_cleared", summary: "Player removed from MIA list" },
  { kind: "event", type: "hiatus_started", summary: "Hiatus became active" },
  { kind: "event", type: "hiatus_ended", summary: "Hiatus became inactive" },
  { kind: "event", type: "task_added", summary: "Task added on checklist" },
  { kind: "event", type: "task_completed", summary: "Task completed on checklist" },
  {
    kind: "event",
    type: "checklist_completed",
    summary: "All checklist tasks complete",
  },
  {
    kind: "event",
    type: "challenge_recorded",
    summary: "Dice challenge result recorded",
  },
  {
    kind: "event",
    type: "challenge_approved",
    summary: "Staff approved dice challenge",
  },

  // Conditions (dashboard / bot type names)
  {
    kind: "condition",
    type: "member_has_role",
    summary: "Member has / lacks roles",
    config_hints: { role_ids: "snowflakes", mode: "any | all", invert: "bool" },
  },
  {
    kind: "condition",
    type: "value_equals",
    summary: "Compare two values (templates OK)",
    config_hints: {
      left: "{house} or other Variable",
      right: "literal or template",
      case_insensitive: "bool (default true)",
    },
  },
  {
    kind: "condition",
    type: "thread_parent_forum",
    summary: "Thread is under this forum",
    config_hints: { forum_id: "forum snowflake" },
  },
  {
    kind: "condition",
    type: "list_overlap",
    summary: "Two comma-separated lists share a value (case-insensitive), e.g. {thread_tag_ids} vs {setting_auto_tag_ids}",
    config_hints: { left: "values (Variables ok)", right: "values (Variables ok)", empty_passes: "true = pass when right is empty" },
  },
  {
    kind: "condition",
    type: "channel_is_type",
    summary: "Context channel type",
    config_hints: { channel_type: "text | forum | thread | voice | category | …" },
  },
  {
    kind: "condition",
    type: "member_leave",
    summary: "True when the event is a member leave",
  },

  // Actions
  {
    kind: "action",
    type: "roles_add_remove",
    summary: "Add or remove roles on triggering member",
    config_hints: { add_role_ids: "[]", remove_role_ids: "[]" },
  },
  {
    kind: "action",
    type: "dm",
    summary: "DM the triggering member",
    config_hints: { message: "templates {user} {member}" },
  },
  {
    kind: "action",
    type: "channel_message",
    summary: "Send channel message (text, embed, or custom card) or register reminder",
    config_hints: {
      channel_id: "optional",
      content: "required unless card is set",
      delivery: "optional: bot (default) or webhook",
      webhook_id: "required when delivery=webhook: webhook snowflake or {setting_publishing_webhook}; never a URL or token",
      webhook_username: "optional display name override; Variables ok",
      webhook_avatar_url: "optional avatar URL override; Variables ok",
      card: "optional Components V2 card — see stagehand_flows action=card. Incoming webhooks cannot send interactive buttons/menus/selects",
      posted_outputs:
        "after a successful post: {posted_message_id}, {posted_channel_id}, {posted_message_link}, {posted_delivery}, {posted_webhook_id}",
    },
  },
  {
    kind: "action",
    type: "message_edit",
    summary: "Edit a posted message: text, embed, or a card redrawn in place (keeps its owner and record). Sets {message_state}",
    config_hints: {
      message_id: "required: id, message link, or {card_message_id}",
      channel_id: "optional",
      content: "optional",
      card: "optional card, same shape as channel_message",
    },
  },
  {
    kind: "action",
    type: "card_attach",
    summary: "Add buttons or a menu to a card StageHand already posted, leaving what it shows as is. Sets {message_state}",
    config_hints: { message_id: "required: id or message link", card: "required; needs at least one entry with a flow_id" },
  },
  { kind: "action", type: "store_get", summary: "Load a Flow Store value (orchestration only — not character records, enrollment, or ownership)", config_hints: { key: "required", store_as: "optional Variable name" } },
  { kind: "action", type: "store_set", summary: "Save a Flow Store value (orchestration only). Put persistent character/world state on Claims or Trackers.", config_hints: { key: "required", value: "required" } },
  { kind: "action", type: "store_delete", summary: "Remove a saved value; sets {store_state}", config_hints: { key: "required" } },
  {
    kind: "action",
    type: "store_move",
    summary: "Move a saved value to a new key (after a rename); never overwrites. Sets {store_state}",
    config_hints: { from_key: "required", to_key: "required" },
  },
  {
    kind: "action",
    type: "delay",
    summary: "Wait (inline ≤1h; longer persists)",
    config_hints: { seconds: "number" },
  },
  {
    kind: "action",
    type: "cooldown",
    summary:
      "Named server timer. Start checks and starts in one step so two requests cannot both get ready. Sets {cooldown_state} ready|active|cleared|error and remaining time.",
    config_hints: {
      key: "required, Variables ok, e.g. practice-{claim_id}",
      seconds: "required, number or Variable such as {setting_practice_seconds}",
      mode: "start | check | clear (default start)",
    },
  },
  {
    kind: "action",
    type: "wait_for_interaction",
    summary: "Pause for button click (persistent)",
    config_hints: {
      delivery: "trigger_thread | dm | channel",
      buttons: "[{label, style}]",
      delete_on_resume: "true to delete the prompt after a pick (default strips its buttons)",
    },
  },
  { kind: "action", type: "reminder_add", summary: "Schedule channel reminder" },
  { kind: "action", type: "reminder_remove", summary: "Cancel reminders by key" },
  {
    kind: "action",
    type: "dice_post_preset",
    summary: "Post Dice preset buttons",
  },
  {
    kind: "action",
    type: "dice_roll",
    summary:
      "Roll dice in the flow (inline or a Dice preset button); result kept as {roll_total} {roll_natural} {roll_rolls} {roll_outcome} {roll_formula} {roll_state}",
    config_hints: {
      dice: "notation e.g. 1d20 (inline) — or use preset + button",
      modifier: "optional number or dice such as 1d4",
      label: "optional name shown on the result",
      custom_outcomes: 'optional {"7":"text","1-5":"text","13+":"text"} (ranges allowed)',
      preset: "Dice-tab preset key (preferred; supplies dice/modifier/outcomes/format live)",
      button: "preset button label or 0-based index (blank = the preset's only button)",
      format: "embed | medium | simple | custom",
      post: "true (default) posts the result; false rolls silently",
      channel: "trigger (default) | results | channel id",
      store_as: "optional extra variable prefix",
    },
  },
  {
    kind: "action",
    type: "table_lookup",
    summary:
      "Pick one band from a table (outcome charts, penalties by level, tier rates). Saves {<store_as>_id} _label _value _raw _natural _found _row_label and each band field as {<store_as>_<field>}",
    config_hints: {
      table_setting: "system tab setting key holding the table (preferred)",
      table: "inline {rows?, min?, max?, natural?, bands:[{id,label,ranges,…fields}], default?}; ranges/fields may be {row: value}",
      row: "row to read, e.g. {meter_tier}",
      value: "number or math, e.g. {roll_natural} - {penalty_amount}",
      natural: "optional raw die face; natural map wins",
      store_as: "variable prefix (default table)",
      defaults: "optional {field: text} saved first",
      stop_if_missing: "true (default) ends the path when nothing matches",
    },
  },
  {
    kind: "action",
    type: "run_flow",
    summary: "Run another Flow (usually a 'Called by another Flow' one) here, sharing Variables both ways",
    config_hints: { flow_id: "Flow id or name", vars: "optional {name: text} inputs" },
  },
  {
    kind: "action",
    type: "reply",
    summary:
      "One private reply to whoever ran the command/button; replaces the generic acknowledgement. {last_post_url} links the run's last public post",
    config_hints: {
      message: "reply text",
      message_no_post: "optional text when the run posted nothing",
      once: "true (default): only the first Reply in a run sends",
    },
  },
  {
    kind: "action",
    type: "dice_post_preset_by_tag",
    summary: "Post Dice presets matching a tag",
  },
  {
    kind: "action",
    type: "checklist_post_preset",
    summary: "Post checklist from preset",
  },
  { kind: "action", type: "index_refresh", summary: "Rebuild forum index" },
  { kind: "action", type: "ticket_open", summary: "Open Tickets ticket" },
  {
    kind: "action",
    type: "thread_create",
    summary: "Create a text-channel thread from a message or as a standalone public/private thread",
    config_hints: {
      mode: "from_message (default) or standalone",
      channel_id: "optional parent text channel; blank uses {posted_channel_id} or the trigger channel",
      message_id: "from_message: id, message link, or Variable; blank uses {posted_message_id}. Works for bot and webhook posts",
      thread_name: "required; Variables ok",
      thread_type: "standalone only: public (default) or private",
      auto_archive_duration: "optional 60, 1440, 4320, 10080; blank uses the channel default",
      slowmode_seconds: "optional 0-21600",
      invitable: "private standalone only; default true",
      outputs:
        "{created_thread_id}, {created_thread_name}, {created_thread_link}, {created_thread_state} (created|existing|failed), {created_thread_error}. Does not replace the trigger thread.",
    },
  },
  {
    kind: "action",
    type: "forum_thread_create",
    summary: "Create forum thread",
    config_hints: {
      forum_id: "required",
      content: "required unless card or embed is set",
      card: "optional Components V2 first post — see stagehand_flows action=card",
    },
  },
  {
    kind: "action",
    type: "forum_thread_tags",
    summary: "Add/remove forum tags by name",
  },
  { kind: "action", type: "thread_archive", summary: "Archive/unarchive thread" },
  { kind: "action", type: "thread_rename", summary: "Rename thread from template" },
  { kind: "action", type: "thread_lock", summary: "Lock/unlock thread" },
  {
    kind: "action",
    type: "thread_keep_listed",
    summary: "Keep thread listed in the channel sidebar",
  },
  {
    kind: "action",
    type: "thread_slowmode",
    summary: "Set thread slowmode seconds",
  },
  {
    kind: "action",
    type: "thread_muse_pick",
    summary:
      "Native picker for muses that posted in this thread. Sets {selected_muses}, {selected_muse_key}, {muse_id}, {selected_muse_owners}. Do not parse the thread title or ask for a muse UUID. store_as saves {party_<slot>_key}/_label/_owner. required false adds Skip.",
    config_hints: {
      store_as: "optional slot name for {party_<slot>_key}",
      required: "false = Skip may leave this pick blank",
    },
  },
  {
    kind: "action",
    type: "server_muse_pick",
    summary:
      "Native picker for public server muses. Sets {selected_muses}, {selected_muse_key}, {muse_id}, {selected_muse_owners}. Identity is the muse key, not the display name. trigger_muses_only limits to the clicker's muses; owner comes from MultiMuse, not from {user} as a substitute. Back-to-back picks for the same person share one Step box with a single Continue. store_as saves {party_<slot>_key}/_label/_owner so a second pick does not overwrite the first. required false lets Continue skip this pick. {household:slot,slot} is one muse key or a shared household id.",
    config_hints: {
      tag_filter: "optional MultiMuse muse tags",
      trigger_muses_only: "true = only the triggering member's muses",
      store_as: "optional slot name for {party_<slot>_key}",
      required: "false = Continue may leave this pick blank",
      multi: "false = one muse",
      max_select: "optional exact count",
    },
  },
  {
    kind: "action",
    type: "guild_emoji_create",
    summary: "Create server emoji from markup or CDN URL",
    config_hints: { source: "{command_args}", name: "optional emoji name" },
  },
  {
    kind: "action",
    type: "scene_open_prompt",
    summary: "Post persistent scene-setup button",
  },
  { kind: "action", type: "scene_close", summary: "Close scene (/scene end)" },
  {
    kind: "action",
    type: "personal_task_post",
    summary: "Post personal task list",
  },
  {
    kind: "action",
    type: "lore_panel_post",
    summary: "Post a one-off copy of a saved lore panel (welcome/accept flows)",
    config_hints: {
      panel_key:
        "required — resolve by display name from surface config.loreCarousels.panels (use _key; never invent or ask users for panel ids)",
      channel_id: "optional blank = event thread/channel",
      ping_user: "bool (default true)",
      ping_content: "{user} / @user templates",
      track_post: "bool (default true) — keep on so panel buttons survive bot restarts",
    },
  },
  {
    kind: "action",
    type: "lore_carousel_post",
    summary: "Post a one-off copy of a saved lore carousel",
    config_hints: {
      carousel_key:
        "required — resolve by title/header from surface config.loreCarousels.carousels (carousel_id/_key)",
      channel_id: "optional blank = event thread/channel",
      ping_user: "bool (default true)",
      ping_content: "{user} templates",
      track_post: "bool (default true) — keep on so nav/accessory buttons survive restarts",
    },
  },
  {
    kind: "action",
    type: "link_muse_thread",
    summary: "Link/unlink muse to command thread",
  },
  {
    kind: "action",
    type: "assign_claim",
    summary:
      "Save claim value in named pool (single keeps first; multiple adds when pool settings allow). Optional config.card Result Card.",
  },
  {
    kind: "action",
    type: "enter_claim",
    summary:
      "Ask for text and save claim, with the pool's Claim fields (text, radio_group, select, file uploads) in the form. With claim_id it opens that record filled in and edits it in place. Optional config.card Result Card.",
    config_hints: {
      claim_id: "optional: edit this record, e.g. {claim_id} from card_action",
      ask_fields: "optional field keys to ask for when editing (blank = all); one upload key = a replace-picture form",
      ask_value: "optional, default true; false asks only for fields (edits only)",
    },
  },
  {
    kind: "action",
    type: "claim_update",
    summary: "Change a saved claim without asking; blank fields keep what they have. Sets {claim_state} {claim_value} {claim_value_before}",
    config_hints: {
      pool: "required",
      claim_id: "required, e.g. {claim_id}",
      value: "optional new value",
      fields: "optional {key: text}",
      clear_fields: "optional [key] to empty",
    },
  },
  {
    kind: "action",
    type: "claim_card",
    summary:
      "Post, edit, restore, or delete the Discord card bound to a claim. The claim remembers channel and message. Sets {claim_card_state} created|edited|missing|failed|deleted",
    config_hints: {
      pool: "required",
      claim_id: "required, e.g. {claim_id}",
      op: "post | update | delete | restore (default post)",
      channel_id: "optional once the claim already has a card; Variables ok, e.g. {setting_results_channel}",
      card: "optional; blank uses the pool living card",
    },
  },
  {
    kind: "action",
    type: "release_claim",
    summary: "Free a claim; multi-claim pools need value or claim_id",
  },
  {
    kind: "action",
    type: "lookup_claim",
    summary:
      "Lookup claim in a pool by muse, value, or claim_id (sets claim_id/value/label and {field_<key>}). Prefer muse_id / {selected_muse_key}; name lookup is fallback only.",
  },
  {
    kind: "action",
    type: "tracker_lookup",
    summary:
      "Read one muse's Trackers meter into {meter_<field>}. {meter_found} is enrollment. Subject is the muse key, never a display name.",
    config_hints: {
      meter_id: "required",
      subject: "muse key / {selected_muse_key}",
      store_prefix: "optional, default meter_",
    },
  },
  {
    kind: "action",
    type: "tracker_adjust",
    summary:
      "Change a Trackers meter for one muse and optionally refresh that muse's living card in place. Do not store meter values in Flow Store.",
    config_hints: {
      meter_id: "required",
      subject: "muse key / {selected_muse_key}",
      thread_card: "optional true: living line as a card",
      only_subject: "optional new | existing",
    },
  },
  {
    kind: "action",
    type: "post_claim_list",
    summary: "Post pool claims as one paged directory with Search. directory_line_format such as {claim_value}. Optional field_filters Key=Value. Optional config.card Result Card; claim_list blocks filter and format their own slice.",
  },
  {
    kind: "action",
    type: "generate_number",
    summary: "Random / phone number into pool (respects uniqueness + cardinality). Optional config.card Result Card.",
  },
  {
    kind: "action",
    type: "draw_list",
    summary: "Pick random line from named list",
  },
  {
    kind: "action",
    type: "pick_from_list",
    summary: "Show list; save chosen line",
  },
  {
    kind: "action",
    type: "mailbox_add",
    summary: "Add mailbox index entry for a thread",
  },
  {
    kind: "action",
    type: "info_display_refresh",
    summary: "Refresh Info Display renames",
  },
  {
    kind: "action",
    type: "ticker_push_next",
    summary: "Post the next ticker line now",
  },
  {
    kind: "action",
    type: "backdrop_map_suggest",
    summary: "Suggest a BackDrop map pin from flow context",
  },
  {
    kind: "action",
    type: "reputation_link_pending",
    summary: "Link pending reputation profile",
  },
  {
    kind: "action",
    type: "birthday_track_from_profile",
    summary: "Track birthday from MultiMuse / profile",
  },
  {
    kind: "action",
    type: "channel_static_image",
    summary: "Post a static image from advanced_ifttt_static/",
  },
];

export function catalogByKind(kind?: string | null) {
  const k = (kind || "").trim().toLowerCase();
  if (!k) return FLOW_NODE_CATALOG;
  return FLOW_NODE_CATALOG.filter((n) => n.kind === k);
}
