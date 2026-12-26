import { z } from "zod";
import type { StagehandClient } from "../client.js";
import {
  NATIVE_ENGINE_AGENT_INSTRUCTIONS,
  overlayEnginesMap,
  overlayFeatureGuidance,
  withNativeEngines,
} from "../nativeEngines.js";
import { ENGINE_MAP } from "./engines.js";
import {
  SETUP_FEATURES,
  SETUP_REQUIREMENTS,
  type SetupFeature,
} from "./sections.js";
import { errText, okJson, type ToolResult } from "./types.js";

const AGENT_INSTRUCTIONS = [
  "If the user did not provide required_ids or required_assets, ASK them before calling write tools.",
  "Resolve Discord channel/role/forum ids with stagehand_list_channels — never invent snowflakes.",
  "Upload local images with stagehand_upload_asset (or legacy thumb/banner tools).",
  "Discord ops: stagehand_discord op=capabilities first, then the matching op. Tools are multiplexed — pass action/op plus args.",
  "Prefer stagehand_catalog when exploring what StageHand can configure. Browse recipes with stagehand_packs.",
  "Think StageHand 2.0 engines glued by Flows. Read the guild surface and reuse existing config before creating near-duplicates.",
  ...NATIVE_ENGINE_AGENT_INSTRUCTIONS,
  "Dice: stagehand_dice action=presets_live, config.dicePresets, and stagehand_muse_dice first. Reuse a matching guild or character-sheet preset. Do not mint a hyper-specific one-roll or per-character preset unless the user asked for a new reusable preset and nothing existing fits.",
  "Dice custom embeds: stagehand_dice action=result_embed for formats, {{variables}}, default result_embed, and optional draft normalize. format=custom uses preset.result_embed with optional button override; image_slot is dice faces only.",
  "Flow cards: stagehand_flows action=card for config.card blocks (meter, fields, spotlight, muses, buttons, menu, select, details, …), show_if, Variables, and starters; pass args.card to check a draft before upsert.",
] as const;

const SetupSchema = z.object({
  feature: z.string().min(1),
});

const CapabilitySchema = z.object({
  feature: z.string().optional(),
});

type FeatureRow = Record<string, unknown> & { id?: string };

function localFeatureRow(feature: string): FeatureRow | null {
  if ((SETUP_FEATURES as readonly string[]).includes(feature)) {
    const row = SETUP_REQUIREMENTS[feature as SetupFeature];
    return { id: feature, ...row };
  }
  return null;
}

function normalizeFeatures(raw: unknown): FeatureRow[] {
  if (!Array.isArray(raw)) return [];
  const out: FeatureRow[] = [];
  for (const row of raw) {
    if (!row || typeof row !== "object" || Array.isArray(row)) continue;
    const r = row as Record<string, unknown>;
    const id = String(r.id ?? "").trim();
    if (!id) continue;
    out.push({ ...r, id });
  }
  return out;
}

/**
 * Setup checklist for one feature. Prefers live control-plane catalog; falls
 * back to the local SETUP_REQUIREMENTS mirror when CP is unreachable.
 */
export async function setupRequirementsHandler(
  args: unknown,
  client: StagehandClient
): Promise<ToolResult> {
  try {
    const { feature } = SetupSchema.parse(args ?? {});
    let source: "live" | "local_fallback" = "local_fallback";
    let row: FeatureRow | null = null;
    let version: string | null = null;
    let engines: unknown = ENGINE_MAP;
    let liveInstructions: string[] = [];
    try {
      const live = await client.getJson<{
        version?: string;
        features?: unknown;
        error?: string;
        engines?: unknown;
        agent_instructions?: unknown;
      }>("/v1/stagehand/catalog/features", { feature });
      const features = normalizeFeatures(live?.features);
      if (features.length > 0 && !live?.error) {
        row = overlayFeatureGuidance(features[0]!, localFeatureRow(feature));
        source = "live";
        version = live?.version != null ? String(live.version) : null;
        if (live?.engines) engines = overlayEnginesMap(live.engines, ENGINE_MAP as unknown as Record<string, unknown>);
        if (Array.isArray(live?.agent_instructions)) {
          liveInstructions = live.agent_instructions as string[];
        }
      }
    } catch {
      /* CP down */
    }
    if (!row) {
      row = localFeatureRow(feature);
    }
    if (!row) {
      return errText(
        `Unknown feature ${feature}. Call stagehand_capability_catalog for the full list.`
      );
    }
    const { id: _id, ...rest } = row;
    return okJson(
      withNativeEngines({
        feature,
        ...rest,
        source,
        version,
        engines,
        agent_instructions: [...liveInstructions, ...AGENT_INSTRUCTIONS],
      })
    );
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}

/**
 * Full (or filtered) StageHand capability / feature catalog for agents.
 */
export async function capabilityCatalogHandler(
  args: unknown,
  client: StagehandClient
): Promise<ToolResult> {
  try {
    const a = CapabilitySchema.parse(args ?? {});
    try {
      const query: Record<string, string> = {};
      if (a.feature) query.feature = a.feature;
      const live = await client.getJson<Record<string, unknown>>(
        "/v1/stagehand/catalog/features",
        query
      );
      if (live?.error === "unknown_feature") {
        return errText(`Unknown feature: ${a.feature}`);
      }
      const liveFeatures = normalizeFeatures(live?.features).map((row) =>
        overlayFeatureGuidance(row, localFeatureRow(String(row.id)))
      );
      return okJson(
        withNativeEngines({
          ...live,
          features: liveFeatures.length ? liveFeatures : live.features,
          engines: overlayEnginesMap(live.engines, ENGINE_MAP as unknown as Record<string, unknown>),
          source: "live",
          agent_instructions: [
            ...(Array.isArray(live?.agent_instructions)
              ? (live.agent_instructions as string[])
              : []),
            ...AGENT_INSTRUCTIONS,
          ],
        })
      );
    } catch {
      const ids = a.feature
        ? [a.feature]
        : ([...SETUP_FEATURES] as string[]);
      const features: FeatureRow[] = [];
      for (const id of ids) {
        const row = localFeatureRow(id);
        if (row) features.push(row);
      }
      if (a.feature && features.length === 0) {
        return errText(`Unknown feature: ${a.feature}`);
      }
      return okJson(
        withNativeEngines({
          version: null,
          count: features.length,
          features,
          source: "local_fallback",
          discord_bot_capabilities: "/v1/stagehand/discord/bot-capabilities",
          engines: ENGINE_MAP,
          agent_instructions: [...AGENT_INSTRUCTIONS],
          note: "Control plane catalog unreachable — using local MCP fallback. Redeploy StageHand/CP catalogs for newest modules (e.g. trackers).",
        })
      );
    }
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}
