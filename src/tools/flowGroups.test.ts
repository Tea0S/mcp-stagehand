import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { StagehandClient } from "../client.js";
import {
  addGroup,
  moveFlows,
  normalizeGroups,
  removeGroup,
  renameGroup,
  reorderGroups,
  resolveGroup,
  summarizeGroups,
  type FlowGroup,
} from "./flowGroups.js";
import { flowGroupsHandler, flowUpsertHandler, flowsListHandler, type FlowGraph } from "./flows.js";

const NODE = { id: "e", kind: "event", type: "custom_slash_command", config: { command_name: "x" } };

function flow(id: string, group_id?: string): FlowGraph {
  return { id, name: id.toUpperCase(), nodes: [NODE], edges: [], ...(group_id ? { group_id } : {}) };
}

const GROUPS: FlowGroup[] = [
  { id: "g1", name: "Grimoire" },
  { id: "g2", name: "Economy" },
];

describe("flow group helpers", () => {
  it("normalizes like the dashboard", () => {
    assert.deepEqual(normalizeGroups([{ id: " a ", name: "" }, { name: "B" }, null, "x"]), [
      { id: "a", name: "Group" },
      { id: "group-1", name: "B" },
    ]);
    assert.deepEqual(normalizeGroups(undefined), []);
  });

  it("resolves by id, then case-insensitive name, and refuses ambiguous names", () => {
    assert.equal(resolveGroup(GROUPS, "g2")?.name, "Economy");
    assert.equal(resolveGroup(GROUPS, "grimoire")?.id, "g1");
    assert.equal(resolveGroup(GROUPS, "nope"), null);
    assert.throws(() => resolveGroup([...GROUPS, { id: "g3", name: "ECONOMY" }], "economy"), /Several groups/);
  });

  it("adds a group, reusing one with the same name", () => {
    const made = addGroup(GROUPS, " Hunger ", () => "new");
    assert.equal(made.created, true);
    assert.deepEqual(made.group, { id: "new", name: "Hunger" });
    assert.equal(made.groups.length, 3);
    const again = addGroup(GROUPS, "economy", () => "dup");
    assert.equal(again.created, false);
    assert.equal(again.group.id, "g2");
    assert.throws(() => addGroup(GROUPS, "  "), /required/);
  });

  it("renames by name or id", () => {
    assert.equal(renameGroup(GROUPS, "Economy", "Shops")[1].name, "Shops");
    assert.throws(() => renameGroup(GROUPS, "missing", "X"), /Group not found/);
  });

  it("deleting a group moves its Flows to Ungrouped without deleting them", () => {
    const out = removeGroup(GROUPS, [flow("a", "g1"), flow("b", "g2"), flow("c")], "Grimoire");
    assert.deepEqual(out.groups.map((g) => g.id), ["g2"]);
    assert.deepEqual(out.ungrouped, ["a"]);
    assert.equal(out.flows.length, 3);
    assert.equal("group_id" in out.flows[0], false);
    assert.equal(out.flows[1].group_id, "g2");
  });

  it("reorders listed groups first and keeps the rest", () => {
    const three = [...GROUPS, { id: "g3", name: "Hunger" }];
    assert.deepEqual(reorderGroups(three, ["Hunger", "g1"]).map((g) => g.id), ["g3", "g1", "g2"]);
    assert.throws(() => reorderGroups(three, ["nope"]), /Group not found/);
  });

  it("moves Flows in and out of folders and rejects unknown ids", () => {
    const flows = [flow("a"), flow("b", "g1")];
    assert.equal(moveFlows(flows, ["a"], "g2")[0].group_id, "g2");
    assert.equal("group_id" in moveFlows(flows, ["b"], null)[1], false);
    assert.throws(() => moveFlows(flows, ["zzz"], "g1"), /Unknown Flow ids: zzz/);
    assert.throws(() => moveFlows(flows, [], "g1"), /flow_ids is required/);
  });

  it("summarizes, treating stale group ids as Ungrouped", () => {
    const s = summarizeGroups(GROUPS, [flow("a", "g1"), flow("b", "gone")]);
    assert.equal(s.groups[0].flow_count, 1);
    assert.equal(s.groups[1].flow_count, 0);
    assert.deepEqual(s.ungrouped.flows.map((f) => f.id), ["b"]);
  });
});

function fakeClient(advanced: Record<string, unknown>) {
  const writes: Array<Record<string, unknown>> = [];
  const client = {
    resolveGuildId: (g?: string | null) => g || "123",
    resolveActorId: (a?: string | null) => a || "456",
    surfaceQuery: () => ({}),
    getJson: async () => ({ config: { iftttAdvanced: advanced } }),
    postJson: async (_path: string, body: Record<string, unknown>) => {
      writes.push(body.guild_payload as Record<string, unknown>);
      return { ok: true };
    },
  } as unknown as StagehandClient;
  return { client, writes };
}

function body(res: { content?: Array<{ text?: string }>; isError?: boolean }) {
  assert.notEqual(res.isError, true, res.content?.[0]?.text);
  return JSON.parse(res.content?.[0]?.text ?? "{}");
}

