import { z } from "zod";
import type { StagehandClient } from "../client.js";
import { flowNodeCardWarnings } from "./flowCard.js";
import {
  FLOW_GROUP_ACTIONS,
  addGroup,
  isUngroupedRef,
  moveFlows,
  normalizeGroups,
  removeGroup,
  renameGroup,
  reorderGroups,
  requireGroup,
  resolveGroup,
  summarizeGroups,
} from "./flowGroups.js";
import { catalogByKind } from "./nodeCatalog.js";
import { NATIVE_ENGINE_FLOW_TIPS } from "../nativeEngines.js";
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
    const groups = normalizeGroups(advanced.groups);
    const groupNames = new Map(groups.map((g) => [g.id, g.name]));
    const flows = (advanced.flows || []).map((f) => {
      const gid = String(f.group_id ?? "").trim();
      return {
        id: f.id,
        name: f.name,
        enabled: f.enabled !== false,
        group_id: gid && groupNames.has(gid) ? gid : null,
        group_name: groupNames.get(gid) ?? null,
        ...(f.pack_id ? { pack_id: f.pack_id } : {}),
        node_count: Array.isArray(f.nodes) ? f.nodes.length : 0,
        edge_count: Array.isArray(f.edges) ? f.edges.length : 0,
      };
    });
    return okJson({
      guild_id: guildId,
      enabled: advanced.enabled !== false,
      version: advanced.version ?? 1,
      flow_count: flows.length,
      groups: groups.map((g) => ({
        id: g.id,
        name: g.name,
        flow_count: flows.filter((f) => f.group_id === g.id).length,
      })),
      flows,
      note:
        "Use action=get for full nodes/edges, action=upsert to create/update. Groups are dashboard sidebar folders: action=groups|group_create|group_rename|group_delete|group_reorder|group_move.",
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
  group: z.union([z.string(), z.null()]).optional(),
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
    let groups = normalizeGroups(advanced.groups);
    let groupCreated: { id: string; name: string } | null = null;
    // undefined = keep the Flow's current folder; null = Ungrouped.
    let targetGroupId: string | null | undefined;
    if (a.group !== undefined) {
      if (isUngroupedRef(a.group)) {
        targetGroupId = null;
      } else {
        const match = resolveGroup(groups, a.group);
        if (match) {
          targetGroupId = match.id;
        } else {
          const added = addGroup(groups, String(a.group));
          groups = added.groups;
          groupCreated = added.group;
          targetGroupId = added.group.id;
        }
      }
    } else if ("group_id" in flow) {
      targetGroupId = isUngroupedRef(flow.group_id) ? null : requireGroup(groups, flow.group_id).id;
    }

    const flows = [...(advanced.flows || [])];
    const idx = flows.findIndex((f) => String(f.id) === String(flow.id));
    let saved: FlowGraph;
    if (idx >= 0) {
      saved = { ...flows[idx], ...flow, id: flow.id, nodes: flow.nodes, edges: flow.edges };
    } else {
      saved = { enabled: true, ...flow };
    }
    if (targetGroupId) saved.group_id = targetGroupId;
    else if (targetGroupId === null) delete saved.group_id;
    if (idx >= 0) flows[idx] = saved;
    else flows.push(saved);

    const payload: AdvancedConfig = {
      ...advanced,
      version: advanced.version ?? 1,
      enabled: true,
      groups,
      flows,
    };

    const writeResult = await writeAdvanced(client, guildId, actorId, payload);
    return okJson({
      guild_id: guildId,
      flow_id: flow.id,
      flow_name: flow.name,
      created: idx < 0,
      updated: idx >= 0,
      group_id: saved.group_id ?? null,
      ...(groupCreated ? { group_created: groupCreated } : {}),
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
  ...NATIVE_ENGINE_FLOW_TIPS,
  "Resolve lore panels/carousels by display name from stagehand_get_surface → config.loreCarousels (panels[].name / carousels[].ephemeral_title or pages[0].header). Store panel_key / carousel_key as the row _key or carousel_id — never ask users for panel ids.",
  "custom_slash_command: put Discord options in config.slash_options. A user option becomes the trigger member ({user}); the staff who ran the command is {invoker}. Choice/string options become {option_name}. A muse option is a native picker (value = muse_id) and sets {selected_muse_key}/{muse_id}.",
  "lore_panel_post / lore_carousel_post: keep track_post true so buttons survive bot restarts. Blank channel_id = event thread/channel.",
  "Branching on slash choices: value_equals with left like {house} and right the choice value; fan out then merge to shared actions.",
  "Condition type is member_has_role (not has_role).",
  "Custom cards: channel_message / forum_thread_create take config.card (Components V2) — meters, stat fields, muse spotlight with picture, link buttons, buttons / menus / selects that start a card_action Flow, collapsible details, show_if conditions. generate_number / enter_claim / assign_claim / post_claim_list take the same config.card as the result, plus optional config.card_kept on the confirmation steps. Put {claim_list} on a Post claim list card, or add claim_list blocks with their own field_filters. message_edit redraws a card in place. Call stagehand_flows action=card for the block reference and starters (hunger_status, level_up, phone_result, claim_list, …).",
  "Create thread (thread_create) opens a text-channel thread. After channel_message, leave channel_id and message_id blank to attach it to {posted_message_id} / {posted_channel_id}, including webhook posts. Use Create forum thread only for forum channels. Later steps target {created_thread_id}.",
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

const RefSchema = z.union([z.string(), z.null()]);

const GroupArgsSchema = z.object({
  guild_id: z.string().optional(),
  actor_id: z.string().optional(),
  action: z.string(),
  group: RefSchema.optional(),
  group_id: RefSchema.optional(),
  name: z.string().optional(),
  flow_ids: z.array(z.string()).optional(),
  flow_id: z.string().optional(),
  order: z.array(z.string()).optional(),
  group_ids: z.array(z.string()).optional(),
});

const SYSTEM_NOTE =
  "Flows that belong to a system tab (pack_id) are listed under that system in the dashboard sidebar, whatever folder they are in.";

export async function flowGroupsHandler(args: unknown, client: StagehandClient): Promise<ToolResult> {
  try {
    const a = GroupArgsSchema.parse(args ?? {});
    const guildId = client.resolveGuildId(a.guild_id);
    const advanced = await readAdvanced(client, guildId);
    let groups = normalizeGroups(advanced.groups);
    let flows = [...(advanced.flows || [])];
    const ref = a.group !== undefined ? a.group : a.group_id;

    if (a.action === "groups") {
      return okJson({ guild_id: guildId, ...summarizeGroups(groups, flows), note: SYSTEM_NOTE });
    }

    const actorId = client.resolveActorId(a.actor_id);
    const flowIds = a.flow_ids ?? (a.flow_id ? [a.flow_id] : []);
    let result: Record<string, unknown>;

    switch (a.action) {
      case "group_create": {
        const added = addGroup(groups, a.name ?? String(ref ?? ""));
        groups = added.groups;
        if (flowIds.length) flows = moveFlows(flows, flowIds, added.group.id);
        if (!added.created && !flowIds.length) {
          return okJson({ guild_id: guildId, group: added.group, created: false, note: "A group with that name already exists." });
        }
        result = { group: added.group, created: added.created, moved_flow_ids: flowIds };
        break;
      }
      case "group_rename": {
        if (!a.name) throw new Error("name (the new group name) is required.");
        const target = requireGroup(groups, ref);
        groups = renameGroup(groups, target.id, a.name);
        result = { group: groups.find((g) => g.id === target.id), previous_name: target.name };
        break;
      }
      case "group_delete": {
        const removed = removeGroup(groups, flows, ref);
        groups = removed.groups;
        flows = removed.flows;
        result = { deleted_group: removed.removed, moved_to_ungrouped: removed.ungrouped };
        break;
      }
      case "group_reorder": {
        const order = a.order ?? a.group_ids ?? [];
        if (!order.length) throw new Error("order is required: group ids or names, first = top of the sidebar.");
        groups = reorderGroups(groups, order);
        result = { order: groups.map((g) => ({ id: g.id, name: g.name })) };
        break;
      }
      case "group_move": {
        if (ref === undefined) {
          throw new Error('group is required: a group id or name, or null / "ungrouped" to take Flows out of their folder.');
        }
        const target = isUngroupedRef(ref) ? null : requireGroup(groups, ref);
        flows = moveFlows(flows, flowIds, target ? target.id : null);
        result = { group: target, moved_flow_ids: flowIds };
        break;
      }
      default:
        return errText(`Unknown group action "${a.action}". Use one of: ${FLOW_GROUP_ACTIONS.join(", ")}.`);
    }

    const writeResult = await writeAdvanced(client, guildId, actorId, { ...advanced, groups, flows, enabled: true });
    return okJson({
      guild_id: guildId,
      ...result,
      ...summarizeGroups(groups, flows),
      write_result: writeResult,
      note: `Groups are sidebar folders in the dashboard Flow Builder; they do not change how Flows run. ${SYSTEM_NOTE}`,
    });
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}
