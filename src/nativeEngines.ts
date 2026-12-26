/**
 * Native-engines-first guidance for every StageHand guild.
 * SERVER_INSTRUCTIONS stay compact (ChatGPT loads them with every tool schema).
 * Catalog, prompts, node catalog, and cards reuse the fuller AGENT / FLOW lines.
 */

export const NATIVE_ENGINE_INSTRUCTION_LINES = [
  "Native engines first. StageHand is an engine platform. Before designing: stagehand_catalog → stagehand_get_surface → inspect that engine's tools and existing records. Use Flows to coordinate engines, not to reimplement them.",
  "Map requirements to engines: persistent records → Claims; enrollment and numbers → Trackers; identity/ownership → MultiMuse; activity/profiles → Reputation; rolls → Dice; interactive messages → native card actions; intake → Forms or claim entry; schedules → Trackers, Calendar, or Recaps; coordination → Flows.",
  "Muse identity: use native muse pickers and MultiMuse ids. Never ask players for internal muse ids. Do not derive identity from display names, thread names, or linked channels. Do not treat the triggering user as the muse owner. Preserve ownership across card actions, subflows, API runs, and refreshes. Do not rebuild backend Variables unless a documented interface requires it.",
  "State: structured engine records over Flow Store keys. Extend a claim schema when needed. One source of truth per fact. Flow Store is lightweight orchestration. A Discord message is not proof an engine write succeeded, or the reverse.",
  "API: inspect native read/write endpoints before API-triggered Flows. Prefer bulk reads. Do not build read-only Flows that duplicate endpoints. HTTP success is not the same as the requested operation completing.",
  "Flows: smallest maintainable graph. Skip redundant lookups. Use native modals and card actions. Do not split a simple interaction or add recovery branches for unverified engine behavior.",
  "Cards: persist an engine record. Create once, update in place. Keep identity, ownership, images, and actions. Do not post a replacement because lookup or edit failed. Do not simulate stateful cards with stagehand_discord edit_message. When changing templates, refresh previously posted cards and keep persisted action bindings.",
  "Bugs: reproduce, inspect engine state and config, name the layer (engine, Flow, integration, or data), fix the lowest layer, verify. A failed Flow is not proof of an engine limit. Missing MCP exposure, missing Developer API, and missing StageHand capability are different limits.",
  "Production: update existing config, preserve user data, verify new and old records, test as an ordinary player, verify persisted state and Discord output. A successful config write is not a fix.",
  "If a design needs manual identity, ownership, records, permissions, message bindings, or sync that a native engine should handle, stop and reassess. If the engine lacks the capability, name it and recommend a platform enhancement.",
] as const;

export const NATIVE_ENGINE_AGENT_INSTRUCTIONS = [
  ...NATIVE_ENGINE_INSTRUCTION_LINES,
  "MCP writes that name a muse still pass muse_id (identity key). Resolve display names yourself via meters, claims, or MultiMuse — never ask the player to paste a UUID.",
  "Staff/config writes use native tools (stagehand_claims, stagehand_trackers, stagehand_dice, stagehand_forms, stagehand_live). Player Discord UX uses native pickers, claim entry, tracker living cards, dice, and Forms. Use a Flow only when engines must be coordinated.",
] as const;

export const REQUIREMENT_MAP = [
  { requirement: "Persistent character records", engine: "claims", tools: ["stagehand_claims"] },
  { requirement: "Character enrollment and numerical state", engine: "trackers", tools: ["stagehand_trackers"] },
  { requirement: "Character identity and ownership", engine: "multimuse", tools: ["stagehand_flows muse pickers", "native slash muse options"] },
  { requirement: "Character activity and profile relationships", engine: "reputation", tools: ["stagehand_live action=reputation"] },
  { requirement: "Dice and roll outcomes", engine: "dice", tools: ["stagehand_dice"] },
  { requirement: "Interactive messages", engine: "cards", tools: ["stagehand_flows action=card", "meter living cards"] },
  { requirement: "Data collection", engine: "forms_or_claims", tools: ["stagehand_forms", "stagehand_claims"] },
  { requirement: "Scheduled activity", engine: "trackers_calendar_recaps", tools: ["stagehand_trackers", "stagehand_live action=calendar", "stagehand_recaps"] },
  { requirement: "Coordination between engines", engine: "flows", tools: ["stagehand_flows"] },
] as const;

export const NATIVE_ENGINES_CATALOG = {
  principle:
    "Native functionality takes precedence. Inspect the engine catalog, existing guild config, that engine's operations, and records that can be reused. Flows coordinate engines; they do not replace them.",
  requirement_map: REQUIREMENT_MAP,
  rules: NATIVE_ENGINE_AGENT_INSTRUCTIONS,
} as const;

