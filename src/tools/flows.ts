import { z } from "zod";
import type { StagehandClient } from "../client.js";
import { flowNodeCardWarnings } from "./flowCard.js";
import { catalogByKind } from "./nodeCatalog.js";
import { errText, okJson, type ToolResult } from "./types.js";

type FlowNode = {
  id: string;
  kind: string;
  type: string;
  config?: Record<string, unknown>;
  position?: { x: number; y: number };
  [key: string]: unknown;
};

type FlowEdge = {
  from: string;
  to: string;
  branch?: string;
  [key: string]: unknown;
};

export type FlowGraph = {
  id: string;
  name: string;
  enabled?: boolean;
  group_id?: string | null;
  nodes: FlowNode[];
  edges: FlowEdge[];
  [key: string]: unknown;
};

type AdvancedConfig = {
  version?: number;
  enabled?: boolean;
  groups?: unknown[];
  flows?: FlowGraph[];
  [key: string]: unknown;
};

type SurfaceResponse = {
  config?: {
    iftttAdvanced?: AdvancedConfig;
    [key: string]: unknown;
  };
  [key: string]: unknown;
};

const PositionSchema = z.object({
  x: z.number(),
  y: z.number(),
}).passthrough();

const NodeSchema = z
  .object({
    id: z.string().min(1),
    kind: z.enum(["event", "condition", "action", "utility"]),
    type: z.string().min(1),
    config: z.record(z.unknown()).optional(),
    position: PositionSchema.optional(),
  })
  .passthrough();

const EdgeSchema = z
  .object({
    from: z.string().min(1),
    to: z.string().min(1),
    branch: z.string().optional(),
  })
  .passthrough();

const FlowSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    enabled: z.boolean().optional(),
    group_id: z.string().nullable().optional(),
    nodes: z.array(NodeSchema).min(1),
    edges: z.array(EdgeSchema).default([]),
  })
  .passthrough();

const GuildActorSchema = z.object({
  guild_id: z.string().optional(),
  actor_id: z.string().optional(),
});

function normalizeAdvanced(raw: unknown): AdvancedConfig {
  const cfg = (raw && typeof raw === "object" ? raw : {}) as AdvancedConfig;
  return {
    ...cfg,
    version: typeof cfg.version === "number" ? cfg.version : 1,
    enabled: cfg.enabled !== false,
    groups: Array.isArray(cfg.groups) ? cfg.groups : [],
    flows: Array.isArray(cfg.flows) ? (cfg.flows as FlowGraph[]) : [],
  };
}

async function readAdvanced(
  client: StagehandClient,
  guildId: string
): Promise<AdvancedConfig> {
  const surface = await client.getJson<SurfaceResponse>(
    "/v1/stagehand/surface",
    client.surfaceQuery(guildId)
  );
  return normalizeAdvanced(surface?.config?.iftttAdvanced);
}

async function writeAdvanced(
  client: StagehandClient,
  guildId: string,
  actorId: string,
  payload: AdvancedConfig
): Promise<unknown> {
  return client.postJson("/v1/stagehand/config/guild-update", {
    guild_id: guildId,
    actor_id: actorId,
    section: "iftttAdvanced",
    guild_payload: {
      version: payload.version ?? 1,
      enabled: payload.enabled !== false,
      groups: payload.groups ?? [],
      flows: payload.flows ?? [],
    },
  });
}

function unwrapFlow(input: unknown): unknown {
  if (input && typeof input === "object" && "flow" in (input as object)) {
    return (input as { flow: unknown }).flow;
  }
  return input;
}

const ListSchema = GuildActorSchema;

