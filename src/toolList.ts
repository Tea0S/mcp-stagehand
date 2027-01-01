import type { Tool } from "@modelcontextprotocol/sdk/types.js";
import { GUILD_UPDATE_SECTIONS, SETUP_FEATURES } from "./tools/sections.js";

/** Human titles + Claude/OpenAI directory annotations (title + readOnly or destructive). */
function annotateTools(tools: Tool[]): Tool[] {
  return tools.map((tool) => {
    const name = tool.name;
    const title = name
      .replace(/^stagehand_/, "")
      .split("_")
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ");

    const isRead =
      /_(check|get|export|live|catalog|requirements|surface|stats|events|validate)$/.test(
        name
      ) ||
      /_list(_|$)/.test(name) ||
      name.includes("_list_") ||
      name.startsWith("stagehand_list_") ||
      name === "stagehand_auth_check" ||
      name === "stagehand_setup_requirements" ||
      name === "stagehand_capability_catalog" ||
      name === "stagehand_get_surface" ||
      name === "stagehand_flow_node_catalog" ||
      name === "stagehand_lore_validate_layout" ||
      name === "stagehand_dice_presets_live" ||
      name === "stagehand_calendar_live" ||
      name === "stagehand_reputation_live" ||
      name === "stagehand_lookup_claim" ||
      name === "stagehand_muse_claims" ||
      name === "stagehand_discord_bot_capabilities" ||
      name === "stagehand_discord_get_channel" ||
      name === "stagehand_discord_list_roles" ||
      name === "stagehand_discord_get_forum_channels" ||
      name === "stagehand_discord_get_forum_post" ||
      name === "stagehand_discord_list_forum_threads" ||
      name === "stagehand_discord_get_forum_tags" ||
      name === "stagehand_discord_read_messages" ||
      name === "stagehand_discord_get_reaction_users" ||
      name === "stagehand_discord_list_pinned_messages" ||
      name === "stagehand_discord_list_members" ||
      name === "stagehand_discord_get_member";

    const isDestructive =
      /_(delete|clear|cancel|end)$/.test(name) ||
      name.includes("_delete") ||
      name === "stagehand_ifttt_pending_cancel" ||
      name === "stagehand_mia_hiatus_mia_clear" ||
      name === "stagehand_mia_hiatus_hiatus_end" ||
      name === "stagehand_emojis_delete" ||
      name === "stagehand_mailbox_opener_presets" ||
      name.startsWith("stagehand_discord_delete_") ||
      name === "stagehand_discord_remove_role" ||
      name === "stagehand_discord_remove_channel_permissions" ||
      name === "stagehand_discord_remove_reaction";

    return {
      ...tool,
      annotations: {
        title,
        openWorldHint: ![
          "stagehand_setup_requirements",
          "stagehand_capability_catalog",
          "stagehand_flow_node_catalog",
        ].includes(name),
        ...(isRead
          ? { readOnlyHint: true, destructiveHint: false }
          : isDestructive
            ? { readOnlyHint: false, destructiveHint: true }
            : { readOnlyHint: false, destructiveHint: false }),
      },
    };
  });
}

const guildIdProp = {
  guild_id: {
    type: "string",
    description:
      "Discord guild snowflake. Prefer stagehand_list_guilds (by server display name) first — do not ask the user for a raw id if they already named the server.",
  },
};

const actorIdProp = {
  actor_id: {
    type: "string",
    description: "Discord user id for audit (optional for sh_ keys — server binds owner)",
  },
};

