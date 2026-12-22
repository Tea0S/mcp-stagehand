import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isLossyId, parseJsonKeepSnowflakes } from "../json.js";
import {
  applySettingsPatch,
  bindToSurface,
  buildPackFromSystem,
  owningSurface,
  previewPackPlan,
  saveLibraryVersion,
  stripPackSnowflakes,
  type FlowRow,
  type SettingDef,
  type SurfaceRow,
} from "./packSystems.js";

const CHANNEL = "1499558589281599664";
const ROLE = "1499558587649757330";

describe("snowflake-safe JSON", () => {
  it("keeps unquoted 17–20 digit ids exact and leaves strings and small numbers alone", () => {
    const data = parseJsonKeepSnowflakes<Record<string, unknown>>(
      `{"channel": ${CHANNEL}, "quoted": "${ROLE}", "n": 42, "f": 1.5, "neg": -3, "s": "a ${CHANNEL} b", "list": [${CHANNEL}, 7]}`
    );
    assert.equal(data.channel, CHANNEL);
    assert.equal(data.quoted, ROLE);
    assert.equal(data.n, 42);
    assert.equal(data.f, 1.5);
    assert.equal(data.neg, -3);
    assert.equal(data.s, `a ${CHANNEL} b`);
    assert.deepEqual(data.list, [CHANNEL, 7]);
  });

  it("handles escaped quotes inside strings", () => {
    const data = parseJsonKeepSnowflakes<Record<string, unknown>>(`{"t": "say \\"hi\\" 123", "id": ${CHANNEL}}`);
    assert.equal(data.t, 'say "hi" 123');
    assert.equal(data.id, CHANNEL);
  });

  it("flags ids that already lost precision", () => {
    assert.equal(isLossyId(1499558589281599664), true);
    assert.equal(isLossyId(42), false);
    assert.equal(isLossyId(CHANNEL), false);
  });
});

const DEFS: SettingDef[] = [
  { key: "results_channel", kind: "channel", label: "Results", default: "" },
  { key: "staff_role", kind: "roles", label: "Staff", default: "" },
  { key: "bag_reduce", kind: "number", label: "Bag", min: 1, max: 10, default: "2" },
  { key: "feed_dice", kind: "dice", label: "Dice", default: "1d20" },
  {
    key: "auto_enroll",
    label: "Auto",
    default: "off",
    options: [
      { value: "off", label: "Off" },
      { value: "on", label: "On" },
    ],
  },
  { key: "tiers", kind: "table", label: "Tiers", default: '{"bands":[{"id":"1","label":"Established"}]}' },
];

describe("system settings", () => {
  it("validates against the pack's definitions and keeps ids as strings", () => {
    const res = applySettingsPatch(DEFS, { auto_enroll: "off" }, {
      results_channel: `<#${CHANNEL}>`,
      staff_role: [ROLE, ROLE],
      bag_reduce: "40",
      feed_dice: "1 d20",
      tiers: { bands: [{ id: "1", label: "Est", scene_rate: 1 }] },
    });
    assert.deepEqual(res.errors, []);
    assert.equal(res.settings.results_channel, CHANNEL);
    assert.equal(res.settings.staff_role, ROLE);
    assert.equal(res.settings.bag_reduce, "10");
    assert.equal(res.settings.feed_dice, "1d20");
    assert.equal(JSON.parse(res.settings.tiers!).bands[0].scene_rate, 1);
    assert.equal(res.settings.auto_enroll, "off");
    assert.ok(!res.changed.includes("auto_enroll"));
  });

  it("rejects unknown keys, bad choices, lossy numeric ids and empty tables", () => {
    const res = applySettingsPatch(DEFS, {}, {
      nope: "x",
      auto_enroll: "maybe",
      results_channel: 1499558589281599664,
      tiers: '{"bands":[]}',
    });
    assert.equal(res.errors.length, 4);
    assert.deepEqual(res.changed, []);
  });

  it("custom tabs with no definitions accept free text keys", () => {
    const res = applySettingsPatch([], undefined, { mode: "fast" });
    assert.deepEqual(res.settings, { mode: "fast" });
  });
});