export const NATIVE_ENGINE_PROMPT_LINES = [
  `- Native engines first: inspect stagehand_catalog, the guild surface, that engine's tools, and existing records before designing. Flows coordinate engines; they do not reimplement Claims, Trackers, Dice, Forms, Reputation, or living cards.`,
  `- Requirement map: persistent records → Claims; enrollment/numbers → Trackers; identity/ownership → MultiMuse; activity → Reputation; rolls → Dice; interactive messages → native card actions; intake → Forms or claim entry; schedules → Trackers/Calendar/Recaps; glue → Flows.`,
  `- Muse identity: native pickers; never ask players for muse UUIDs; do not derive identity from display names, thread names, or linked channels; do not treat the triggering user as the muse owner. MCP writes still pass muse_id once resolved.`,
  `- Persistent state lives on the engine record. Flow Store is orchestration only. Create cards once and update in place; do not Discord-edit them as a substitute for engine refresh.`,
  `- Staff/config: native read/write tools and bulk endpoints. API-triggered Flows only when a write must coordinate engines. HTTP 200 is not proof the operation completed.`,
  `- Diagnose before changing config. Verify persisted state and Discord output as an ordinary player. A successful write is not a fix.`,
] as const;

export const NATIVE_ENGINE_FLOW_TIPS = [
  "Before adding a Flow, confirm no native engine already stores, enrolls, rolls, collects, schedules, or presents this. Use Flows to coordinate those engines.",
  "Player muse choice: slash option type muse, server_muse_pick, or thread_muse_pick. Do not ask for a muse id, parse a display name, thread title, or linked channel, or use {user} as the muse owner.",
  "Keep backend Variables ({selected_muse_key}, {muse_id}, {card_owner}, {claim_id}, {meter_<field>}) as the engine set them. Do not reconstruct them unless a documented node requires it.",
  "Flow Store (store_get / store_set) is for orchestration keys such as a posted message id — not character records, enrollment flags, or ownership. Put those on Claims or Trackers.",
  "Prefer tracker_lookup / tracker_adjust, lookup_claim / enter_claim / claim_update, and dice_roll over hand-rolled store math.",
  "Do not add an api_call Flow just to read Claims, Trackers, Reputation, Calendar, or Dice — use the native live endpoints (bulk meter_subjects when listing).",
  "Card refresh: message_edit on {card_message_id} or the meter/claim living-card publish path. Do not post a new card because a lookup failed, and do not stagehand_discord edit_message a stateful card.",
] as const;

export const NATIVE_ENGINE_CARD_TIPS = [
  "A card is the persistent face of an engine record (claim, meter subject, or Flow context). Create it once and refresh the same message.",
  "Keep context.muse, context.owner, context.record_id, pictures, and action flow_ids across refreshes. Tracker living cards use meter_subject_upsert publish_card or tracker_adjust — not a new Discord post.",
  "If lookup or edit failed, diagnose and retry the native refresh. Do not post a replacement card and do not stagehand_discord edit_message to fake state.",
  "Changing a card template: preserve persisted action bindings, then refresh already-posted cards (message_edit, card_attach, or the meter/claim publish path).",
] as const;

/** Append MCP native-engine guidance without dropping live catalog instructions. */
export function mergeAgentInstructions(existing: unknown): string[] {
  const live = Array.isArray(existing)
    ? existing.filter((row): row is string => typeof row === "string" && row.trim().length > 0)
    : [];
  const seen = new Set(live);
  const out = [...live];
  for (const line of NATIVE_ENGINE_AGENT_INSTRUCTIONS) {
    if (seen.has(line)) continue;
    seen.add(line);
    out.push(line);
  }
  return out;
}

export function withNativeEngines<T extends Record<string, unknown>>(payload: T): T & {
  native_engines: typeof NATIVE_ENGINES_CATALOG;
  agent_instructions: string[];
} {
  return {
    ...payload,
    native_engines: NATIVE_ENGINES_CATALOG,
    agent_instructions: mergeAgentInstructions(payload.agent_instructions),
  };
}

function stringList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((row): row is string => typeof row === "string" && row.trim().length > 0);
}

/** Keep live catalog rows, then append local MCP tips / native write paths. */
export function overlayFeatureGuidance(
  live: Record<string, unknown>,
  local: Record<string, unknown> | null
): Record<string, unknown> {
  if (!local) return live;
  const liveTips = stringList(live.tips);
  const extraTips = stringList(local.tips).filter((tip) => !liveTips.includes(tip));
  const liveWrite = stringList(live.write_via);
  const localWrite = stringList(local.write_via);
  const writeLooksHttpOnly =
    liveWrite.length > 0 && liveWrite.every((path) => /^(GET|POST|PATCH|DELETE)\b/.test(path));
  return {
    ...live,
    tips: [...liveTips, ...extraTips],
    ...(writeLooksHttpOnly && localWrite.length ? { write_via: localWrite } : {}),
  };
}

export function overlayEnginesMap(live: unknown, fallback: Record<string, unknown>): Record<string, unknown> {
  const base =
    live && typeof live === "object" && !Array.isArray(live)
      ? { ...(live as Record<string, unknown>) }
      : { ...fallback };
  const liveCompose = stringList(base.compose);
  const extraCompose = stringList(fallback.compose).filter((line) => !liveCompose.includes(line));
  return {
    ...base,
    compose: [...liveCompose, ...extraCompose],
    requirement_map: NATIVE_ENGINES_CATALOG.requirement_map,
  };
}