const _rawToolList: Tool[] = [
  {
    name: "stagehand_auth_check",
    description:
      "Verify the current MCP session is authenticated with StageHand (OAuth access token or Bearer sh_…). Returns fingerprints only — never the raw secret. Do not ask the user for an API key if OAuth Authenticate already succeeded. Call first when setup fails or before large changes.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
      },
    },
  },
  {
    name: "stagehand_setup_requirements",
    description:
      "BEFORE writing StageHand config for a vague user request: returns required Discord ids, assets to ask for, which tools to use, and native-engine guidance (live control-plane catalog with local fallback). Map the request onto Claims, Trackers, Dice, Forms, Reputation, Calendar, or Recaps before designing a Flow. Resolve the server with stagehand_list_guilds when the user gives a display name. Ask for missing channel/role ids or images only after listing — never invent snowflakes. Never ask players for muse UUIDs. For live Discord channel/role/message changes use stagehand_discord_* (check stagehand_discord_bot_capabilities first).",
    inputSchema: {
      type: "object",
      properties: {
        feature: {
          type: "string",
          enum: [...SETUP_FEATURES],
          description: "Which StageHand feature the user wants configured",
        },
      },
      required: ["feature"],
    },
  },
  {
    name: "stagehand_capability_catalog",
    description:
      "List StageHand features/modules plus the StageHand 2.0 engines map and native-engine requirement map (write paths, required ids, tips). Call before inventing workflows or Flows. Optional feature filter. Prefer this over guessing; node types still come from stagehand_flow_node_catalog. Reuse existing guild config. Flows coordinate engines; they do not replace them.",
    inputSchema: {
      type: "object",
      properties: {
        feature: {
          type: "string",
          description: "Optional feature id (e.g. flows, claims, trackers)",
        },
      },
    },
  },
  {
    name: "stagehand_list_guilds",
    description:
      "List Discord servers where this user can manage StageHand (display name + guild id). Call this when the user names a server (e.g. \"Briar of Bargains\") instead of asking for a snowflake or channel link. Optional query filters by name substring.",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Server name substring to match (e.g. Briar, Bargains)",
        },
        name: {
          type: "string",
          description: "Alias for query — server display name or fragment",
        },
      },
    },
  },
  {
    name: "stagehand_get_surface",
    description:
      "Read StageHand guild surface under config (indexes, lore, forms, dice, roles, tickets, flows, claims, trackers, etc.). Always read before creating or merging config — reuse existing dice presets, indexes, panels, claim pools, trackers, and flows. Do not invent parallel Flow Store state for records an engine already holds. For \"which forums lack an index\" prefer stagehand_list_indexes.",
    inputSchema: { type: "object", properties: { ...guildIdProp } },
  },
  {
    name: "stagehand_list_indexes",
    description:
      "List configured StageHand indexes for a guild and which Discord forums are still missing an index. Use when the user asks which player forums need indexes — resolve the guild with stagehand_list_guilds first if they gave a server name.",
    inputSchema: { type: "object", properties: { ...guildIdProp } },
  },
  {
    name: "stagehand_list_channels",
    description:
      "List Discord channels/categories/roles as StageHand sees them (names + ids). Includes position (channel order), parentId, and permissionOverwrites (allowNames/denyNames) so you can copy layout/overrides accurately. After resolving the guild via stagehand_list_guilds, use this to find forums/channels by name — never invent ids. For one channel in detail use stagehand_discord_get_channel.",
    inputSchema: { type: "object", properties: { ...guildIdProp } },
  },
  {
    name: "stagehand_list_emojis",
    description: "List guild custom emojis for pickers (roles, forms, mailboxes, etc.).",
    inputSchema: { type: "object", properties: { ...guildIdProp } },
  },
  {
    name: "stagehand_guild_update",
    description:
      "Write one StageHand guild config section via POST /config/guild-update (roles, dice, tickets, sceneSetup, infoDisplay, threadKeepForums, botCustomization, verification, ifttt, customCommands, calendarSetup, ticker, checklists, quests, reputation, challenges, serverLogging, dashboardAccess, dicePresets, diceSets, dicePostAutomation). Read surface first and reuse existing rows; set merge_from_surface true for safe merges. For dicePresets, do not create a hyper-specific one-off when a matching guild/character-sheet preset already exists. Prefer dedicated flow/form/mailbox/index/lore tools when available. Ask user for any missing channel/role ids or images.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        ...actorIdProp,
        section: { type: "string", enum: [...GUILD_UPDATE_SECTIONS] },
        guild_payload: { type: "object", description: "Section payload object for this guild" },
        merge_from_surface: {
          type: "boolean",
          description: "Shallow-merge onto current surface section when present",
        },
      },
      required: ["section", "guild_payload"],
    },
  },
  {
    name: "stagehand_upload_asset",
    description:
      "Upload an image for StageHand. kind: scene_image|dice_face|mailbox_header|ifttt_static|index_thumb|lore_banner. If the user wants custom art but gave no file, ASK for image_path or image_base64 first.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        kind: {
          type: "string",
          enum: [
            "scene_image",
            "dice_face",
            "mailbox_header",
            "ifttt_static",
            "index_thumb",
            "lore_banner",
          ],
        },
        slot: {
          type: "string",
          description:
            "For scene_image: end_image, current_day_image, preset, bot_avatar, bot_banner, ticker_banner, ticker_webhook_avatar, …",
        },
        preset_name: { type: "string" },
        forum_id: { type: "string" },
        panel_key: { type: "string" },
        channel_id: { type: "string" },
        set_name: { type: "string" },
        die_type: { type: "string" },
        face: { type: "string" },
        image_path: { type: "string" },
        image_base64: { type: "string" },
        filename: { type: "string" },
      },
      required: ["kind"],
    },
  },

  // Indexes
  {
    name: "stagehand_index_upsert",
    description:
      "Create/update a StageHand forum index. Needs real forum_id. Optional thumb via upload first. Set index_data.pin_thread (default true) to pin the index post to the top of the forum. Optional index_data.container_layout turns on the browse card (group dropdown, pages, search).",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        ...actorIdProp,
        index_data: { type: "object" },
      },
      required: ["index_data"],
    },
  },
  {
    name: "stagehand_index_upload_thumb",
    description: "Upload index thumbnail (legacy). Prefer stagehand_upload_asset kind=index_thumb.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        forum_id: { type: "string" },
        image_path: { type: "string" },
        image_base64: { type: "string" },
        filename: { type: "string" },
      },
      required: ["forum_id"],
    },
  },
  {
    name: "stagehand_index_refresh_all",
    description: "Rebuild every configured forum index message in the guild.",
    inputSchema: { type: "object", properties: { ...guildIdProp, ...actorIdProp } },
  },
  {
    name: "stagehand_index_delete",
    description: "Remove index config (does not delete the Discord forum).",
    inputSchema: {
      type: "object",
      properties: { ...guildIdProp, ...actorIdProp, forum_id: { type: "string" } },
      required: ["forum_id"],
    },
  },

  // Lore
  {
    name: "stagehand_lore_panel_upsert",
    description:
      "Create/update lore panel by display name (panel_data.name). First Discord publish may still need /lore panel once. Flow copies use Flow Builder action lore_panel_post. Ask for banner image if user wants art. Never ask users for panel ids — use _key from surface or generate one. " +
      "Layout extras (all optional, additive): layout_sequence is an ordered list of {type: banner|block|media|button_row|separator, slot}. " +
      "COLLAPSIBLE GROUP = a layout_sequence entry {type:'collapsible', slot:N (unique), label, description?, expanded?, children:[{type: block|media|button_row|separator, slot}]} that wraps existing items in one collapsible (max 10 children, no nesting, no banner; each item belongs to one group; children disappear from the main stream; the entry's position is where the group shows). " +
      "Block-level collapsible: block_type:'collapsible' with items:[{label, description?, expanded?, blocks:[text blocks]}]. " +
      "Text block extras: accessory_thumbnail_size (large_responsive|large|medium_responsive|medium|small), accessory_kind:'overflow' + accessory_menu_id with top-level overflow_menus:{<id>:{groups:[{label?, actions:[button defs]}]}} (max 8 actions). " +
      "Button defs accept id, lock ({roles:[roleId...], deny_message?} or {staff:true}), emoji, style, description. " +
      "Always call stagehand_lore validate-layout (loreValidateLayout) after structural edits: 40 components / 4000 text chars per message; collapsibles flatten on bots without collapsible support.",
    inputSchema: {
      type: "object",
      properties: { ...guildIdProp, ...actorIdProp, panel_data: { type: "object" } },
      required: ["panel_data"],
    },
  },
  {
    name: "stagehand_lore_panel_upload_banner",
    description: "Upload lore banner (legacy). Prefer stagehand_upload_asset kind=lore_banner.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        panel_key: { type: "string" },
        image_path: { type: "string" },
        image_base64: { type: "string" },
        filename: { type: "string" },
      },
      required: ["panel_key"],
    },
  },
  {
    name: "stagehand_lore_panel_delete",
    description: "Delete lore panel config (does not delete Discord messages).",
    inputSchema: {
      type: "object",
      properties: { ...guildIdProp, ...actorIdProp, panel_key: { type: "string" } },
      required: ["panel_key"],
    },
  },
  {
    name: "stagehand_lore_snippet_upsert",
    description: "Create/update lore snippet library entry (JSON only).",
    inputSchema: {
      type: "object",
      properties: { ...guildIdProp, ...actorIdProp, snippet_data: { type: "object" } },
      required: ["snippet_data"],
    },
  },

  // Flows
  {
    name: "stagehand_flows_list",
    description: "List Flow Builder flows.",
    inputSchema: { type: "object", properties: { ...guildIdProp } },
  },
  {
    name: "stagehand_flow_get",
    description: "Get one Flow Builder flow (nodes + edges).",
    inputSchema: {
      type: "object",
      properties: { ...guildIdProp, flow_id: { type: "string" } },
      required: ["flow_id"],
    },
  },
  {
    name: "stagehand_flow_upsert",
    description:
      "Create/update a Flow Builder flow that coordinates native engines. Use node catalog first. Do not reimplement Claims, Trackers, Dice, Forms, or living cards in Flow Store. For welcome/accept: custom_slash_command + slash_options → roles → lore_panel_post (resolve panel by name from surface). Player muse choice uses slash option type muse or a native picker.",
    inputSchema: {
      type: "object",
      properties: { ...guildIdProp, ...actorIdProp, flow: { type: "object" } },
      required: ["flow"],
    },
  },
  {
    name: "stagehand_flow_delete",
    description: "Delete a Flow Builder flow.",
    inputSchema: {
      type: "object",
      properties: { ...guildIdProp, ...actorIdProp, flow_id: { type: "string" } },
      required: ["flow_id"],
    },
  },
  {
    name: "stagehand_flow_node_catalog",
    description:
      "List Flow Builder node types before designing a flow (live from StageHand; local fallback if bot/CP is down). Includes native muse pickers, claim/tracker nodes, lore_panel_post, lore_carousel_post, slash_options, value_equals, member_has_role. Prefer those engine nodes over store_set workarounds.",
    inputSchema: {
      type: "object",
      properties: {
        kind: { type: "string", enum: ["event", "condition", "action"] },
      },
    },
  },

  // Forms
  {
    name: "stagehand_form_upsert",
    description:
      "Create/update a StageHand form workflow. Ask for fields, button labels, and button_channel_id. Then post panel. " +
      "Modal step field types: short | paragraph | number | radio_group | checkbox_group | select | file | color. " +
      "select = Discord String Select dropdown ({key, label, type:'select', placeholder?, description?, required?, min_values?, max_values?, default?, options:[{label, value, description?, emoji?, default?}]}), 1–25 options. Single-select answers are ordinary strings such as {neighborhood}; max_values > 1 stores a list like checkbox groups. Invalid dropdown config is rejected and is not rendered as a text box. " +
      "color = a color picker ({key, label, type:'color', required?, default?:'#RRGGBB'}); the answer is saved and exposed as '#RRGGBB' (older bots fall back to a hex text box). A modal step holds at most 5 fields. " +
      "destination.review_extras (true | {sections?: boolean, label?: string, expanded?: boolean}) with staff_thread_review: staff review message becomes a card — same Accept/Reject/Open ticket buttons, answers in collapsibles per output section. Omit = classic message. " +
      "destination.accept_reason and destination.reject_reason: required | optional | disabled (default required). Disabled skips the reason modal; optional allows an empty reason. Applies to thread Accept/Reject and form review ticket Approve/Reject.",
    inputSchema: {
      type: "object",
      properties: { ...guildIdProp, ...actorIdProp, form: { type: "object" } },
      required: ["form"],
    },
  },
  {
    name: "stagehand_form_delete",
    description: "Delete a form workflow.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        ...actorIdProp,
        form_id: { type: "string" },
        workflow_id: { type: "string" },
      },
    },
  },
  {
    name: "stagehand_forms_post_panel",
    description: "Post/refresh the Discord button panel for a form (needs buttons + button_channel_id).",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        ...actorIdProp,
        workflow_id: { type: "string" },
        form_id: { type: "string" },
      },
    },
  },
  {
    name: "stagehand_form_export",
    description: "Export forms for the guild.",
    inputSchema: { type: "object", properties: { ...guildIdProp } },
  },
  {
    name: "stagehand_form_import",
    description: "Import forms payload into the guild.",
    inputSchema: {
      type: "object",
      properties: { ...guildIdProp, ...actorIdProp, payload: {} },
      required: ["payload"],
    },
  },

  // Mailboxes
  {
    name: "stagehand_mailbox_upsert",
    description:
      "Create/update mailbox index for a channel. Ask for channel_id and optional header image.",
    inputSchema: {
      type: "object",
      properties: { ...guildIdProp, ...actorIdProp, index_data: { type: "object" } },
      required: ["index_data"],
    },
  },
  {
    name: "stagehand_mailbox_delete",
    description: "Delete mailbox index config for a channel.",
    inputSchema: {
      type: "object",
      properties: { ...guildIdProp, ...actorIdProp, channel_id: { type: "string" } },
      required: ["channel_id"],
    },
  },
  {
    name: "stagehand_mailbox_refresh",
    description: "Refresh mailbox Discord index message.",
    inputSchema: {
      type: "object",
      properties: { ...guildIdProp, ...actorIdProp, channel_id: { type: "string" } },
      required: ["channel_id"],
    },
  },
  {
    name: "stagehand_mailbox_opener_presets",
    description: "Update mailbox thread opener presets for the guild.",
    inputSchema: {
      type: "object",
      properties: { ...guildIdProp, ...actorIdProp, presets: {} },
      required: ["presets"],
    },
  },

  // Roles
  {
    name: "stagehand_roles_sync",
    description:
      "Sync StageHand role lists to Discord roles. Save roles config via guild_update first. Ask for list contents/colors if missing.",
    inputSchema: {
      type: "object",
      properties: { ...guildIdProp, ...actorIdProp, list_key: { type: "string" } },
    },
  },
  {
    name: "stagehand_roles_post_panel",
    description: "Post/refresh a roles picker panel message. Needs panel_key and panel channel in roles config.",
    inputSchema: {
      type: "object",
      properties: { ...guildIdProp, ...actorIdProp, panel_key: { type: "string" } },
      required: ["panel_key"],
    },
  },

  // Challenges / IFTTT / live
  {
    name: "stagehand_challenges_export",
    description: "Export dice challenges config.",
    inputSchema: { type: "object", properties: { ...guildIdProp } },
  },
  {
    name: "stagehand_challenges_import",
    description: "Import dice challenges config.",
    inputSchema: {
      type: "object",
      properties: { ...guildIdProp, ...actorIdProp, payload: { type: "object" }, data: {} },
    },
  },
  {
    name: "stagehand_challenges_copy",
    description: "Copy challenges from another guild you can manage.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        ...actorIdProp,
        source_guild_id: { type: "string" },
      },
      required: ["source_guild_id"],
    },
  },
  {
    name: "stagehand_challenges_post_finish",
    description: "Post challenges finish button to a channel. Ask for channel_id if missing.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        ...actorIdProp,
        channel_id: { type: "string" },
        payload: { type: "object" },
      },
    },
  },
  {
    name: "stagehand_ifttt_pending_list",
    description: "List pending classic IFTTT / Rules & Watchers reminders.",
    inputSchema: { type: "object", properties: { ...guildIdProp } },
  },
  {
    name: "stagehand_ifttt_pending_cancel",
    description: "Cancel a pending IFTTT reminder by id.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        ...actorIdProp,
        reminder_id: { type: "string" },
        id: { type: "string" },
      },
    },
  },
  {
    name: "stagehand_dice_presets_live",
    description:
      "Live dice presets from the StageHand bot. Call this (and stagehand_get_surface) before creating or posting dice presets. Reuse a matching guild preset — character sheets / muse cards copy these — instead of minting a one-off. Button formats: embed|medium|simple|custom — for custom layouts use stagehand_dice action=result_embed.",
    inputSchema: { type: "object", properties: { ...guildIdProp } },
  },
  {
    name: "stagehand_dice_presets_post",
    description:
      "Post an existing saved dice preset to a Discord channel or thread. Read live/surface presets first and reuse a match. Ask for channel_id (use stagehand_list_channels) and preset_name. Create a new preset only if the user asked for one and nothing existing fits.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        ...actorIdProp,
        preset_name: { type: "string", description: "Saved dice preset name/key" },
        channel_id: {
          type: "string",
          description: "Text channel or thread snowflake to post buttons in",
        },
        dice_set: {
          type: "string",
          description: "Optional dice set override (defaults to the preset's dice_set)",
        },
        modifiers: {
          type: "object",
          additionalProperties: { type: ["number", "string"] },
          description:
            "Per-post modifiers keyed by button label, e.g. {\"Strength\": 3, \"Magic\": \"+4\", \"Fate\": \"1d4\"}. Unnamed buttons keep the preset's value.",
        },
        label_prefix: { type: "string", description: "Prepended to every button label (e.g. character name)" },
        bind_results_to_target: {
          type: "boolean",
          description: "When posting in a thread, keep roll results in that thread",
        },
      },
      required: ["preset_name", "channel_id"],
    },
  },
  {
    name: "stagehand_dice_posted_list",
    description:
      "List dice-button messages StageHand has posted (newest first) with message_id, channel_id, preset, and each button's current label and modifier. Filter by channel_id (thread id works) or preset_name.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        channel_id: { type: "string", description: "Channel or thread snowflake" },
        preset_name: { type: "string" },
      },
    },
  },
  {
    name: "stagehand_dice_posted_edit",
    description:
      "Change modifiers on an already-posted dice-button message in place. modifiers is keyed by button label; buttons not named keep their current modifier. Use stagehand_dice_posted_list to find message_id. Optional label_prefix (\"\" removes it).",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        ...actorIdProp,
        message_id: { type: "string", description: "Posted dice message snowflake" },
        modifiers: {
          type: "object",
          additionalProperties: { type: ["number", "string"] },
          description: "Button label → modifier, e.g. {\"Strength\": 3, \"Influence\": 0}",
        },
        label_prefix: { type: "string" },
      },
      required: ["message_id"],
    },
  },
  {
    name: "stagehand_muse_link_get",
    description:
      "Read one muse's per-server link: bound dice preset (dicePresetId) and per-button modifier overrides (modifiers, positional by preset button). Returns link: null when none exists.",
    inputSchema: {
      type: "object",
      properties: { ...guildIdProp, muse_id: { type: "string", description: "Muse id (muse_id, not display name)" } },
      required: ["muse_id"],
    },
  },
  {
    name: "stagehand_muse_link_set",
    description:
      "Set one muse's per-server dice overrides. modifiers is positional: index N overrides the bound preset's button N (null or \"\" keeps the preset's value; send [] to clear all overrides). Sending modifiers replaces the whole list, so read stagehand_muse_link_get first and send the full array. Fields not sent are kept.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        muse_id: { type: "string", description: "Muse id (muse_id, not display name)" },
        modifiers: {
          type: "array",
          maxItems: 25,
          items: { type: ["number", "string", "null"] },
          description: "Per-button modifier overrides, e.g. [4, null, \"+2\"]",
        },
        dice_preset_id: { type: "string", description: "Guild dice preset this muse binds to" },
        thread_id: { type: "string" },
        attributes: {
          type: "array",
          maxItems: 8,
          items: {
            type: "object",
            properties: { name: { type: "string" }, value: { type: "string" } },
            required: ["name"],
          },
        },
        merge: { type: "boolean", description: "Default true: keep fields not sent." },
      },
      required: ["muse_id"],
    },
  },
  {
    name: "stagehand_calendar_live",
    description: "Live calendar preview from the StageHand bot.",
    inputSchema: { type: "object", properties: { ...guildIdProp } },
  },
  {
    name: "stagehand_reputation_live",
    description: "Live reputation data (optional muse_id).",
    inputSchema: {
      type: "object",
      properties: { ...guildIdProp, muse_id: { type: "string" } },
    },
  },
  {
    name: "stagehand_list_claims",
    description:
      "List Flow Builder claim pools for a guild (phone, locker, badge, social, …) with claimCount, pool settings (single vs multiple), and claim rows (claimId, subject, value, label). Optional pool filter.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        pool: {
          type: "string",
          description: "Optional pool name filter (e.g. phone)",
        },
        include_claims: {
          type: "boolean",
          description: "Include claim rows (default true). Set false for pool names only.",
        },
      },
    },
  },
  {
    name: "stagehand_lookup_claim",
    description:
      "Look up one claim in a pool by muse id, label, or value fragment (e.g. pool=phone, query=Luné). Prefer muse_id when known; display-name query is fallback only. Returns claimId when present.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        pool: { type: "string", description: "Pool name (required)" },
        query: {
          type: "string",
          description: "Muse name, label, or value to search",
        },
      },
      required: ["pool", "query"],
    },
  },
  {
    name: "stagehand_muse_claims",
    description:
      "List claim-pool values held by one muse id (optional comma-separated pools filter). Multi-claim pools return the first claim per pool for this helper.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        muse_id: { type: "string", description: "Muse snowflake / id" },
        pools: {
          type: "string",
          description: "Optional comma-separated pool names",
        },
      },
      required: ["muse_id"],
    },
  },
  {
    name: "stagehand_claims_assign",
    description:
      "Assign a claim value to a muse/subject in a pool (does not overwrite an existing single claim — use stagehand_claims_upsert for backfill). Honors pool settings. Returns state (new|kept|taken|full) and claimId.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        pool: { type: "string" },
        subject: { type: "string", description: "Muse id or id:<museId>" },
        value: { type: "string" },
        label: { type: "string" },
        owner_id: { type: "string" },
        fields: {
          type: "object",
          description: "Extra claim columns as string map, e.g. { Visibility: Public }",
        },
      },
      required: ["pool", "subject", "value"],
    },
  },
  {
    name: "stagehand_claims_upsert",
    description:
      "Create or update claims for backfill. Prefer claims[] batches of ≤25 (server rejects larger). Pass claim_id to update that exact multi-claim row; a missing claim_id fails and does not create a claim. Unlike assign, updates an existing single-pool claim in place. Enforces ~2s between upsert calls; directories refresh once per changed pool with a pause. States: new|updated|kept|taken|full|forbidden|missing_claim.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        claims: {
          type: "array",
          description: "Batch of claim rows (max 25). Prefer this for backfill.",
          items: {
            type: "object",
            properties: {
              pool: { type: "string" },
              subject: { type: "string" },
              value: { type: "string" },
              label: { type: "string" },
              owner_id: { type: "string" },
              claim_id: { type: "string" },
              claimId: { type: "string" },
              fields: { type: "object" },
            },
            required: ["pool"],
          },
        },
        pool: { type: "string", description: "Single-claim shorthand when claims[] omitted" },
        subject: { type: "string" },
        value: { type: "string" },
        label: { type: "string" },
        owner_id: { type: "string" },
        claim_id: { type: "string" },
        claimId: { type: "string" },
        fields: { type: "object" },
        refresh_directories: {
          type: "boolean",
          description: "Refresh living directories after changes (default true)",
        },
      },
    },
  },
  {
    name: "stagehand_claims_release",
    description:
      "Release a claim. For multi-claim pools pass value and/or claim_id (subject alone is ambiguous).",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        pool: { type: "string" },
        subject: { type: "string" },
        value: { type: "string" },
        claim_id: { type: "string" },
      },
      required: ["pool"],
    },
  },
  {
    name: "stagehand_claims_purge",
    description:
      "Preview or release claims whose owners left the server (same as /ifttt purge-claims). confirm=false dry-run; confirm=true releases.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        pool: { type: "string" },
        confirm: { type: "boolean" },
      },
    },
  },
  {
    name: "stagehand_claims_post",
    description:
      "Preview or post saved claims into linked muse threads (same as /ifttt post-claims). confirm=false dry-run.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        pool: { type: "string" },
        message: {
          type: "string",
          description: "Template with {claim_value} / {claim_label}",
        },
        confirm: { type: "boolean" },
      },
    },
  },
  {
    name: "stagehand_claims_pool_settings",
    description:
      "Get or patch Claims V2 pool settings (claimsPerSubject single|multiple, maxClaimsPerSubject, uniqueValues, caseSensitiveValues, subjectType, allowClaimEditing, allowClaimRelease). Omit settings to GET; pass settings object to PATCH. Configure before building multi-claim social flows.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        pool: { type: "string" },
        settings: {
          type: "object",
          description: "When present, PATCH these settings onto the pool",
        },
      },
      required: ["pool"],
    },
  },
  {
    name: "stagehand_birthdays_list",
    description: "List birthdays (live bot API).",
    inputSchema: { type: "object", properties: { ...guildIdProp } },
  },
  {
    name: "stagehand_birthday_create",
    description: "Create a birthday entry. Ask for date and target user/muse fields the bot expects.",
    inputSchema: {
      type: "object",
      properties: { ...guildIdProp, payload: { type: "object" } },
      required: ["payload"],
    },
  },
  {
    name: "stagehand_birthday_patch",
    description: "Update a birthday entry.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        birthday_id: { type: "string" },
        payload: { type: "object" },
      },
      required: ["birthday_id", "payload"],
    },
  },
  {
    name: "stagehand_birthday_delete",
    description: "Delete a birthday entry.",
    inputSchema: {
      type: "object",
      properties: { ...guildIdProp, birthday_id: { type: "string" } },
      required: ["birthday_id"],
    },
  },
  {
    name: "stagehand_birthday_settings",
    description: "Patch birthday announce settings for the guild. Ask for announce channel if needed.",
    inputSchema: {
      type: "object",
      properties: { ...guildIdProp, payload: { type: "object" } },
      required: ["payload"],
    },
  },

  // Index extras
  {
    name: "stagehand_group_index_upsert",
    description:
      "Create/update a group index (multi-forum → one text channel or forum). index_data needs target_channel_id, group_index_name, source_forum_ids. Optional: preferred_tags, exclude_tags, single_thread, pin_thread (default true when target is a forum).",
    inputSchema: {
      type: "object",
      properties: { ...guildIdProp, ...actorIdProp, index_data: { type: "object" } },
      required: ["index_data"],
    },
  },
  {
    name: "stagehand_group_index_delete",
    description: "Delete a group index by target_channel_id.",
    inputSchema: {
      type: "object",
      properties: { ...guildIdProp, ...actorIdProp, target_channel_id: { type: "string" } },
      required: ["target_channel_id"],
    },
  },
  {
    name: "stagehand_layered_index_upsert",
    description:
      "Create/update a layered index (main/role/sub tag layers across forums → one target). index_data needs target_channel_id, layered_index_name, source_forum_ids, main_tags, preferred_tags, sub_tags. Optional: pin_thread (default true when target is a forum).",
    inputSchema: {
      type: "object",
      properties: { ...guildIdProp, ...actorIdProp, index_data: { type: "object" } },
      required: ["index_data"],
    },
  },
  {
    name: "stagehand_layered_index_delete",
    description: "Delete a layered index by target_channel_id.",
    inputSchema: {
      type: "object",
      properties: { ...guildIdProp, ...actorIdProp, target_channel_id: { type: "string" } },
      required: ["target_channel_id"],
    },
  },
  {
    name: "stagehand_index_materialize_thumbs",
    description: "Repair/link index thumbnail files (optional dry_run).",
    inputSchema: {
      type: "object",
      properties: { ...guildIdProp, ...actorIdProp, dry_run: { type: "boolean" } },
    },
  },

  // Lore extras
  {
    name: "stagehand_lore_snippet_delete",
    description: "Delete a lore snippet by id.",
    inputSchema: {
      type: "object",
      properties: { ...guildIdProp, ...actorIdProp, snippet_id: { type: "string" } },
      required: ["snippet_id"],
    },
  },
  {
    name: "stagehand_lore_export",
    description: "Export lore panels/selectors/snippets/carousels for the guild.",
    inputSchema: { type: "object", properties: { ...guildIdProp } },
  },
  {
    name: "stagehand_lore_import",
    description: "Import a lore export payload into the guild.",
    inputSchema: {
      type: "object",
      properties: { ...guildIdProp, ...actorIdProp, payload: { type: "object" } },
      required: ["payload"],
    },
  },
  {
    name: "stagehand_lore_selector_upsert",
    description: "Create/update a lore carousel selector. Ask for channel_id.",
    inputSchema: {
      type: "object",
      properties: { ...guildIdProp, ...actorIdProp, selector_data: { type: "object" } },
      required: ["selector_data"],
    },
  },
  {
    name: "stagehand_lore_selector_delete",
    description: "Delete a lore selector by key.",
    inputSchema: {
      type: "object",
      properties: { ...guildIdProp, ...actorIdProp, selector_key: { type: "string" } },
      required: ["selector_key"],
    },
  },
  {
    name: "stagehand_lore_carousel_upsert",
    description:
      "Create/update a lore carousel. Optional accessory_buttons (url/snippet/carousel/dice/flow/form/scene) like lore panels. Flow copies use action lore_carousel_post with track_post true. Resolve by title — never ask users for carousel ids.",
    inputSchema: {
      type: "object",
      properties: { ...guildIdProp, ...actorIdProp, carousel_data: { type: "object" } },
      required: ["carousel_data"],
    },
  },
  {
    name: "stagehand_lore_carousel_delete",
    description: "Delete a lore carousel by key.",
    inputSchema: {
      type: "object",
      properties: { ...guildIdProp, ...actorIdProp, carousel_key: { type: "string" } },
      required: ["carousel_key"],
    },
  },
  {
    name: "stagehand_lore_validate_layout",
    description: "Validate a lore panel layout object before saving.",
    inputSchema: {
      type: "object",
      properties: { ...guildIdProp, panel: { type: "object" } },
      required: ["panel"],
    },
  },

  // Side-effect actions
  {
    name: "stagehand_verification_post_honeypot",
    description: "Post/refresh verification honeypot bait (needs honeypot enabled + channel in config).",
    inputSchema: { type: "object", properties: { ...guildIdProp, ...actorIdProp } },
  },
  {
    name: "stagehand_ticker_test_post",
    description: "Post one ticker test line (does not advance rotation). Ask for feed_id if not main.",
    inputSchema: {
      type: "object",
      properties: { ...guildIdProp, ...actorIdProp, feed_id: { type: "string" } },
    },
  },
  {
    name: "stagehand_dice_images_list",
    description: "List uploaded dice face images for a set/die_type.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        set_name: { type: "string" },
        die_type: { type: "string" },
      },
      required: ["set_name", "die_type"],
    },
  },
  {
    name: "stagehand_dice_images_delete",
    description: "Delete one dice face image.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        set_name: { type: "string" },
        die_type: { type: "string" },
        face: { type: "string" },
      },
      required: ["set_name", "die_type", "face"],
    },
  },
  {
    name: "stagehand_scene_image_delete",
    description: "Delete a scene/index/bot/ticker image by slot (+ preset_name/url as needed).",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        slot: { type: "string" },
        preset_name: { type: "string" },
        url: { type: "string" },
      },
      required: ["slot"],
    },
  },
  {
    name: "stagehand_emoji_stats",
    description: "Guild emoji usage stats StageHand has recorded.",
    inputSchema: { type: "object", properties: { ...guildIdProp } },
  },
  {
    name: "stagehand_emojis_delete",
    description:
      "Delete Discord server emoji ids via StageHand (Manage Expressions). Confirm with the user — this is a Discord deletion, not just StageHand config.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        emoji_ids: { type: "array", items: { type: "string" } },
      },
      required: ["emoji_ids"],
    },
  },

  // MIA & Hiatus
  {
    name: "stagehand_mia_hiatus_surface",
    description: "Read MIA & Hiatus surface for the guild.",
    inputSchema: { type: "object", properties: { ...guildIdProp } },
  },
  {
    name: "stagehand_mia_hiatus_migration_mode",
    description: "Set MIA/Hiatus migration mode.",
    inputSchema: {
      type: "object",
      properties: { ...guildIdProp, ...actorIdProp, mode: {} },
      required: ["mode"],
    },
  },
  {
    name: "stagehand_mia_hiatus_mia_enabled",
    description: "Enable/disable MIA tracking.",
    inputSchema: {
      type: "object",
      properties: { ...guildIdProp, ...actorIdProp, enabled: { type: "boolean" } },
      required: ["enabled"],
    },
  },
  {
    name: "stagehand_mia_hiatus_hiatus_upsert",
    description: "Create/update a hiatus entry. Ask for player_name, dates, character as needed.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        ...actorIdProp,
        user_id: { type: "string" },
        player_name: { type: "string" },
        character: { type: "string" },
        kind: { type: "string" },
        start: { type: "string" },
        end: { type: "string" },
        indefinite: { type: "boolean" },
        notes: { type: "string" },
      },
    },
  },
  {
    name: "stagehand_mia_hiatus_hiatus_end",
    description: "End hiatus for a player_name.",
    inputSchema: {
      type: "object",
      properties: { ...guildIdProp, ...actorIdProp, player_name: { type: "string" } },
      required: ["player_name"],
    },
  },
  {
    name: "stagehand_mia_hiatus_mia_clear",
    description: "Clear MIA mark for a player_name.",
    inputSchema: {
      type: "object",
      properties: { ...guildIdProp, ...actorIdProp, player_name: { type: "string" } },
      required: ["player_name"],
    },
  },
  {
    name: "stagehand_mia_hiatus_mia_mark",
    description: "Mark a player_name as MIA.",
    inputSchema: {
      type: "object",
      properties: { ...guildIdProp, ...actorIdProp, player_name: { type: "string" } },
      required: ["player_name"],
    },
  },
  {
    name: "stagehand_mia_hiatus_policy_update",
    description: "Patch MIA/Hiatus policy object.",
    inputSchema: {
      type: "object",
      properties: { ...guildIdProp, ...actorIdProp, patch: { type: "object" } },
      required: ["patch"],
    },
  },
  {
    name: "stagehand_mia_hiatus_activity_touch",
    description: "Staff activity check-in for a user_id (clears MIA when policy allows).",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        ...actorIdProp,
        user_id: { type: "string" },
        player_name: { type: "string" },
        channel_id: { type: "string" },
      },
      required: ["user_id"],
    },
  },
  {
    name: "stagehand_mia_hiatus_events",
    description: "List MIA/Hiatus events.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        user_id: { type: "string" },
        player_name: { type: "string" },
        limit: { type: "number" },
      },
    },
  },
  {
    name: "stagehand_mia_hiatus_submit_config",
    description: "Configure hiatus submit mode / template channel / markdown.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        ...actorIdProp,
        mode: { type: "string" },
        date_order: { type: "string" },
        template_channel_id: {},
        channel_template_markdown: { type: "string" },
      },
    },
  },
  {
    name: "stagehand_mia_hiatus_post_staff_template",
    description: "Post the hiatus staff template to a channel. Ask for channel_id.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        ...actorIdProp,
        channel_id: { type: "string" },
      },
      required: ["channel_id"],
    },
  },

  // Discord guild ops (via StageHand bot; user key needs Manage Server)
  {
    name: "stagehand_discord_bot_capabilities",
    description:
      "Check which Discord permissions StageHand currently has on a guild (Manage Channels/Roles/Messages/Webhooks, etc.). Call before mutations when unsure.",
    inputSchema: { type: "object", properties: { ...guildIdProp } },
  },
  {
    name: "stagehand_discord_create_category",
    description: "Create a Discord category. Requires StageHand Manage Channels.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        name: { type: "string" },
        position: { type: "number" },
        reason: { type: "string" },
      },
      required: ["name"],
    },
  },
  {
    name: "stagehand_discord_edit_category",
    description: "Edit a Discord category name/position.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        category_id: { type: "string" },
        name: { type: "string" },
        position: { type: "number" },
        reason: { type: "string" },
      },
      required: ["category_id"],
    },
  },
  {
    name: "stagehand_discord_delete_category",
    description: "Delete a Discord category. Confirm with the user first.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        category_id: { type: "string" },
        reason: { type: "string" },
      },
      required: ["category_id"],
    },
  },
  {
    name: "stagehand_discord_get_channel",
    description:
      "Get one Discord channel with position, parentId, and permission overwrites (allowNames/denyNames). Use before copying overrides with stagehand_discord_set_channel_permissions.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        channel_id: { type: "string" },
      },
      required: ["channel_id"],
    },
  },
  {
    name: "stagehand_discord_create_text_channel",
    description: "Create a Discord text channel (optional topic + parent category).",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        name: { type: "string" },
        channel_name: { type: "string" },
        topic: { type: "string" },
        category_id: { type: "string" },
        reason: { type: "string" },
      },
    },
  },
  {
    name: "stagehand_discord_create_forum_channel",
    description: "Create a Discord forum channel.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        name: { type: "string" },
        topic: { type: "string" },
        category_id: { type: "string" },
        reason: { type: "string" },
      },
      required: ["name"],
    },
  },
  {
    name: "stagehand_discord_create_voice_channel",
    description: "Create a Discord voice channel.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        name: { type: "string" },
        channel_name: { type: "string" },
        category_id: { type: "string" },
        user_limit: { type: "number" },
        reason: { type: "string" },
      },
    },
  },
  {
    name: "stagehand_discord_edit_channel",
    description:
      "Edit a Discord channel name, topic, parent category, position, or forum default auto-archive (hide after inactivity). default_auto_archive_duration minutes: 60, 1440, 4320, or 10080.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        channel_id: { type: "string" },
        name: { type: "string" },
        topic: { type: "string" },
        parent_id: { type: "string" },
        position: { type: "number" },
        default_auto_archive_duration: {
          type: "number",
          description: "Forum/text default auto-archive in minutes: 60 (1h), 1440 (1d), 4320 (3d), or 10080 (7d).",
          enum: [60, 1440, 4320, 10080],
        },
        reason: { type: "string" },
      },
      required: ["channel_id"],
    },
  },
  {
    name: "stagehand_discord_delete_channel",
    description: "Delete a Discord channel. Confirm with the user first.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        channel_id: { type: "string" },
        reason: { type: "string" },
      },
      required: ["channel_id"],
    },
  },
  {
    name: "stagehand_discord_set_channel_permissions",
    description:
      "Set permission overwrites for a role or member on a channel/category. allow/deny are Discord.js flag names (e.g. ViewChannel, SendMessages).",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        channel_id: { type: "string" },
        target_id: { type: "string" },
        role_id: { type: "string" },
        allow: { type: "array", items: { type: "string" } },
        deny: { type: "array", items: { type: "string" } },
        reason: { type: "string" },
      },
      required: ["channel_id"],
    },
  },
  {
    name: "stagehand_discord_remove_channel_permissions",
    description: "Remove all permission overwrites for a role/member on a channel.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        channel_id: { type: "string" },
        target_id: { type: "string" },
        role_id: { type: "string" },
        reason: { type: "string" },
      },
      required: ["channel_id"],
    },
  },
  {
    name: "stagehand_discord_list_roles",
    description: "List Discord roles for a guild (id, name, color, position, flags).",
    inputSchema: { type: "object", properties: { ...guildIdProp } },
  },
  {
    name: "stagehand_discord_create_role",
    description: "Create a Discord role. permissions are flag names like ManageChannels.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        name: { type: "string" },
        color: { type: "string" },
        hoist: { type: "boolean" },
        mentionable: { type: "boolean" },
        permissions: { type: "array", items: { type: "string" } },
        reason: { type: "string" },
      },
      required: ["name"],
    },
  },
  {
    name: "stagehand_discord_edit_role",
    description: "Edit a Discord role.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        role_id: { type: "string" },
        name: { type: "string" },
        color: { type: "string" },
        hoist: { type: "boolean" },
        mentionable: { type: "boolean" },
        permissions: { type: "array", items: { type: "string" } },
        position: { type: "number" },
        reason: { type: "string" },
      },
      required: ["role_id"],
    },
  },
  {
    name: "stagehand_discord_delete_role",
    description: "Delete a Discord role. Confirm with the user first.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        role_id: { type: "string" },
        reason: { type: "string" },
      },
      required: ["role_id"],
    },
  },
  {
    name: "stagehand_discord_assign_role",
    description: "Assign a role to a guild member.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        user_id: { type: "string" },
        role_id: { type: "string" },
        reason: { type: "string" },
      },
      required: ["user_id", "role_id"],
    },
  },
  {
    name: "stagehand_discord_remove_role",
    description: "Remove a role from a guild member.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        user_id: { type: "string" },
        role_id: { type: "string" },
        reason: { type: "string" },
      },
      required: ["user_id", "role_id"],
    },
  },
  {
    name: "stagehand_discord_get_forum_channels",
    description: "List forum channels in a guild.",
    inputSchema: { type: "object", properties: { ...guildIdProp } },
  },
  {
    name: "stagehand_discord_create_thread",
    description:
      "Create a thread in a text or announcement channel. Pass message_id to attach it to an existing bot or webhook message (idempotent: returns the existing thread). Omit message_id for a standalone public or private thread. Not for forum posts.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        channel_id: { type: "string", description: "Parent text or announcement channel id." },
        name: { type: "string", description: "Thread name, 1-100 characters." },
        thread_name: { type: "string", description: "Alias for name." },
        message_id: {
          type: "string",
          description: "Optional source message id. When set, the thread is attached to that message.",
        },
        thread_type: { type: "string", enum: ["public", "private"], description: "Standalone only. Default public." },
        auto_archive_duration: {
          type: "number",
          description: "Hide after inactivity, in minutes: 60 (1h), 1440 (1d), 4320 (3d), or 10080 (7d).",
          enum: [60, 1440, 4320, 10080],
        },
        slowmode_seconds: { type: "number", description: "Optional 0-21600." },
        invitable: { type: "boolean", description: "Private standalone only. Default true." },
      },
      required: ["channel_id"],
    },
  },
  {
    name: "stagehand_discord_create_forum_post",
    description:
      "Create a forum post/thread with optional tags, pin, and auto_archive_duration (minutes: 60, 1440, 4320, 10080).",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        forum_channel_id: { type: "string" },
        title: { type: "string" },
        content: { type: "string" },
        tags: { type: "array", items: { type: "string" } },
        pinned: { type: "boolean" },
        auto_archive_duration: {
          type: "number",
          description: "Hide after inactivity, in minutes: 60 (1h), 1440 (1d), 4320 (3d), or 10080 (7d).",
          enum: [60, 1440, 4320, 10080],
        },
      },
      required: ["forum_channel_id", "title", "content"],
    },
  },
  {
    name: "stagehand_discord_get_forum_post",
    description:
      "Get a forum post/thread and recent messages (includes autoArchiveDuration).",
    inputSchema: {
      type: "object",
      properties: { ...guildIdProp, thread_id: { type: "string" } },
      required: ["thread_id"],
    },
  },
  {
    name: "stagehand_discord_list_forum_threads",
    description:
      "List threads in a forum channel (active + optional archived). Use with stagehand_discord_update_forum_post to mass-set auto_archive_duration.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        forum_channel_id: { type: "string" },
        include_archived: { type: "boolean" },
        limit: { type: "number" },
      },
      required: ["forum_channel_id"],
    },
  },
  {
    name: "stagehand_discord_reply_to_forum",
    description: "Reply in a forum post/thread.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        thread_id: { type: "string" },
        message: { type: "string" },
      },
      required: ["thread_id", "message"],
    },
  },
  {
    name: "stagehand_discord_update_forum_post",
    description:
      "Update forum post title, tags, archived/locked/pinned, or auto_archive_duration (hide after inactivity). For mass manage: list threads then call this per thread. Minutes: 60, 1440, 4320, or 10080.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        thread_id: { type: "string" },
        name: { type: "string" },
        tags: { type: "array", items: { type: "string" } },
        archived: { type: "boolean" },
        locked: { type: "boolean" },
        pinned: { type: "boolean" },
        auto_archive_duration: {
          type: "number",
          description: "Hide after inactivity, in minutes: 60 (1h), 1440 (1d), 4320 (3d), or 10080 (7d).",
          enum: [60, 1440, 4320, 10080],
        },
      },
      required: ["thread_id"],
    },
  },
  {
    name: "stagehand_discord_delete_forum_post",
    description: "Delete a forum post/thread. Confirm with the user first.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        thread_id: { type: "string" },
        reason: { type: "string" },
      },
      required: ["thread_id"],
    },
  },
  {
    name: "stagehand_discord_get_forum_tags",
    description: "List available tags on a forum channel.",
    inputSchema: {
      type: "object",
      properties: { ...guildIdProp, forum_channel_id: { type: "string" } },
      required: ["forum_channel_id"],
    },
  },
  {
    name: "stagehand_discord_set_forum_tags",
    description: "Replace available tags on a forum channel. Confirm with the user first.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        forum_channel_id: { type: "string" },
        tags: {
          type: "array",
          items: {
            type: "object",
            properties: {
              name: { type: "string" },
              emoji: { type: "string" },
              moderated: { type: "boolean" },
            },
            required: ["name"],
          },
        },
      },
      required: ["forum_channel_id", "tags"],
    },
  },
  {
    name: "stagehand_discord_send",
    description: "Send a message as StageHand in a text channel (optional reply).",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        channel_id: { type: "string" },
        message: { type: "string" },
        reply_to_message_id: { type: "string" },
      },
      required: ["channel_id", "message"],
    },
  },
  {
    name: "stagehand_discord_read_messages",
    description: "Read recent messages from a channel (before/after/around snowflakes).",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        channel_id: { type: "string" },
        limit: { type: "number" },
        before: { type: "string" },
        after: { type: "string" },
        around: { type: "string" },
      },
      required: ["channel_id"],
    },
  },
  {
    name: "stagehand_discord_edit_message",
    description:
      "Edit a message previously sent by StageHand. Do not use this to simulate a stateful Claims/Trackers/Flow card — refresh that card through the engine or Flow message_edit on the bound message.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        channel_id: { type: "string" },
        message_id: { type: "string" },
        content: { type: "string" },
      },
      required: ["channel_id", "message_id", "content"],
    },
  },
  {
    name: "stagehand_discord_delete_message",
    description: "Delete a message. Confirm with the user first.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        channel_id: { type: "string" },
        message_id: { type: "string" },
        reason: { type: "string" },
      },
      required: ["channel_id", "message_id"],
    },
  },
  {
    name: "stagehand_discord_add_reaction",
    description: "Add an emoji reaction to a message.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        channel_id: { type: "string" },
        message_id: { type: "string" },
        emoji: { type: "string" },
      },
      required: ["channel_id", "message_id", "emoji"],
    },
  },
  {
    name: "stagehand_discord_add_multiple_reactions",
    description: "Add multiple emoji reactions to a message.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        channel_id: { type: "string" },
        message_id: { type: "string" },
        emojis: { type: "array", items: { type: "string" } },
      },
      required: ["channel_id", "message_id", "emojis"],
    },
  },
  {
    name: "stagehand_discord_remove_reaction",
    description: "Remove a reaction (own if user_id omitted; others need Manage Messages).",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        channel_id: { type: "string" },
        message_id: { type: "string" },
        emoji: { type: "string" },
        user_id: { type: "string" },
      },
      required: ["channel_id", "message_id", "emoji"],
    },
  },
  {
    name: "stagehand_discord_get_reaction_users",
    description: "List users who reacted with a specific emoji.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        channel_id: { type: "string" },
        message_id: { type: "string" },
        emoji: { type: "string" },
        limit: { type: "number" },
      },
      required: ["channel_id", "message_id", "emoji"],
    },
  },
  {
    name: "stagehand_discord_pin_message",
    description: "Pin a message in a channel.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        channel_id: { type: "string" },
        message_id: { type: "string" },
        reason: { type: "string" },
      },
      required: ["channel_id", "message_id"],
    },
  },
  {
    name: "stagehand_discord_unpin_message",
    description: "Unpin a message.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        channel_id: { type: "string" },
        message_id: { type: "string" },
        reason: { type: "string" },
      },
      required: ["channel_id", "message_id"],
    },
  },
  {
    name: "stagehand_discord_list_pinned_messages",
    description: "List pinned messages in a channel.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        channel_id: { type: "string" },
        limit: { type: "number" },
      },
      required: ["channel_id"],
    },
  },
  {
    name: "stagehand_discord_list_members",
    description: "List guild members (paginated). Needs Server Members Intent on the bot.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        limit: { type: "number" },
        after: { type: "string" },
      },
    },
  },
  {
    name: "stagehand_discord_get_member",
    description: "Get one guild member by user id.",
    inputSchema: {
      type: "object",
      properties: { ...guildIdProp, user_id: { type: "string" } },
      required: ["user_id"],
    },
  },
  {
    name: "stagehand_discord_list_webhooks",
    description: "List incoming channel webhooks (publishing identities). Tokens are never returned.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        channel_id: { type: "string" },
      },
    },
  },
  {
    name: "stagehand_discord_create_webhook",
    description:
      "Create a channel webhook publishing identity. Returns id, name, and channel — never a token.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        channel_id: { type: "string" },
        name: { type: "string" },
        avatar: { type: "string" },
        reason: { type: "string" },
      },
      required: ["channel_id", "name"],
    },
  },
  {
    name: "stagehand_discord_edit_webhook",
    description: "Edit a webhook (name/avatar/channel).",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        webhook_id: { type: "string" },
        name: { type: "string" },
        avatar: { type: "string" },
        channel_id: { type: "string" },
        reason: { type: "string" },
      },
      required: ["webhook_id"],
    },
  },
  {
    name: "stagehand_discord_delete_webhook",
    description: "Delete a webhook. Confirm with the user first.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        webhook_id: { type: "string" },
        reason: { type: "string" },
      },
      required: ["webhook_id"],
    },
  },
  {
    name: "stagehand_discord_send_webhook_message",
    description:
      "Send via a webhook id. StageHand resolves the token. Prefer Flow channel_message delivery=webhook for publishing identities.",
    inputSchema: {
      type: "object",
      properties: {
        ...guildIdProp,
        webhook_id: { type: "string" },
        content: { type: "string" },
        username: { type: "string" },
        avatar_url: { type: "string" },
        thread_id: { type: "string" },
      },
      required: ["webhook_id", "content"],
    },
  },
];

export const toolList: Tool[] = annotateTools(_rawToolList);