const flow = (id: string, extra: Partial<FlowRow> = {}, root = ""): FlowRow => ({
  id,
  name: id,
  nodes: root ? [{ kind: "event", type: "custom_slash_command", config: { command_root: root } }] : [],
  ...extra,
});

describe("ownership and bindings", () => {
  const hunger: SurfaceRow = { id: "pack:hunger-neglect-clocks:hunger", packId: "hunger-neglect-clocks", commandRoot: "hunger", widgets: [] };
  const custom: SurfaceRow = {
    id: "custom:x",
    commandRoot: "",
    widgets: [{ type: "flowActions", flowIds: ["shared"] }],
    jobs: [{ id: "auto", label: "Automation" }],
  };

  it("matches the bot: Flow list, then pack stamp, then command root", () => {
    const surfaces = [hunger, custom];
    assert.equal(owningSurface(surfaces, flow("shared", { pack_id: "hunger-neglect-clocks" }))?.id, "custom:x");
    assert.equal(owningSurface(surfaces, flow("a", { pack_id: "hunger-neglect-clocks" }))?.id, hunger.id);
    assert.equal(owningSurface(surfaces, flow("b", {}, "hunger"))?.id, hunger.id);
    assert.equal(owningSurface(surfaces, flow("c")), null);
  });

  it("binding moves a Flow so exactly one tab lists it, and adds records", () => {
    const { surfaces, movedFrom } = bindToSurface([hunger, custom], hunger.id, {
      flowIds: ["shared"],
      meterIds: ["hunger"],
      trackerNames: ["Hunger Tide"],
    });
    assert.deepEqual(movedFrom, ["custom:x"]);
    const h = surfaces.find((s) => s.id === hunger.id)!;
    assert.deepEqual(h.widgets!.find((w) => w.type === "flowActions")!.flowIds, ["shared"]);
    const rec = h.widgets!.find((w) => w.type === "systemRecords")!;
    assert.deepEqual(rec.meterIds, ["hunger"]);
    assert.deepEqual(rec.trackerNames, ["Hunger Tide"]);
    assert.deepEqual(surfaces.find((s) => s.id === "custom:x")!.widgets![0]!.flowIds, []);
    assert.equal(owningSurface(surfaces, flow("shared"))?.id, hunger.id);

    const removed = bindToSurface(surfaces, hunger.id, { flowIds: ["shared"], meterIds: ["hunger"], remove: true });
    const h2 = removed.surfaces.find((s) => s.id === hunger.id)!;
    assert.deepEqual(h2.widgets!.find((w) => w.type === "flowActions")!.flowIds, []);
    assert.deepEqual(h2.widgets!.find((w) => w.type === "systemRecords")!.meterIds, []);
  });
});