describe("flow group actions", () => {
  const start = () => ({ version: 1, groups: [...GROUPS], flows: [flow("a", "g1"), flow("b"), flow("c")] });

  it("groups lists folders without writing", async () => {
    const { client, writes } = fakeClient(start());
    const out = body(await flowGroupsHandler({ action: "groups" }, client));
    assert.equal(out.groups[0].name, "Grimoire");
    assert.deepEqual(out.ungrouped.flows.map((f: { id: string }) => f.id), ["b", "c"]);
    assert.equal(writes.length, 0);
  });

  it("group_create files Flows into the new folder", async () => {
    const { client, writes } = fakeClient(start());
    const out = body(await flowGroupsHandler({ action: "group_create", name: "Hunger", flow_ids: ["b", "c"] }, client));
    assert.equal(out.created, true);
    const saved = writes[0] as { groups: FlowGroup[]; flows: FlowGraph[] };
    const hunger = saved.groups.find((g) => g.name === "Hunger")!;
    assert.deepEqual(saved.flows.filter((f) => f.group_id === hunger.id).map((f) => f.id), ["b", "c"]);
  });

  it("group_create with an existing name and no Flows is a no-op", async () => {
    const { client, writes } = fakeClient(start());
    const out = body(await flowGroupsHandler({ action: "group_create", name: "economy" }, client));
    assert.equal(out.created, false);
    assert.equal(writes.length, 0);
  });

  it("group_move to ungrouped and group_delete keep every Flow", async () => {
    const { client, writes } = fakeClient(start());
    body(await flowGroupsHandler({ action: "group_move", flow_id: "a", group: "ungrouped" }, client));
    assert.equal("group_id" in (writes[0].flows as FlowGraph[])[0], false);
    body(await flowGroupsHandler({ action: "group_delete", group: "Grimoire" }, client));
    assert.equal((writes[1].flows as FlowGraph[]).length, 3);
    assert.deepEqual((writes[1].groups as FlowGroup[]).map((g) => g.id), ["g2"]);
  });

  it("group_move without a group is an error, not a silent ungroup", async () => {
    const { client, writes } = fakeClient(start());
    const res = await flowGroupsHandler({ action: "group_move", flow_ids: ["a"] }, client);
    assert.equal(res.isError, true);
    assert.equal(writes.length, 0);
  });

  it("group_rename and group_reorder save", async () => {
    const { client, writes } = fakeClient(start());
    body(await flowGroupsHandler({ action: "group_rename", group: "g2", name: "Shops" }, client));
    assert.equal((writes[0].groups as FlowGroup[])[1].name, "Shops");
    body(await flowGroupsHandler({ action: "group_reorder", order: ["Economy"] }, client));
    assert.deepEqual((writes[1].groups as FlowGroup[]).map((g) => g.id), ["g2", "g1"]);
  });

  it("list shows group names", async () => {
    const { client } = fakeClient(start());
    const out = body(await flowsListHandler({}, client));
    assert.equal(out.flows[0].group_name, "Grimoire");
    assert.equal(out.groups[0].flow_count, 1);
  });
});

describe("upsert with groups", () => {
  const start = () => ({ version: 1, groups: [...GROUPS], flows: [flow("a", "g1")] });

  it("keeps the current folder when no group is given", async () => {
    const { client, writes } = fakeClient(start());
    body(await flowUpsertHandler({ flow: { ...flow("a"), name: "Renamed" } }, client));
    const saved = (writes[0].flows as FlowGraph[])[0];
    assert.equal(saved.group_id, "g1");
    assert.equal(saved.name, "Renamed");
  });

  it("args.group by name files the Flow and creates a missing folder", async () => {
    const { client, writes } = fakeClient(start());
    body(await flowUpsertHandler({ flow: flow("b"), group: "Economy" }, client));
    assert.equal((writes[0].flows as FlowGraph[])[1].group_id, "g2");
    const out = body(await flowUpsertHandler({ flow: flow("c"), group: "Hunger" }, client));
    assert.equal(out.group_created.name, "Hunger");
    assert.equal((writes[1].flows as FlowGraph[]).at(-1)!.group_id, out.group_created.id);
  });

  it("args.group null takes the Flow out of its folder", async () => {
    const { client, writes } = fakeClient(start());
    body(await flowUpsertHandler({ flow: flow("a"), group: null }, client));
    assert.equal("group_id" in (writes[0].flows as FlowGraph[])[0], false);
  });

  it("flow.group_id accepts a name and rejects unknown folders", async () => {
    const { client, writes } = fakeClient(start());
    body(await flowUpsertHandler({ flow: { ...flow("b"), group_id: "economy" } }, client));
    assert.equal((writes[0].flows as FlowGraph[])[1].group_id, "g2");
    const bad = await flowUpsertHandler({ flow: { ...flow("b"), group_id: "nowhere" } }, client);
    assert.equal(bad.isError, true);
  });
});