export async function flowsListHandler(
  args: unknown,
  client: StagehandClient
): Promise<ToolResult> {
  try {
    const a = ListSchema.parse(args ?? {});
    const guildId = client.resolveGuildId(a.guild_id);
    const advanced = await readAdvanced(client, guildId);
    const flows = (advanced.flows || []).map((f) => ({
      id: f.id,
      name: f.name,
      enabled: f.enabled !== false,
      group_id: f.group_id ?? null,
      node_count: Array.isArray(f.nodes) ? f.nodes.length : 0,
      edge_count: Array.isArray(f.edges) ? f.edges.length : 0,
    }));
    return okJson({
      guild_id: guildId,
      enabled: advanced.enabled !== false,
      version: advanced.version ?? 1,
      flow_count: flows.length,
      flows,
      note: "Use stagehand_flow_get for full nodes/edges, or stagehand_flow_upsert to create/update.",
    });
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}

const GetSchema = GuildActorSchema.extend({
  flow_id: z.string().min(1),
});

export async function flowGetHandler(
  args: unknown,
  client: StagehandClient
): Promise<ToolResult> {
  try {
    const a = GetSchema.parse(args);
    const guildId = client.resolveGuildId(a.guild_id);
    const advanced = await readAdvanced(client, guildId);
    const flow = (advanced.flows || []).find((f) => String(f.id) === a.flow_id);
    if (!flow) {
      return errText(`Flow not found: ${a.flow_id}`);
    }
    return okJson({ guild_id: guildId, flow });
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}

const UpsertSchema = GuildActorSchema.extend({
  flow: z.unknown(),
  replace_existing: z.boolean().optional(),
});

export async function flowUpsertHandler(
  args: unknown,
  client: StagehandClient
): Promise<ToolResult> {
  try {
    const a = UpsertSchema.parse(args);
    const guildId = client.resolveGuildId(a.guild_id);
    const actorId = client.resolveActorId(a.actor_id);
    const parsed = FlowSchema.parse(unwrapFlow(a.flow));
    const flow = parsed as FlowGraph;

    const warnings: string[] = [];
    for (const node of flow.nodes || []) {
      const ntype = String(node.type || "");
      const cfg = (node.config || {}) as Record<string, unknown>;
      if (ntype === "has_role") {
        warnings.push(
          `Node ${node.id}: use type member_has_role (not has_role).`
        );
      }
      if (ntype === "lore_panel_post" && !String(cfg.panel_key || "").trim()) {
        warnings.push(
          `Node ${node.id}: lore_panel_post needs panel_key — resolve by panel name from surface config.loreCarousels.panels.`
        );
      }
      if (
        ntype === "lore_carousel_post" &&
        !String(cfg.carousel_key || cfg.carousel_id || "").trim()
      ) {
        warnings.push(
          `Node ${node.id}: lore_carousel_post needs carousel_key — resolve by title from surface config.loreCarousels.carousels.`
        );
      }
      if (ntype === "custom_slash_command" && !String(cfg.command_name || "").trim()) {
        warnings.push(`Node ${node.id}: custom_slash_command needs command_name.`);
      }
      warnings.push(...flowNodeCardWarnings(node));
    }

    const advanced = await readAdvanced(client, guildId);
    const flows = [...(advanced.flows || [])];
    const idx = flows.findIndex((f) => String(f.id) === String(flow.id));
    if (idx >= 0) {
      flows[idx] = { ...flows[idx], ...flow, id: flow.id, nodes: flow.nodes, edges: flow.edges };
    } else {
      flows.push({
        enabled: true,
        ...flow,
      });
    }

    const payload: AdvancedConfig = {
      ...advanced,
      version: advanced.version ?? 1,
      enabled: true,
      groups: advanced.groups ?? [],
      flows,
    };

    const writeResult = await writeAdvanced(client, guildId, actorId, payload);
    return okJson({
      guild_id: guildId,
      flow_id: flow.id,
      flow_name: flow.name,
      created: idx < 0,
      updated: idx >= 0,
      flow_count: flows.length,
      write_result: writeResult,
      ...(warnings.length ? { warnings } : {}),
      note: "Flow saved to StageHand Flow Builder (iftttAdvanced). Bot sync was requested by the control plane.",
    });
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}

const DeleteSchema = GuildActorSchema.extend({
  flow_id: z.string().min(1),
});

export async function flowDeleteHandler(
  args: unknown,
  client: StagehandClient
): Promise<ToolResult> {
  try {
    const a = DeleteSchema.parse(args);
    const guildId = client.resolveGuildId(a.guild_id);
    const actorId = client.resolveActorId(a.actor_id);
    const advanced = await readAdvanced(client, guildId);
    const before = advanced.flows || [];
    const flows = before.filter((f) => String(f.id) !== a.flow_id);
    if (flows.length === before.length) {
      return errText(`Flow not found: ${a.flow_id}`);
    }
    const writeResult = await writeAdvanced(client, guildId, actorId, {
      ...advanced,
      flows,
      enabled: true,
    });
    return okJson({
      guild_id: guildId,
      deleted_flow_id: a.flow_id,
      flow_count: flows.length,
      write_result: writeResult,
    });
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}

const CatalogSchema = z.object({
  kind: z.enum(["event", "condition", "action"]).optional(),
});

const CATALOG_TIPS = [
  "Resolve lore panels/carousels by display name from stagehand_get_surface → config.loreCarousels (panels[].name / carousels[].ephemeral_title or pages[0].header). Store panel_key / carousel_key as the row _key or carousel_id — never ask users for panel ids.",
  "custom_slash_command: put Discord options in config.slash_options. A user option becomes the trigger member ({user}); the staff who ran the command is {invoker}. Choice/string options become {option_name}.",
  "lore_panel_post / lore_carousel_post: keep track_post true so buttons survive bot restarts. Blank channel_id = event thread/channel.",
  "Branching on slash choices: value_equals with left like {house} and right the choice value; fan out then merge to shared actions.",
  "Condition type is member_has_role (not has_role).",
  "Custom cards: channel_message / forum_thread_create take config.card (Components V2) — meters, stat fields, muse spotlight with picture, link buttons, buttons / menus / selects that start a card_action Flow, collapsible details, show_if conditions. message_edit redraws a card in place. Call stagehand_flows action=card for the block reference and starters (hunger_status, level_up, …).",
] as const;

const CATALOG_SHAPE_REMINDER = {
  flow: {
    id: "accept-welcome-panel",
    name: "Accept member + welcome panel",
    enabled: true,
    nodes: [
      {
        id: "slash",
        kind: "event",
        type: "custom_slash_command",
        config: {
          command_name: "member",
          command_description: "Accept a member",
          slash_options: [
            {
              name: "user",
              type: "user",
              description: "Member to accept",
              required: true,
            },
            {
              name: "house",
              type: "string",
              description: "House",
              required: true,
              choices: [
                { name: "House One", value: "house_1" },
                { name: "House Two", value: "house_2" },
              ],
            },
          ],
        },
        position: { x: 40, y: 200 },
      },
      {
        id: "if-h1",
        kind: "condition",
        type: "value_equals",
        config: { left: "{house}", right: "house_1", case_insensitive: true },
        position: { x: 320, y: 80 },
      },
      {
        id: "role-h1",
        kind: "action",
        type: "roles_add_remove",
        config: { add_role_ids: ["ROLE_SNOWFLAKE"], remove_role_ids: [] },
        position: { x: 560, y: 80 },
      },
      {
        id: "panel",
        kind: "action",
        type: "lore_panel_post",
        config: {
          panel_key: "FROM_SURFACE_PANELS_KEY",
          channel_id: "",
          ping_user: true,
          ping_content: "{user}",
          track_post: true,
        },
        position: { x: 800, y: 200 },
      },
    ],
    edges: [
      { from: "slash", to: "if-h1" },
      { from: "if-h1", to: "role-h1", branch: "true" },
      { from: "role-h1", to: "panel" },
    ],
  },
} as const;

function normalizeLiveNodes(raw: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(raw)) return [];
  const out: Array<Record<string, unknown>> = [];
  for (const row of raw) {
    if (!row || typeof row !== "object" || Array.isArray(row)) continue;
    const n = row as Record<string, unknown>;
    const type = String(n.type ?? "").trim();
    const kind = String(n.kind ?? "").trim().toLowerCase();
    if (!type || !["event", "condition", "action"].includes(kind)) continue;
    const summary =
      String(n.summary ?? n.label ?? n.help ?? type).trim() || type;
    const entry: Record<string, unknown> = { kind, type, summary };
    if (n.label != null && String(n.label).trim()) entry.label = String(n.label).trim();
    if (n.help != null && String(n.help).trim()) entry.help = String(n.help).trim();
    if (n.group != null && String(n.group).trim()) entry.group = String(n.group).trim();
    if (n.config_hints && typeof n.config_hints === "object" && !Array.isArray(n.config_hints)) {
      entry.config_hints = n.config_hints;
    }
    if (n.settings_intro != null && String(n.settings_intro).trim()) {
      entry.settings_intro = String(n.settings_intro).trim();
    }
    out.push(entry);
  }
  return out;
}

export async function flowNodeCatalogHandler(
  args: unknown,
  client: StagehandClient
): Promise<ToolResult> {
  try {
    const a = CatalogSchema.parse(args ?? {});
    let nodes = catalogByKind(a.kind);
    let source: "live" | "local_fallback" = "local_fallback";
    let version: string | null = null;
    try {
      const query: Record<string, string> = {};
      if (a.kind) query.kind = a.kind;
      const live = await client.getJson<{
        version?: string;
        nodes?: unknown;
        count?: number;
      }>("/v1/stagehand/live/flows/node-catalog", query);
      const liveNodes = normalizeLiveNodes(live?.nodes);
      if (liveNodes.length > 0) {
        nodes = liveNodes as typeof nodes;
        source = "live";
        version = live?.version != null ? String(live.version) : null;
      }
    } catch {
      /* offline / bot down — keep local mirror */
    }
    return okJson({
      kind_filter: a.kind || null,
      count: nodes.length,
      nodes,
      source,
      version,
      tips: [...CATALOG_TIPS],
      shape_reminder: CATALOG_SHAPE_REMINDER,
      docs: "https://stagehand.quest/docs",
    });
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}