describe("export and library", () => {
  const surface: SurfaceRow = {
    id: "pack:hunger-neglect-clocks:hunger",
    packId: "hunger-neglect-clocks",
    label: "Hunger",
    settings: { results_channel: CHANNEL, bag_reduce: "3" },
    widgets: [{ type: "meterRoster", meterId: "hunger", valueField: "hunger" }],
  };

  it("exports live config as a pack with ids stripped and muse values left out", () => {
    const pack = buildPackFromSystem({
      surface,
      defs: DEFS,
      flows: [flow("hunger-feed", { pack_hash: "abc", nodes: [{ kind: "action", type: "channel_message", config: { channel_id: CHANNEL } }] })],
      meters: [{ id: "hunger", name: "Hunger", fields: [{ key: "hunger", max: 10 }], subjectCount: 12, activity: { rules: [{ channels: [CHANNEL] }] } }],
      trackers: [{ id: "t1", name: "Clock", message: "tick", channelId: CHANNEL, lastPostedAt: "x" }],
      packId: "guild-hunger-neglect-clocks",
      version: "2.0.1",
    });
    const stripped = stripPackSnowflakes(pack) as Record<string, any>;
    assert.equal(stripped.flows[0].pack_hash, undefined);
    assert.equal(stripped.flows[0].nodes[0].config.channel_id, "");
    assert.equal(stripped.meters[0].subjectCount, undefined);
    assert.deepEqual(stripped.meters[0].activity.rules[0].channels, []);
    assert.equal(stripped.trackers[0].channelId, undefined);
    assert.equal(stripped.trackers[0].id, undefined);
    const defs = Object.fromEntries(stripped.surface.settings.map((d: SettingDef) => [d.key, d.default]));
    assert.equal(defs.bag_reduce, "3");
    assert.equal(defs.results_channel, "");
    assert.equal(stripped.surface.id, "hunger");
  });

  it("library versions add a head, then bump latest without dropping old versions", () => {
    const pack = { id: "guild-h", name: "H", engines: "Flows", version: "1.0.0", flows: [] };
    const first = saveLibraryVersion([], pack, {});
    assert.equal(first.head.latestVersion, "1.0.0");
    const draft = saveLibraryVersion(first.packs, { ...pack, version: "1.1.0" }, { draft: true });
    assert.equal(draft.head.latestVersion, "1.0.0");
    const second = saveLibraryVersion(draft.packs, { ...pack, version: "1.2.0" }, {});
    assert.equal(second.head.latestVersion, "1.2.0");
    assert.deepEqual(
      (second.head.versions as { version: string }[]).map((v) => v.version),
      ["1.0.0", "1.1.0", "1.2.0"]
    );
    assert.equal(second.packs.length, 1);
  });
});

describe("install / upgrade preview", () => {
  const pack = {
    id: "hunger-neglect-clocks",
    version: "2.0.0",
    commandRoot: "hunger",
    recipes: ["hunger.meter", "hunger-feed", "hunger-texts"],
    settings: DEFS,
    retires: { flows: ["hunger-tide-announce"], trackers: ["Hunger Tide"] },
    rescales: [{ meterId: "hunger", field: "hunger", fromMax: 5, toMax: 10 }],
  };

  it("hand-built beta: keeps pieces, turns old accrual off, offers opt-in rescale, never turns auto-enroll on", () => {
    const plan = previewPackPlan({
      pack,
      surfaces: [{ id: "pack:hunger-neglect-clocks:hunger", packId: "hunger-neglect-clocks", installedVersion: "1.1.0", settings: { auto_enroll: "off" } }],
      installs: {},
      flows: [flow("hunger-feed", {}, "hunger"), flow("hunger-tide-announce"), flow("other", {}, "hunger")],
      meters: [{ id: "hunger", fields: [{ key: "hunger", max: 5 }], subjectCount: 30 }],
      trackers: [{ id: "t", name: "Hunger Tide", enabled: true }],
    }) as Record<string, any>;
    assert.equal(plan.mode, "upgrade");
    assert.equal(plan.installRecord, false);
    assert.deepEqual(plan.flows.map((f: any) => [f.id, f.action]), [
      ["hunger-feed", "keep"],
      ["hunger-texts", "add"],
    ]);
    assert.equal(plan.meters[0].action, "keep");
    assert.deepEqual(plan.retired.map((r: any) => r.action), ["turn_off", "turn_off"]);
    assert.equal(plan.rescales[0].applies, true);
    assert.equal(plan.rescales[0].action, "opt_in");
    assert.equal(plan.settings.find((s: any) => s.key === "auto_enroll").value, "off");
    assert.deepEqual(plan.commandRootClashes.map((c: any) => c.id), ["other"]);
  });

  it("fresh server: install mode, everything added, nothing retired", () => {
    const plan = previewPackPlan({ pack, surfaces: [], installs: {}, flows: [], meters: [], trackers: [] }) as Record<string, any>;
    assert.equal(plan.mode, "install");
    assert.ok(plan.flows.every((f: any) => f.action === "add"));
    assert.equal(plan.meters[0].action, "add");
    assert.deepEqual(plan.retired, []);
    assert.deepEqual(plan.rescales, []);
  });
});
