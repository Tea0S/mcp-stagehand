/**
 * MCP initialize.instructions — hosts inject this so agents plan before tools.
 * Keep compact: ChatGPT loads this plus every advertised tool schema.
 */
export const SERVER_INSTRUCTIONS = [
  "StageHand MCP configures StageHand where the user has Manage Server.",
  "Think StageHand 2.0: engines (Flows, Claims, Trackers, Calendar, Panels, Indexes) glued by Flows. Play loops: Scenes, Dice, Reputation.",
  "Tools are multiplexed. Pass action or op plus args. Do not invent unlisted tool names.",
  "Plan: stagehand_list_guilds → stagehand_catalog → stagehand_get_surface → reuse existing config.",
  "Browse recipes with stagehand_packs. Apply packs in the dashboard, then rebind channels/roles.",
  "Dice: stagehand_dice action=presets_live, then stagehand_muse_dice for character-sheet buttons. Per-character modifier changes: stagehand_dice action=muse_link_get then muse_link_set (positional modifiers) — never rebuild a character's buttons just to change modifiers. Reuse a match. Create a new preset only when the user asked for a new reusable one.",
  "Dice custom result embeds: stagehand_dice action=result_embed before writing format=custom / result_embed templates.",
  "Resolve channels with stagehand_list_channels. Ask for images before stagehand_upload_asset.",
  "Discord mutations: stagehand_discord op=capabilities first, then the matching op.",
].join("\n");
