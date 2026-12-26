---
name: stagehand-setup
description: Configure StageHand Discord bots via the StageHand MCP — indexes, lore panels, Flow Builder, forms, roles, dice, mailboxes, scene, tickets. Use when the user asks to set up or change StageHand on a Discord server.
---

# StageHand setup

You talk to StageHand through MCP tools (hosted at `mcp.stagehand.quest`). Auth is the user's Discord account via OAuth — they must have **Manage Server** on the target guild.

## Think StageHand 2.0

StageHand is **configurable world engines, deployed by recipes, glued by Flows**. Plan with `stagehand_catalog` (engines map + native-engine requirement map), then compose:

- World: Flows, Claims, Trackers, Calendar, Panels, Indexes
- Play: Scenes, Dice, Reputation
- Intake: Forms, Tickets
- Reuse existing guild config before creating a near-duplicate or a one-off ritual

## Native engines first

StageHand is an engine platform. Before designing a solution:

1. Inspect the engine catalog.
2. Read the existing server configuration.
3. Inspect the relevant engine's tools and supported operations.
4. Reuse existing records, relationships, and configuration.

Use Flows to coordinate engines, not to reimplement them.

| Requirement | Preferred functionality |
|---|---|
| Persistent character records | Claims |
| Character enrollment and numerical state | Trackers |
| Character identity and ownership | MultiMuse integration |
| Character activity and profile relationships | Reputation |
| Dice and roll outcomes | Dice |
| Interactive messages | Native card actions |
| Data collection | Forms or claim entry |
| Scheduled activity | Trackers, Calendar, or Recaps |
| Coordination between engines | Flows |

- Use native muse pickers. Never ask players for internal muse IDs. Do not derive identity from display names, thread names, or linked channels. Do not treat the triggering user as the muse owner.
- MCP writes that name a muse still pass `muse_id` once you have resolved it.
- Prefer structured engine records over Flow Store keys. Flow Store is lightweight orchestration.
- Prefer native read/write endpoints (and bulk reads) over read-only API-triggered Flows. HTTP success is not proof the requested operation completed.
- Cards represent engine records: create once, update in place, keep identity/ownership/images/actions. Do not Discord-edit a stateful card or post a replacement because a lookup failed.
- Diagnose before modifying. A failed Flow is not proof of an engine limitation. Missing MCP exposure, missing Developer API, and missing StageHand capability are different limits.
- After production changes, verify persisted state and Discord output as an ordinary player. A successful config write is not a fix.
- If a design needs manual identity, ownership, records, permissions, message bindings, or sync that a native engine should handle, stop and reassess. If the engine lacks the capability, name it and recommend a platform enhancement.

These rules apply to every guild and system.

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
- Do **not** ask players for muse UUIDs.
- Prefer the smallest change that matches what the user asked for.

## After edits

Verify persisted engine state and Discord output, then summarize what was saved and where to see it (StageHand dashboard on stagehand.quest, or the Discord channel/forum affected).
