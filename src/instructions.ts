/**
 * MCP initialize.instructions — hosts inject this so agents plan before tools.
 * Keep compact: ChatGPT loads this plus every advertised tool schema.
 */
import { NATIVE_ENGINE_INSTRUCTION_LINES } from "./nativeEngines.js";

export const SERVER_INSTRUCTIONS = [
  "StageHand MCP configures StageHand where the user has Manage Server.",
  "Think StageHand 2.0: engines (Flows, Claims, Trackers, Recaps, Calendar, Panels, Indexes) glued by Flows. Play loops: Scenes, Dice, Reputation.",
  ...NATIVE_ENGINE_INSTRUCTION_LINES,
  "Tools are multiplexed. Pass action or op plus args. Do not invent unlisted tool names.",
  "Plan: stagehand_list_guilds → stagehand_catalog → stagehand_get_surface → reuse existing config.",
  "Browse recipes with stagehand_packs. Apply packs in the dashboard, then rebind channels/roles.",
  "Dice: stagehand_dice action=presets_live, then stagehand_muse_dice for character-sheet buttons. Per-post modifiers: presets_post with modifiers {label: value}; change an existing post with posted_list → posted_edit. Never mint a new preset just to change modifiers. Reuse a match. Create a new preset only when the user asked for a new reusable one.",
  "Dice custom result embeds: stagehand_dice action=result_embed before writing format=custom / result_embed templates.",
  "Flow cards (custom Components V2 posts — meters, stats, muse spotlight, buttons and menus that start Flows, show_if): stagehand_flows action=card before writing config.card.",
  "Custom publishing names: set channel_message delivery=webhook and webhook_id to a guild webhook id (or {setting_publishing_webhook}). List identities with stagehand_discord op=list_webhooks. Never store webhook URLs or tokens, and do not write an API-triggered Flow just to post as a webhook.",
  "Resolve channels with stagehand_list_channels. Ask for images before stagehand_upload_asset.",
  "Discord mutations: stagehand_discord op=capabilities first, then the matching op.",
].join("\n");
