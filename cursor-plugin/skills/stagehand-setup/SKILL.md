---
name: stagehand-setup
description: Configure StageHand Discord bots via the StageHand MCP — indexes, lore panels, Flow Builder, forms, roles, dice, mailboxes, scene, tickets. Use when the user asks to set up or change StageHand on a Discord server.
---

# StageHand setup

You talk to StageHand through MCP tools (hosted at `mcp.stagehand.quest`). Auth is the user's Discord account via OAuth — they must have **Manage Server** on the target guild.

## Think StageHand 2.0

StageHand is **configurable world engines, deployed by recipes, glued by Flows**. Plan with `stagehand_capability_catalog` (engines map), then compose:

- World: Flows, Claims, Trackers, Calendar, Panels, Indexes
- Play: Scenes, Dice, Reputation
- Intake: Forms, Tickets
- Reuse existing guild config before creating a near-duplicate or a one-off ritual

## Before changing anything

1. Call `stagehand_auth_check` and confirm success.
2. If the user names a server, call `stagehand_list_guilds` with that name (or a short substring) — **do not** ask for a guild id or channel link first.
3. Call `stagehand_catalog`, then `stagehand_get_surface`, then `stagehand_packs`. Reuse indexes, panels, flows, claim pools, trackers, dice presets, and pack recipes that already exist. Tools are multiplexed — pass `action`/`op` plus `args`.
4. Call `stagehand_list_channels` / `stagehand_list_indexes` / surface tools to resolve forums and channels **by name** (indexes live under surface `config`).
5. Ask only for assets the tools cannot discover (image uploads, ambiguous duplicates).

## Dice

- Read `stagehand_dice` `action=presets_live`, surface `config.dicePresets`, and `stagehand_muse_dice` first.
- Character sheets and muse cards copy **guild** dice presets. Reuse or post that preset. Do **not** mint a per-character, per-NPC, per-scene, or single-roll preset when a matching one exists.
- Create a new preset only when the user asked for a new reusable preset and nothing existing fits.
- Custom roll embeds: `stagehand_dice` `action=result_embed` for formats, `{{variables}}`, default `result_embed`, and draft normalize. Set `format=custom` with preset `result_embed` (optional per-button override). Image slots are dice faces only (`none|image|thumbnail`) — no URLs.

## Good requests

- Indexes, lore panels/carousels, Flows that glue other engines
- Claim pools and tracker meters as world state
- Calendar / scenes / reputation as play loops
- Forms, mailboxes, tickets, roles
- Dice: reuse or post existing presets; new reusable presets only when needed

## Hard limits

- Do **not** attempt general Discord moderation (kick, ban, delete arbitrary channels).
- Do **not** invent guild or channel ids — ask or discover via StageHand surface tools.
- Do **not** ask users for lore panel/carousel ids — resolve by display name from `stagehand_get_surface` → `config.loreCarousels`.
- Prefer the smallest change that matches what the user asked for.

## After edits

Summarize what was saved and where to see it (StageHand dashboard on stagehand.quest, or the Discord channel/forum affected).
