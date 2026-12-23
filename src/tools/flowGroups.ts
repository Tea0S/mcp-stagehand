import { randomUUID } from "node:crypto";
import type { FlowGraph } from "./flows.js";

/** Sidebar folder in the Flow Builder. Dashboard-only: the bot ignores groups. */
export type FlowGroup = { id: string; name: string };

export const FLOW_GROUP_ACTIONS = [
  "groups",
  "group_create",
  "group_rename",
  "group_delete",
  "group_reorder",
  "group_move",
] as const;

/** The save path trims group names to this length. */
const MAX_GROUP_NAME = 80;

const UNGROUPED_REFS = new Set(["", "ungrouped", "__ungrouped", "none", "null"]);

export function isUngroupedRef(ref: unknown): boolean {
  if (ref == null) return true;
  return UNGROUPED_REFS.has(String(ref).trim().toLowerCase());
}

/** Same shape the dashboard loads: blank ids get `group-<i>`, blank names become "Group". */
export function normalizeGroups(raw: unknown): FlowGroup[] {
  if (!Array.isArray(raw)) return [];
  const out: FlowGroup[] = [];
  raw.forEach((row, i) => {
    if (!row || typeof row !== "object") return;
    const o = row as Record<string, unknown>;
    const id = String(o.id ?? "").trim() || `group-${i}`;
    const name = String(o.name ?? "").trim() || "Group";
    out.push({ id, name });
  });
  return out;
}

/** Match by id first, then by name (case-insensitive). Throws when a name matches more than one group. */
export function resolveGroup(groups: FlowGroup[], ref: unknown): FlowGroup | null {
  const key = String(ref ?? "").trim();
  if (!key) return null;
  const byId = groups.find((g) => g.id === key);
  if (byId) return byId;
  const lower = key.toLowerCase();
  const byName = groups.filter((g) => g.name.toLowerCase() === lower);
  if (byName.length > 1) {
    throw new Error(
      `Several groups are named "${key}" (${byName.map((g) => g.id).join(", ")}). Pass the group id instead.`
    );
  }
  return byName[0] ?? null;
}

export function requireGroup(groups: FlowGroup[], ref: unknown): FlowGroup {
  const g = resolveGroup(groups, ref);
  if (!g) {
    const known = groups.map((x) => `"${x.name}"`).join(", ") || "none yet";
    throw new Error(`Group not found: ${String(ref ?? "")}. Groups on this server: ${known}.`);
  }
  return g;
}

/** Reuses an existing group with the same name rather than making a duplicate folder. */
export function addGroup(
  groups: FlowGroup[],
  name: string,
  makeId: () => string = randomUUID
): { groups: FlowGroup[]; group: FlowGroup; created: boolean } {
  const clean = name.trim().slice(0, MAX_GROUP_NAME);
  if (!clean) throw new Error("Group name is required.");
  const existing = resolveGroup(groups, clean);
  if (existing && existing.name.toLowerCase() === clean.toLowerCase()) {
    return { groups, group: existing, created: false };
  }
  const group = { id: makeId(), name: clean };
  return { groups: [...groups, group], group, created: true };
}

export function renameGroup(groups: FlowGroup[], ref: unknown, name: string): FlowGroup[] {
  const clean = name.trim().slice(0, MAX_GROUP_NAME);
  if (!clean) throw new Error("New group name is required.");
  const target = requireGroup(groups, ref);
  return groups.map((g) => (g.id === target.id ? { ...g, name: clean } : g));
}

/** Flows in the deleted group move to Ungrouped; the Flows themselves are kept. */
export function removeGroup(
  groups: FlowGroup[],
  flows: FlowGraph[],
  ref: unknown
): { groups: FlowGroup[]; flows: FlowGraph[]; removed: FlowGroup; ungrouped: string[] } {
  const target = requireGroup(groups, ref);
  const ungrouped: string[] = [];
  const nextFlows = flows.map((f) => {
    if (String(f.group_id ?? "") !== target.id) return f;
    ungrouped.push(String(f.id));
    const { group_id: _drop, ...rest } = f;
    return rest as FlowGraph;
  });
  return { groups: groups.filter((g) => g.id !== target.id), flows: nextFlows, removed: target, ungrouped };
}

/** Listed groups go first in the given order; any left out keep their relative order after them. */
export function reorderGroups(groups: FlowGroup[], order: unknown[]): FlowGroup[] {
  const picked: FlowGroup[] = [];
  for (const ref of order) {
    const g = requireGroup(groups, ref);
    if (!picked.some((p) => p.id === g.id)) picked.push(g);
  }
  return [...picked, ...groups.filter((g) => !picked.some((p) => p.id === g.id))];
}

/** `groupId` null = Ungrouped. Throws on unknown Flow ids so typos don't silently do nothing. */
export function moveFlows(flows: FlowGraph[], flowIds: string[], groupId: string | null): FlowGraph[] {
  const wanted = new Set(flowIds.map((id) => String(id).trim()).filter(Boolean));
  if (!wanted.size) throw new Error("flow_ids is required (one or more Flow ids).");
  const known = new Set(flows.map((f) => String(f.id)));
  const missing = [...wanted].filter((id) => !known.has(id));
  if (missing.length) throw new Error(`Unknown Flow ids: ${missing.join(", ")} (see stagehand_flows action=list).`);
  return flows.map((f) => {
    if (!wanted.has(String(f.id))) return f;
    if (groupId) return { ...f, group_id: groupId };
    const { group_id: _drop, ...rest } = f;
    return rest as FlowGraph;
  });
}

/** Folder summary for list/groups responses. Flows whose group id no longer exists count as Ungrouped. */
export function summarizeGroups(groups: FlowGroup[], flows: FlowGraph[]) {
  const known = new Set(groups.map((g) => g.id));
  const members = new Map<string, Array<{ id: string; name: string }>>();
  for (const g of groups) members.set(g.id, []);
  const ungrouped: Array<{ id: string; name: string }> = [];
  for (const f of flows) {
    const row = { id: String(f.id), name: String(f.name ?? f.id) };
    const gid = String(f.group_id ?? "").trim();
    if (gid && known.has(gid)) members.get(gid)!.push(row);
    else ungrouped.push(row);
  }
  return {
    groups: groups.map((g, i) => ({
      id: g.id,
      name: g.name,
      position: i,
      flow_count: members.get(g.id)!.length,
      flows: members.get(g.id)!,
    })),
    ungrouped: { flow_count: ungrouped.length, flows: ungrouped },
  };
}

