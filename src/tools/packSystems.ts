/**
 * System tabs (dashboard `packSurfaces`) and pack library tools for stagehand_packs.
 *
 * The dashboard owns pack apply/update; these actions read and edit the same guild
 * sections it writes (`packSurfaces`, `packLibrary`) and preview — never apply — an
 * install or upgrade. Ownership rules mirror the bot (`core/advanced_ifttt/system_settings.py`):
 * a Flow belongs to the tab whose Flow list names it, else the tab of its pack stamp,
 * else the tab sharing its slash command root. Discord ids are strings end to end.
 */
import type { StagehandClient } from "../client.js";
import { isLossyId } from "../json.js";
import { errText, okJson, type ToolResult } from "./types.js";

type Obj = Record<string, unknown>;

export type SurfaceRow = Obj & {
  id: string;
  label?: string;
  source?: string;
  packId?: string;
  installedVersion?: string;
  commandRoot?: string;
  settings?: Record<string, string>;
  /** Settings staff declared on the tab itself (custom tabs, or extras on a pack tab). */
  settingDefs?: SettingDef[];
  widgets?: Obj[];
  jobs?: Obj[];
};

export type SettingDef = Obj & {
  key: string;
  kind?: string;
  label?: string;
  default?: string;
  options?: { value: string; label?: string }[];
  min?: number;
  max?: number;
  maxLength?: number;
};

export type FlowRow = Obj & { id: string; name?: string; enabled?: boolean; pack_id?: string; nodes?: Obj[] };

const SETTING_KEY = /^[a-z0-9_]{1,40}$/;
const SNOWFLAKE = /^\d{5,25}$/;
const WIDGET_TYPES = new Set([
  "intro",
  "heading",
  "callout",
  "stats",
  "discordPreview",
  "meter",
  "tracker",
  "claimsPool",
  "flowActions",
  "openEngine",
  "systemHealth",
  "systemSummary",
  "systemRecords",
  "settings",
  "meterRoster",
  "meterConfig",
]);
const VALUE_KINDS = new Set(["number", "channel", "channels", "role", "roles", "tags", "dice", "table"]);

function obj(v: unknown): Obj {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {};
}

function clean(v: unknown): string {
  return String(v ?? "").trim().toLowerCase();
}

// ---------------------------------------------------------------------------
// Ownership (same order as the bot's owning_surface)
// ---------------------------------------------------------------------------

export function flowCommandRoot(flow: FlowRow): string {
  for (const node of flow.nodes || []) {
    if (clean(node.kind) !== "event" || clean(node.type) !== "custom_slash_command") continue;
    return clean(obj(node.config).command_root);
  }
  return "";
}

export function listedFlowIds(surface: SurfaceRow): Set<string> {
  const out = new Set<string>();
  for (const w of surface.widgets || []) {
    if (w.type !== "flowActions") continue;
    for (const id of (w.flowIds as unknown[]) || []) if (clean(id)) out.add(clean(id));
  }
  return out;
}

export function owningSurface(surfaces: SurfaceRow[], flow: FlowRow): SurfaceRow | null {
  const fid = clean(flow.id);
  if (fid) for (const s of surfaces) if (listedFlowIds(s).has(fid)) return s;
  const pack = clean(flow.pack_id);
  if (pack) for (const s of surfaces) if (clean(s.packId) === pack) return s;
  const root = flowCommandRoot(flow);
  if (root) for (const s of surfaces) if (clean(s.commandRoot) === root) return s;
  return null;
}

export function memberFlows(surfaces: SurfaceRow[], surface: SurfaceRow, flows: FlowRow[]): FlowRow[] {
  return flows.filter((f) => owningSurface(surfaces, f)?.id === surface.id);
}

export function surfaceRecordRefs(surface: SurfaceRow): { meterIds: string[]; trackerNames: string[]; poolIds: string[] } {
  const meters = new Set<string>();
  const trackers = new Set<string>();
  const pools = new Set<string>();
  for (const w of surface.widgets || []) {
    if (typeof w.meterId === "string" && w.meterId.trim()) meters.add(w.meterId.trim());
    if (typeof w.trackerName === "string" && w.trackerName.trim()) trackers.add(w.trackerName.trim());
    if (typeof w.poolId === "string" && w.poolId.trim()) pools.add(w.poolId.trim());
    if (w.type === "systemRecords") {
      for (const m of (w.meterIds as unknown[]) || []) if (String(m ?? "").trim()) meters.add(String(m).trim());
      for (const t of (w.trackerNames as unknown[]) || []) if (String(t ?? "").trim()) trackers.add(String(t).trim());
      for (const p of (w.poolIds as unknown[]) || []) if (String(p ?? "").trim()) pools.add(String(p).trim());
    }
  }
  return { meterIds: [...meters], trackerNames: [...trackers], poolIds: [...pools] };
}

// ---------------------------------------------------------------------------
// Settings (same rules as the dashboard's cleanValueSetting / resolveSurfaceSettings)
// ---------------------------------------------------------------------------

function idText(raw: unknown): string | { error: string } {
  if (isLossyId(raw)) return { error: "Discord ids must be sent as strings (this number lost precision)." };
  if (Array.isArray(raw)) {
    for (const v of raw) if (isLossyId(v)) return { error: "Discord ids must be sent as strings (a number lost precision)." };
    return raw.map((v) => String(v ?? "")).join(",");
  }
  return raw == null ? "" : String(raw);
}

/** Normalised stored value, or an error a caller can act on. */
export function cleanSettingValue(def: SettingDef, raw: unknown): { value: string } | { error: string } {
  const kind = String(def.kind || "choice");
  if (kind === "text") {
    const text = String(raw ?? "");
    const max = typeof def.maxLength === "number" ? def.maxLength : 2000;
    if (text.length > max) return { error: `${def.key}: at most ${max} characters.` };
    return { value: text };
  }
  if (!VALUE_KINDS.has(kind)) {
    const v = String(raw ?? "");
    const ok = (def.options || []).some((o) => o.value === v);
    return ok
      ? { value: v }
      : { error: `${def.key}: pick one of ${(def.options || []).map((o) => o.value).join(" | ")}.` };
  }
  if (kind === "table") {
    const parsed = typeof raw === "string" ? safeParse(raw) : raw;
    const bands = obj(parsed).bands;
    if (!Array.isArray(bands) || !bands.length) return { error: `${def.key}: a table needs {"bands":[…]}.` };
    return { value: JSON.stringify(parsed) };
  }
  const text = idText(raw);
  if (typeof text !== "string") return text;
  if (kind === "number") {
    const t = text.trim();
    if (!/^-?\d+$/.test(t)) return { error: `${def.key}: a whole number.` };
    let n = Number(t);
    if (typeof def.min === "number") n = Math.max(def.min, n);
    if (typeof def.max === "number") n = Math.min(def.max, n);
    return { value: String(n) };
  }
  if (kind === "dice") {
    const t = text.trim().toLowerCase().replace(/\s+/g, "");
    return /^\d*d\d+([+-]\d+)?$/.test(t) ? { value: t } : { error: `${def.key}: dice like 1d20.` };
  }
  const strip = (p: string) => p.trim().replace(/^<[#@&]+(\d+)>$/, "$1");
  if (kind === "channel" || kind === "role") {
    const t = strip(text);
    return t === "" || SNOWFLAKE.test(t) ? { value: t } : { error: `${def.key}: one ${kind} id (digits).` };
  }
  const ids = text.split(/[\s,]+/).map(strip).filter(Boolean);
  if (ids.some((id) => !SNOWFLAKE.test(id))) return { error: `${def.key}: ${kind} ids (digits, comma separated).` };
  return { value: [...new Set(ids)].join(",") };
}

function safeParse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * Merge `patch` into the tab's settings. Keys must be declared by the tab's pack when it
 * declares any; custom tabs (no definitions) accept any `a-z0-9_` key as text.
 */
export function applySettingsPatch(
  defs: SettingDef[],
  current: Record<string, string> | undefined,
  patch: Obj
): { settings: Record<string, string>; changed: string[]; errors: string[] } {
  const byKey = new Map(defs.map((d) => [d.key, d]));
  const out: Record<string, string> = { ...(current || {}) };
  const changed: string[] = [];
  const errors: string[] = [];
  for (const [rawKey, raw] of Object.entries(patch)) {
    const key = rawKey.trim().toLowerCase();
    if (!SETTING_KEY.test(key)) {
      errors.push(`${rawKey}: setting keys are a-z, 0-9 and _.`);
      continue;
    }
    const def = byKey.get(key);
    if (!def && defs.length) {
      errors.push(`${key}: not a setting on this tab (known: ${[...byKey.keys()].join(", ")}).`);
      continue;
    }
    const res = cleanSettingValue(def || { key, kind: "text" }, raw);
    if ("error" in res) {
      errors.push(res.error);
      continue;
    }
    if (out[key] !== res.value) changed.push(key);
    out[key] = res.value;
  }
  return { settings: out, changed, errors };
}

/** Settings with every declared key filled (current value, else default) — what Flows read. */
export function effectiveSettings(defs: SettingDef[], current: Record<string, string> | undefined): Record<string, string> {
  const out: Record<string, string> = { ...(current || {}) };
  for (const d of defs) if (out[d.key] === undefined) out[d.key] = String(d.default ?? "");
  return out;
}

/** The pack's declared settings plus the tab's own (`surface.settingDefs`); pack keys win. */
export function mergeSettingDefs(packDefs: SettingDef[] | undefined, own: unknown): SettingDef[] {
  const out = [...(packDefs || [])];
  const seen = new Set(out.map((d) => d.key));
  for (const d of Array.isArray(own) ? (own as SettingDef[]) : []) {
    if (!d || typeof d !== "object" || seen.has(d.key)) continue;
    seen.add(d.key);
    out.push(d);
  }
  return out;
}

const TAB_SETTING_KINDS = new Set(["choice", "number", "text", "channel", "channels", "role", "roles", "dice", "table"]);
const TABLE_COLUMN = /^[a-z][a-z0-9_]{0,31}$/;
const MAX_TAB_SETTINGS = 24;

/** Problems with settings declared on a tab (`settingDefs`); empty when they save cleanly. */
export function validateSettingDefs(defs: unknown): string[] {
  if (!Array.isArray(defs)) return ["settingDefs must be an array."];
  const errors: string[] = [];
  if (defs.length > MAX_TAB_SETTINGS) errors.push(`A tab can have up to ${MAX_TAB_SETTINGS} settings.`);
  const seen = new Set<string>();
  defs.forEach((raw, i) => {
    const d = obj(raw);
    const key = String(d.key ?? "");
    const kind = String(d.kind ?? "choice");
    if (!SETTING_KEY.test(key)) errors.push(`settingDefs[${i}]: key must match a-z, 0-9, _ (max 40).`);
    else if (seen.has(key)) errors.push(`settingDefs[${i}]: duplicate key "${key}".`);
    seen.add(key);
    if (!String(d.label ?? "").trim()) errors.push(`settingDefs[${i}]: label required.`);
    if (!TAB_SETTING_KINDS.has(kind)) errors.push(`settingDefs[${i}]: kind must be one of ${[...TAB_SETTING_KINDS].join(", ")}.`);
    if (kind === "choice" && (!Array.isArray(d.options) || !d.options.length)) {
      errors.push(`settingDefs[${i}]: choice needs options [{value,label}].`);
    }
    if (kind === "table") {
      const fields = Array.isArray(obj(d.table).fields) ? (obj(d.table).fields as unknown[]) : [];
      if (!fields.length) errors.push(`settingDefs[${i}]: table needs table.fields [{key,label,kind:"number"|"text"|"color"}].`);
      if (fields.some((f) => !TABLE_COLUMN.test(String(obj(f).key ?? "")))) {
        errors.push(`settingDefs[${i}]: table column keys start with a letter and use a-z, 0-9, _.`);
      }
      if (!obj(d.table).ranges) errors.push(`settingDefs[${i}]: table needs table.ranges {label} — rows match by their ranges.`);
    }
  });
  return errors;
}

/**
 * Meter post rules that read a table on the exported tab (by tab id, or by the pack that installed it)
 * point at the new pack instead, so they find the tab the pack installs on another server.
 */
export function repointTableRefs(meter: Obj, surface: SurfaceRow, packId: string): Obj {
  const activity = obj(meter.activity);
  if (!Array.isArray(activity.rules)) return meter;
  const source = clean(surface.packId);
  const rules = (activity.rules as Obj[]).map((rule) => {
    const spec = obj(rule.posts_per_step_table);
    const onTab = String(spec.surface_id ?? "") === surface.id || (!spec.surface_id && source && clean(spec.pack_id) === source);
    if (!onTab) return rule;
    const { surface_id: _drop, ...rest } = spec;
    return { ...rule, posts_per_step_table: { ...rest, pack_id: packId } };
  });
  return { ...meter, activity: { ...activity, rules } };
}

// ---------------------------------------------------------------------------
// Layout + bindings
// ---------------------------------------------------------------------------

export function validateWidgets(widgets: unknown): string[] {
  if (!Array.isArray(widgets)) return ["widgets must be an array."];
  const errors: string[] = [];
  widgets.forEach((w, i) => {
    const t = String(obj(w).type || "");
    if (!WIDGET_TYPES.has(t)) errors.push(`widgets[${i}]: unknown type "${t}" (use ${[...WIDGET_TYPES].join(", ")}).`);
    const row = obj(w);
    if (["meter", "meterRoster", "meterConfig"].includes(t) && !String(row.meterId || "").trim()) {
      errors.push(`widgets[${i}]: ${t} needs meterId.`);
    }
    if (t === "meterRoster" && !String(row.valueField || "").trim()) errors.push(`widgets[${i}]: meterRoster needs valueField.`);
    if (t === "flowActions" && !Array.isArray(row.flowIds)) errors.push(`widgets[${i}]: flowActions needs flowIds [].`);
  });
  return errors;
}

/**
 * Add (or with `remove`, drop) Flows and records on a tab. Flows go on the tab's first Flow
 * list (created on the last page if missing) and are taken off every other tab's list, so
 * exactly one tab owns them. Meters / trackers go on the first systemRecords section.
 */
export function bindToSurface(
  surfaces: SurfaceRow[],
  surfaceId: string,
  opts: { flowIds?: string[]; meterIds?: string[]; trackerNames?: string[]; remove?: boolean }
): { surfaces: SurfaceRow[]; movedFrom: string[] } {
  const flowIds = (opts.flowIds || []).map((x) => String(x).trim()).filter(Boolean);
  const meterIds = (opts.meterIds || []).map((x) => String(x).trim()).filter(Boolean);
  const trackerNames = (opts.trackerNames || []).map((x) => String(x).trim()).filter(Boolean);
  const wanted = new Set(flowIds.map(clean));
  const movedFrom: string[] = [];
  const next = surfaces.map((s) => {
    const widgets = (s.widgets || []).map((w) => ({ ...w }));
    if (s.id !== surfaceId) {
      if (opts.remove || !wanted.size) return s;
      let touched = false;
      for (const w of widgets) {
        if (w.type !== "flowActions") continue;
        const before = (w.flowIds as unknown[]) || [];
        const kept = before.filter((id) => !wanted.has(clean(id)));
        if (kept.length !== before.length) {
          w.flowIds = kept;
          touched = true;
        }
      }
      if (touched) movedFrom.push(s.id);
      return touched ? { ...s, widgets } : s;
    }
    const lastJob = Array.isArray(s.jobs) && s.jobs.length ? String(obj(s.jobs[s.jobs.length - 1]).id || "") : "";
    if (flowIds.length) {
      let list = widgets.find((w) => w.type === "flowActions");
      if (!list && !opts.remove) {
        list = { type: "flowActions", title: "Flows", flowIds: [], ...(lastJob ? { job: lastJob } : {}) };
        widgets.push(list);
      }
      if (list) {
        const ids = ((list.flowIds as unknown[]) || []).map((x) => String(x));
        list.flowIds = opts.remove
          ? ids.filter((id) => !wanted.has(clean(id)))
          : [...ids, ...flowIds.filter((id) => !ids.some((x) => clean(x) === clean(id)))];
      }
    }
    if (meterIds.length || trackerNames.length) {
      let rec = widgets.find((w) => w.type === "systemRecords");
      if (!rec && !opts.remove) {
        rec = { type: "systemRecords", title: "Records", ...(lastJob ? { job: lastJob } : {}) };
        widgets.push(rec);
      }
      if (rec) {
        const merge = (key: "meterIds" | "trackerNames", vals: string[]) => {
          if (!vals.length) return;
          const cur = ((rec![key] as unknown[]) || []).map((x) => String(x));
          rec![key] = opts.remove ? cur.filter((x) => !vals.includes(x)) : [...cur, ...vals.filter((v) => !cur.includes(v))];
        };
        merge("meterIds", meterIds);
        merge("trackerNames", trackerNames);
      }
    }
    return { ...s, widgets, updatedAt: new Date().toISOString() };
  });
  return { surfaces: next, movedFrom };
}

// ---------------------------------------------------------------------------
// Export (stagehand_engines_pack_v1, the dashboard's Share your pack format)
// ---------------------------------------------------------------------------

const SNOWFLAKE_VALUE = /^\d{17,20}$/;
const SNOWFLAKE_MENTION = /<(?:@[!&]?|#)\d{17,20}>/g;

const DISCORD_CHANNEL_URL = /(https?:\/\/(?:ptb\.|canary\.)?discord(?:app)?\.com\/channels\/)\d{17,20}(\/)/gi;

/** Same as the dashboard's stripPackSnowflakes: a pack leaving a server arrives unbound. */
export function stripPackSnowflakes<T>(value: T): T {
  if (typeof value === "string") {
    const unbound = value.replace(DISCORD_CHANNEL_URL, "$1{guild_id}$2");
    return (SNOWFLAKE_VALUE.test(unbound.trim()) ? "" : unbound.replace(SNOWFLAKE_MENTION, "")) as T;
  }
  if (typeof value === "number") {
    return (Number.isInteger(value) && String(value).length >= 17 ? "" : value) as T;
  }
  if (Array.isArray(value)) {
    return value.map((v) => stripPackSnowflakes(v)).filter((v, i) => !(v === "" && value[i] !== "")) as T;
  }
  if (value && typeof value === "object") {
    const out: Obj = {};
    for (const [k, v] of Object.entries(value as Obj)) out[k] = stripPackSnowflakes(v);
    return out as T;
  }
  return value;
}

const METER_SEED_KEYS = ["id", "name", "fields", "thresholds", "historyLimit", "activity", "card", "ticks"];
const TRACKER_RUNTIME = /^(id|guild_?id|channel_?id|message_?id|last|next|created|updated|state|occurrence)/i;
const FLOW_RUNTIME = new Set(["pack_hash", "updated_at", "created_at"]);

export function meterSeed(meter: Obj): Obj {
  const out: Obj = {};
  for (const k of METER_SEED_KEYS) if (meter[k] !== undefined && meter[k] !== null) out[k] = meter[k];
  return out;
}

export function trackerSeed(tracker: Obj): Obj {
  const out: Obj = {};
  for (const [k, v] of Object.entries(tracker)) if (!TRACKER_RUNTIME.test(k) && v !== undefined) out[k] = v;
  return out;
}

export function flowSeed(flow: FlowRow): Obj {
  const out: Obj = {};
  for (const [k, v] of Object.entries(flow)) if (!FLOW_RUNTIME.has(k)) out[k] = v;
  return out;
}

/** Pool settings only — never live player claims. */
export function poolSeed(pool: Obj): Obj {
  const name = String(pool.name || pool.pool || "").trim();
  const settings = pool.settings && typeof pool.settings === "object" ? { ...(pool.settings as Obj) } : {};
  return { pool: name, settings };
}

const SNOWFLAKE_IN_TEXT = /(?<![\d.])\d{17,20}(?![\d.])/g;

/** Guild-specific Discord ids still left after stripping dedicated id fields. */
export function scanPackGuildRefs(value: unknown, path = "pack"): { path: string; value: string }[] {
  const hits: { path: string; value: string }[] = [];
  const walk = (node: unknown, at: string) => {
    if (typeof node === "string") {
      const found = node.match(SNOWFLAKE_IN_TEXT);
      if (found) hits.push({ path: at, value: found[0] });
      return;
    }
    if (typeof node === "number" && Number.isInteger(node) && String(node).length >= 17) {
      hits.push({ path: at, value: String(node) });
      return;
    }
    if (Array.isArray(node)) {
      node.forEach((item, i) => walk(item, `${at}[${i}]`));
      return;
    }
    if (node && typeof node === "object") {
      for (const [k, v] of Object.entries(node as Obj)) walk(v, `${at}.${k}`);
    }
  };
  walk(value, path);
  return hits;
}

export function buildPackFromSystem(input: {
  surface: SurfaceRow;
  defs: SettingDef[];
  flows: FlowRow[];
  meters: Obj[];
  trackers: Obj[];
  claimsPools?: Obj[];
  packId: string;
  name?: string;
  version: string;
  changelog?: string;
}): Obj {
  const s = input.surface;
  const current = effectiveSettings(input.defs, s.settings);
  const defs = input.defs.map((d) => ({ ...d, default: current[d.key] ?? d.default ?? "" }));
  const claimsPools = (input.claimsPools || []).map(poolSeed).filter((p) => p.pool);
  const engines = [
    input.meters.length || input.trackers.length ? "Trackers" : "",
    claimsPools.length ? "Claims" : "",
    input.flows.length ? "Flows" : "",
  ].filter(Boolean);
  return {
    id: input.packId,
    name: input.name || s.label || input.packId,
    blurb: String(s.blurb || ""),
    engines: engines.length ? engines.join(" · ") : "Custom",
    openKey: "packSurface",
    version: input.version,
    ...(input.changelog ? { changelog: input.changelog } : {}),
    flows: input.flows.map(flowSeed),
    meters: input.meters.map((m) => repointTableRefs(meterSeed(m), s, input.packId)),
    trackers: input.trackers.map(trackerSeed),
    ...(claimsPools.length ? { claimsPools } : {}),
    surface: {
      id: String(s.id).replace(/^pack:[^:]+:/, "").replace(/^custom:/, "custom-") || "surface",
      label: s.label || input.packId,
      ...(s.blurb ? { blurb: s.blurb } : {}),
      ...(s.icon ? { icon: s.icon } : {}),
      ...(s.accent ? { accent: s.accent } : {}),
      ...(s.jobs ? { jobs: s.jobs } : {}),
      widgets: s.widgets || [],
      ...(defs.length ? { settings: defs } : {}),
    },
  };
}

// ---------------------------------------------------------------------------
// Library (packLibrary heads + versions)
// ---------------------------------------------------------------------------

export function comparePackVersions(a: string, b: string): number {
  const pa = String(a || "0").split(".").map((x) => parseInt(x, 10) || 0);
  const pb = String(b || "0").split(".").map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d < 0 ? -1 : 1;
  }
  return 0;
}

export function bumpPatch(version: string): string {
  const [maj, min, pat] = String(version || "1.0.0").split(".").map((x) => parseInt(x, 10) || 0);
  return `${maj || 1}.${min || 0}.${(pat || 0) + 1}`;
}

const SEED_KEYS = ["trackers", "meters", "flows", "claimsPools", "panels", "surface"] as const;

/** Add or replace a version on a library head (new head when missing); latest = highest non-draft. */
export function saveLibraryVersion(
  packs: Obj[],
  pack: Obj,
  opts: { draft?: boolean; publisher?: string }
): { packs: Obj[]; head: Obj } {
  const id = String(pack.id);
  const version = String(pack.version);
  const row: Obj = { version, publishedAt: new Date().toISOString(), draft: Boolean(opts.draft) };
  if (pack.changelog) row.changelog = pack.changelog;
  for (const k of SEED_KEYS) if (pack[k] !== undefined) row[k] = pack[k];
  const existing = packs.find((p) => String(p.id) === id);
  const versions = [...((existing?.versions as Obj[]) || []).filter((v) => String(v.version) !== version), row].sort(
    (a, b) => comparePackVersions(String(a.version), String(b.version))
  );
  const published = versions.filter((v) => !v.draft);
  const latest = published.length ? published[published.length - 1]! : versions[versions.length - 1]!;
  const head: Obj = {
    ...(existing || {}),
    id,
    name: pack.name,
    blurb: pack.blurb || existing?.blurb || "",
    engines: pack.engines,
    openKey: existing?.openKey || pack.openKey || "packSurface",
    publisher: existing?.publisher || opts.publisher || "this server",
    tags: (existing?.tags as unknown[]) || ["community", "surface"],
    latestVersion: String(latest.version),
    versions,
    publishedAt: latest.publishedAt,
    draft: versions.every((v) => v.draft),
  };
  for (const k of SEED_KEYS) {
    if (latest[k] !== undefined) head[k] = latest[k];
    else delete head[k];
  }
  const next = existing ? packs.map((p) => (String(p.id) === id ? head : p)) : [...packs, head];
  return { packs: next, head };
}

// ---------------------------------------------------------------------------
// Install / upgrade preview (read only)
// ---------------------------------------------------------------------------

export type PreviewInput = {
  pack: {
    id: string;
    version: string;
    commandRoot?: string | null;
    recipes?: string[];
    settings?: SettingDef[];
    claimsPools?: { pool?: string }[];
    retires?: { flows?: string[]; trackers?: string[] };
    rescales?: { meterId: string; field: string; fromMax: number; toMax: number }[];
  };
  surfaces: SurfaceRow[];
  installs: Obj;
  flows: FlowRow[];
  meters: Obj[] | null;
  trackers: Obj[] | null;
  pools?: Obj[] | null;
};

export function previewPackPlan(input: PreviewInput): Obj {
  const { pack } = input;
  const recipes = pack.recipes || [];
  const flowIds = recipes.filter((r) => !r.includes("."));
  const meterIds = recipes.filter((r) => r.endsWith(".meter")).map((r) => r.slice(0, -6));
  const trackerNames = recipes.filter((r) => r.endsWith(".tracker")).map((r) => r.slice(0, -8));
  const surface = input.surfaces.find((s) => clean(s.packId) === clean(pack.id)) || null;
  const record = obj(input.installs[pack.id]);
  const items = obj(record.items);
  const hasRecord = Object.keys(items).length > 0;
  const flowById = new Map(input.flows.map((f) => [clean(f.id), f]));
  const mode = surface || flowIds.some((id) => flowById.has(clean(id))) ? "upgrade" : "install";

  const flowsOut = flowIds.map((id) => {
    const live = flowById.get(clean(id));
    if (!live) return { id, status: "missing", action: "add" };
    const owned = hasRecord && items[`flow:${clean(id)}`] !== undefined;
    return {
      id,
      status: owned ? "pack_installed" : "hand_built",
      enabled: live.enabled !== false,
      action: owned ? "replace_if_unchanged" : "keep",
      note: owned
        ? "Replaced only if staff haven't edited it since the pack wrote it; edited Flows are kept."
        : "No install record for this Flow, so the dashboard keeps your version (diverged).",
    };
  });

  const meterById = new Map((input.meters || []).map((m) => [clean(m.id), m]));
  const metersOut = meterIds.map((id) => {
    if (input.meters === null) return { id, status: "unavailable" };
    const live = meterById.get(clean(id));
    if (!live) return { id, status: "missing", action: "add" };
    const owned = hasRecord && items[`meter:${clean(id)}`] !== undefined;
    return {
      id,
      status: owned ? "pack_installed" : "hand_built",
      subjects: live.subjectCount ?? null,
      action: owned ? "replace_if_unchanged" : "keep",
      note: "Muse values (subjects) are never reset by an update.",
    };
  });

  const trackerByName = new Map((input.trackers || []).map((t) => [clean(t.name), t]));
  const trackersOut = trackerNames.map((name) =>
    input.trackers === null
      ? { name, status: "unavailable" }
      : trackerByName.has(clean(name))
        ? { name, status: "present", action: "keep_or_replace" }
        : { name, status: "missing", action: "add" }
  );

  const poolNames = [
    ...(pack.claimsPools || []).map((p) => String(p.pool || "").trim()),
    ...(pack.recipes || []).filter((r) => r.endsWith(".pool")).map((r) => r.slice(0, -5)),
  ].filter((name, i, all) => name && all.findIndex((x) => x.toLowerCase() === name.toLowerCase()) === i);
  const poolByName = new Map((input.pools || []).map((p) => [clean(p.name || p.pool), p]));
  const poolsOut = poolNames.map((name) => {
    if (input.pools === null) return { name, status: "unavailable" };
    const live = poolByName.get(clean(name));
    if (!live) return { name, status: "missing", action: "add", note: "Settings and field schema only. Player claims are never copied." };
    return {
      name,
      status: "present",
      claimCount: live.claimCount ?? null,
      action: mode === "upgrade" ? "update_settings_keep_claims" : "keep",
      note: "Existing player claims and their ids stay. An upgrade may refresh the pool settings and field schema.",
    };
  });

  const retired: Obj[] = [];
  if (mode === "upgrade") {
    for (const id of pack.retires?.flows || []) {
      const live = flowById.get(clean(id));
      if (live) retired.push({ kind: "flow", id, enabled: live.enabled !== false, action: live.enabled !== false ? "turn_off" : "already_off" });
    }
    for (const name of pack.retires?.trackers || []) {
      const live = trackerByName.get(clean(name));
      if (live) retired.push({ kind: "tracker", name, enabled: live.enabled !== false, action: live.enabled !== false ? "turn_off" : "already_off" });
    }
  }

  const rescales: Obj[] = [];
  for (const r of pack.rescales || []) {
    const live = meterById.get(clean(r.meterId));
    if (!live || mode !== "upgrade") continue;
    const field = ((live.fields as Obj[]) || []).find((f) => clean(f.key) === clean(r.field));
    const liveMax = field ? Number(field.max) : NaN;
    rescales.push({
      ...r,
      liveMax: Number.isFinite(liveMax) ? liveMax : null,
      applies: liveMax === r.fromMax,
      action: "opt_in",
      note:
        liveMax === r.fromMax
          ? `Optional: scale every muse's ${r.field} from 0–${r.fromMax} to 0–${r.toMax} (only when the meter is replaced).`
          : `Meter is already 0–${Number.isFinite(liveMax) ? liveMax : "?"}; no scaling needed.`,
    });
  }

  const current = surface?.settings || {};
  const settingsOut = (pack.settings || []).map((d) => ({
    key: d.key,
    kind: d.kind || "choice",
    status: current[d.key] !== undefined ? "kept" : "added_with_default",
    value: current[d.key] ?? d.default ?? "",
  }));

  const root = clean(pack.commandRoot);
  const rootClashes = root
    ? input.flows
        .filter((f) => flowCommandRoot(f) === root && !flowIds.some((id) => clean(id) === clean(f.id)))
        .map((f) => ({ id: f.id, name: f.name || f.id, pack_id: f.pack_id || null }))
    : [];

  const autoEnroll = settingsOut.find((s) => s.key === "auto_enroll");
  return {
    mode,
    packId: pack.id,
    targetVersion: pack.version,
    installedVersion: surface?.installedVersion || (record.version as string) || null,
    surface: surface ? { id: surface.id, label: surface.label || surface.id } : null,
    installRecord: hasRecord,
    flows: flowsOut,
    meters: metersOut,
    trackers: trackersOut,
    claimsPools: poolsOut,
    retired,
    rescales,
    settings: settingsOut,
    commandRootClashes: rootClashes,
    notes: [
      "Preview only — nothing was written. Apply in the StageHand dashboard (Systems & packs → Update / Turn on), then rebind channels and roles.",
      ...(hasRecord ? [] : mode === "upgrade" ? ["No install record: pieces built by hand are treated as yours and kept; the dashboard only adds what's missing."] : []),
      ...(retired.length ? ["Old pieces are turned off (not deleted) by default so old and new rules never both run."] : []),
      ...(rootClashes.length ? ["Other Flows already use this command root — check them before installing so commands don't collide."] : []),
      ...(autoEnroll ? [`auto_enroll would be "${autoEnroll.value}"; an update never turns it on.`] : []),
    ],
  };
}

// ---------------------------------------------------------------------------
// Handler
// ---------------------------------------------------------------------------

type GuildState = {
  config: Obj;
  surfacesCfg: Obj;
  surfaces: SurfaceRow[];
  library: Obj[];
  flows: FlowRow[];
};

async function readGuild(client: StagehandClient, guildId: string): Promise<GuildState> {
  const surface = await client.getJson<Obj>("/v1/stagehand/surface", client.surfaceQuery(guildId));
  const config = obj(surface.config);
  const surfacesCfg = obj(config.packSurfaces);
  const surfaces = (Array.isArray(surfacesCfg.surfaces) ? surfacesCfg.surfaces : []).filter(
    (s): s is SurfaceRow => Boolean(s && typeof s === "object" && String((s as Obj).id || "").trim())
  );
  const libRaw = config.packLibrary;
  const library = (Array.isArray(obj(libRaw).packs) ? (obj(libRaw).packs as Obj[]) : []).filter((p) => p && typeof p === "object");
  const advanced = obj(config.iftttAdvanced);
  const flows = (Array.isArray(advanced.flows) ? advanced.flows : []).filter(
    (f): f is FlowRow => Boolean(f && typeof f === "object" && String((f as Obj).id || "").trim())
  );
  return { config, surfacesCfg, surfaces, library, flows };
}

async function readMeters(client: StagehandClient, guildId: string): Promise<Obj[] | null> {
  try {
    const data = await client.getJson<Obj>(`/v1/stagehand/live/guilds/${guildId}/meters`);
    return Array.isArray(data.meters) ? (data.meters as Obj[]) : [];
  } catch {
    return null;
  }
}

async function readTrackers(client: StagehandClient, guildId: string): Promise<Obj[] | null> {
  try {
    const data = await client.getJson<Obj>(`/v1/stagehand/live/guilds/${guildId}/trackers`);
    return Array.isArray(data.trackers) ? (data.trackers as Obj[]) : [];
  } catch {
    return null;
  }
}

async function readClaimPools(client: StagehandClient, guildId: string): Promise<Obj[] | null> {
  try {
    const data = await client.getJson<Obj>(`/v1/stagehand/live/guilds/${guildId}/claims`, { include_claims: "false" });
    return Array.isArray(data.pools) ? (data.pools as Obj[]) : [];
  } catch {
    return null;
  }
}

async function officialPack(client: StagehandClient, packId: string): Promise<Obj | null> {
  try {
    const data = await client.getJson<Obj>("/v1/stagehand/catalog/packs", { pack_id: packId });
    const row = obj(data.pack);
    return row.id ? row : null;
  } catch {
    return null;
  }
}

function libraryLatest(head: Obj): Obj | null {
  const versions = (head.versions as Obj[]) || [];
  const published = versions.filter((v) => !v.draft);
  return published[published.length - 1] || versions[versions.length - 1] || null;
}

async function packSettingDefs(client: StagehandClient, state: GuildState, surface: SurfaceRow): Promise<SettingDef[]> {
  const packId = String(surface.packId || "").trim();
  if (!packId) return [];
  const lib = state.library.find((p) => String(p.id) === packId);
  if (lib) {
    const defs = obj(obj(libraryLatest(lib)).surface).settings;
    if (Array.isArray(defs)) return defs as SettingDef[];
  }
  const row = await officialPack(client, packId);
  return Array.isArray(row?.settings) ? (row!.settings as SettingDef[]) : [];
}

async function settingDefsFor(client: StagehandClient, state: GuildState, surface: SurfaceRow): Promise<SettingDef[]> {
  return mergeSettingDefs(await packSettingDefs(client, state, surface), surface.settingDefs);
}

async function writeSurfaces(client: StagehandClient, guildId: string, surfaces: SurfaceRow[]): Promise<unknown> {
  return client.postJson("/v1/stagehand/config/guild-update", {
    guild_id: guildId,
    section: "packSurfaces",
    guild_payload: { surfaces },
  });
}

function findSurface(state: GuildState, id: string): SurfaceRow | null {
  const want = id.trim();
  return state.surfaces.find((s) => s.id === want) || state.surfaces.find((s) => clean(s.packId) === clean(want)) || null;
}

function strList(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map((v) => (isLossyId(v) ? "" : String(v ?? "").trim())).filter(Boolean);
  if (typeof raw === "string") return raw.split(/[\s,|]+/).map((v) => v.trim()).filter(Boolean);
  return [];
}

function slugify(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "system";
}

function compactSurface(s: SurfaceRow, flows: FlowRow[], all: SurfaceRow[]): Obj {
  const refs = surfaceRecordRefs(s);
  return {
    id: s.id,
    label: s.label || s.id,
    source: s.source || null,
    packId: s.packId || null,
    installedVersion: s.installedVersion || null,
    commandRoot: s.commandRoot ?? null,
    pages: (s.jobs || []).map((j) => ({ id: j.id, label: j.label })),
    widgetCount: (s.widgets || []).length,
    settingKeys: Object.keys(s.settings || {}),
    flows: memberFlows(all, s, flows).map((f) => ({ id: f.id, name: f.name || f.id, enabled: f.enabled !== false })),
    meterIds: refs.meterIds,
    trackerNames: refs.trackerNames,
    poolIds: refs.poolIds,
  };
}

export const PACK_SYSTEM_ACTIONS = [
  "browse",
  "systems",
  "system_get",
  "system_upsert",
  "system_settings",
  "system_bind",
  "system_remove",
  "export",
  "library_save",
  "install_preview",
  "upgrade_preview",
] as const;

export async function packSystemsHandler(a: Obj, client: StagehandClient): Promise<ToolResult> {
  const action = String(a.action || "").trim();
  const guildId = client.resolveGuildId(typeof a.guild_id === "string" ? a.guild_id : null);
  const state = await readGuild(client, guildId);
  const surfaceId = String(a.surface_id || a.system_id || "").trim();

  if (action === "systems") {
    return okJson({ guildId, systems: state.surfaces.map((s) => compactSurface(s, state.flows, state.surfaces)) });
  }

  if (action === "install_preview" || action === "upgrade_preview") {
    const packId = String(a.pack_id || "").trim();
    if (!packId) return errText("pack_id required (see stagehand_packs with no action).");
    const lib = state.library.find((p) => String(p.id) === packId);
    let pack: PreviewInput["pack"] | null = null;
    if (lib) {
      const v = obj(libraryLatest(lib));
      pack = {
        id: packId,
        version: String(v.version || lib.latestVersion || ""),
        recipes: [
          ...((v.meters as Obj[]) || []).map((m) => `${m.id}.meter`),
          ...((v.trackers as Obj[]) || []).map((t) => `${t.name}.tracker`),
          ...((v.flows as Obj[]) || []).map((f) => String(f.id)),
        ],
        settings: (obj(v.surface).settings as SettingDef[]) || [],
        claimsPools: (v.claimsPools as { pool?: string }[]) || [],
      };
    } else {
      const row = await officialPack(client, packId);
      if (row) pack = row as unknown as PreviewInput["pack"];
    }
    if (!pack) return errText(`Unknown pack "${packId}".`);
    const [meters, trackers, pools] = await Promise.all([
      readMeters(client, guildId),
      readTrackers(client, guildId),
      readClaimPools(client, guildId),
    ]);
    return okJson(
      previewPackPlan({
        pack,
        surfaces: state.surfaces,
        installs: obj(state.surfacesCfg.installs),
        flows: state.flows,
        meters,
        trackers,
        pools,
      })
    );
  }

  if (action === "system_upsert") {
    const body = obj(a.surface && typeof a.surface === "object" ? a.surface : a);
    const id = String(body.id || surfaceId || "").trim();
    const existing = id ? findSurface(state, id) : null;
    if (id && !existing && !id.startsWith("custom:")) {
      return errText(`No system tab "${id}". New tabs get an id like custom:<slug> (omit id to make one).`);
    }
    if (body.widgets !== undefined) {
      const errs = validateWidgets(body.widgets);
      if (errs.length) return errText(errs.join("\n"));
    }
    if (body.settingDefs !== undefined) {
      const errs = validateSettingDefs(body.settingDefs);
      if (errs.length) return errText(errs.join("\n"));
    }
    const now = new Date().toISOString();
    if (!existing) {
      const label = String(body.label || "").trim();
      if (!label) return errText("label required for a new system tab.");
      const root = body.commandRoot !== undefined ? clean(body.commandRoot) : "";
      const row: SurfaceRow = {
        id: id || `custom:${slugify(label)}-${Date.now().toString(36)}`,
        source: "custom",
        label,
        ...(body.blurb ? { blurb: String(body.blurb) } : {}),
        ...(body.icon ? { icon: String(body.icon) } : {}),
        ...(body.accent ? { accent: String(body.accent) } : {}),
        ...(Array.isArray(body.jobs) ? { jobs: body.jobs as Obj[] } : {}),
        ...(Array.isArray(body.settingDefs) && body.settingDefs.length ? { settingDefs: body.settingDefs as SettingDef[] } : {}),
        commandRoot: root,
        widgets: (body.widgets as Obj[]) || [],
        installedAt: now,
      };
      await writeSurfaces(client, guildId, [...state.surfaces, row]);
      return okJson({ ok: true, created: true, system: row });
    }
    const patch: Obj = {};
    for (const k of ["label", "blurb", "icon", "accent", "jobs", "widgets", "settingDefs"]) if (body[k] !== undefined) patch[k] = body[k];
    if (body.commandRoot !== undefined) patch.commandRoot = clean(body.commandRoot);
    const layout = body.widgets !== undefined || body.jobs !== undefined;
    const row: SurfaceRow = {
      ...existing,
      ...patch,
      ...(layout && existing.packId ? { layoutCustomized: true } : {}),
      updatedAt: now,
    };
    await writeSurfaces(
      client,
      guildId,
      state.surfaces.map((s) => (s.id === existing.id ? row : s))
    );
    return okJson({
      ok: true,
      created: false,
      system: row,
      ...(layout && existing.packId ? { note: "Layout marked customized: pack updates keep this layout unless staff choose Replace layout." } : {}),
    });
  }

  if (!surfaceId && action !== "browse") return errText("surface_id required (see action=systems).");
  const surface = surfaceId ? findSurface(state, surfaceId) : null;
  if (!surface) return errText(`No system tab "${surfaceId}" on this server (see action=systems).`);

  if (action === "system_get") {
    const defs = await settingDefsFor(client, state, surface);
    const [meters, trackers, pools] = await Promise.all([
      readMeters(client, guildId),
      readTrackers(client, guildId),
      readClaimPools(client, guildId),
    ]);
    const refs = surfaceRecordRefs(surface);
    return okJson({
      system: surface,
      settingDefs: defs,
      effectiveSettings: effectiveSettings(defs, surface.settings),
      flows: memberFlows(state.surfaces, surface, state.flows).map((f) => ({
        id: f.id,
        name: f.name || f.id,
        enabled: f.enabled !== false,
        commandRoot: flowCommandRoot(f) || null,
        boundBy: listedFlowIds(surface).has(clean(f.id)) ? "flow_list" : clean(f.pack_id) === clean(surface.packId) ? "pack" : "command_root",
      })),
      meters:
        meters === null
          ? "unavailable (Trackers off or the bot is offline)"
          : meters.filter((m) => refs.meterIds.includes(String(m.id))).map((m) => ({ id: m.id, name: m.name, subjects: m.subjectCount ?? null })),
      trackers:
        trackers === null
          ? "unavailable"
          : trackers
              .filter((t) => refs.trackerNames.includes(String(t.name)))
              .map((t) => ({ id: t.id, name: t.name, enabled: t.enabled !== false })),
      claimsPools:
        pools === null
          ? "unavailable"
          : pools
              .filter((p) => refs.poolIds.some((id) => id.toLowerCase() === String(p.name || "").toLowerCase()))
              .map((p) => ({ name: p.name, claimCount: p.claimCount ?? null, settings: p.settings || {} })),
    });
  }

  if (action === "system_settings") {
    const patch = obj(a.settings);
    if (!Object.keys(patch).length) return errText('settings required, e.g. {"results_channel":"123…"} (ids as strings).');
    const defs = await settingDefsFor(client, state, surface);
    const res = applySettingsPatch(defs, surface.settings, patch);
    if (res.errors.length) return errText(res.errors.join("\n"));
    if (!res.changed.length) return okJson({ ok: true, changed: [], settings: effectiveSettings(defs, res.settings) });
    await writeSurfaces(
      client,
      guildId,
      state.surfaces.map((s) => (s.id === surface.id ? { ...s, settings: res.settings, updatedAt: new Date().toISOString() } : s))
    );
    const notes: string[] = [];
    if (res.changed.includes("auto_enroll") && res.settings.auto_enroll === "on") {
      notes.push("auto_enroll is on: its Flow must also be enabled for muses to be enrolled automatically.");
    }
    return okJson({ ok: true, changed: res.changed, settings: effectiveSettings(defs, res.settings), notes });
  }

  if (action === "system_bind") {
    const flowIds = strList(a.flow_ids);
    const meterIds = strList(a.meter_ids);
    const trackerNames = Array.isArray(a.tracker_names) ? a.tracker_names.map((t) => String(t).trim()).filter(Boolean) : strList(a.tracker_names);
    if (!flowIds.length && !meterIds.length && !trackerNames.length) {
      return errText("Pass flow_ids, meter_ids and/or tracker_names.");
    }
    const remove = a.remove === true || a.remove === "true";
    const known = new Set(state.flows.map((f) => clean(f.id)));
    const unknownFlows = flowIds.filter((id) => !known.has(clean(id)));
    if (unknownFlows.length && !remove) return errText(`Unknown Flow ids: ${unknownFlows.join(", ")} (see stagehand_flows action=list).`);
    if (meterIds.length && !remove) {
      const meters = await readMeters(client, guildId);
      const missing = meters ? meterIds.filter((id) => !meters.some((m) => clean(m.id) === clean(id))) : [];
      if (missing.length) return errText(`Unknown meter ids: ${missing.join(", ")} (see stagehand_trackers action=meters).`);
    }
    const res = bindToSurface(state.surfaces, surface.id, { flowIds, meterIds, trackerNames, remove });
    await writeSurfaces(client, guildId, res.surfaces);
    const after = res.surfaces.find((s) => s.id === surface.id)!;
    return okJson({
      ok: true,
      system: compactSurface(after, state.flows, res.surfaces),
      ...(res.movedFrom.length ? { movedFrom: res.movedFrom } : {}),
      notes: [
        "Flows on a system's Flow list read its settings as {setting_<key>} on every run.",
        ...(res.movedFrom.length ? ["Those Flows were taken off the other tabs' Flow lists so one tab owns them."] : []),
      ],
    });
  }

  if (action === "system_remove") {
    await writeSurfaces(
      client,
      guildId,
      state.surfaces.filter((s) => s.id !== surface.id)
    );
    return okJson({ ok: true, removed: surface.id, note: "Only the dashboard tab was removed; its Flows, meters and muse values are untouched." });
  }

  if (action === "export" || action === "library_save") {
    const defs = await settingDefsFor(client, state, surface);
    const [meters, trackers, pools] = await Promise.all([
      readMeters(client, guildId),
      readTrackers(client, guildId),
      readClaimPools(client, guildId),
    ]);
    const refs = surfaceRecordRefs(surface);
    const packMeterIds = (await officialPack(client, String(surface.packId || "")))?.recipes;
    const meterIds = new Set([
      ...refs.meterIds,
      ...(Array.isArray(packMeterIds) ? (packMeterIds as string[]).filter((r) => r.endsWith(".meter")).map((r) => r.slice(0, -6)) : []),
    ]);
    const flows = memberFlows(state.surfaces, surface, state.flows);
    const poolIds = new Set(refs.poolIds.map((id) => id.toLowerCase()));
    for (const flow of flows) {
      for (const node of flow.nodes || []) {
        const cfg = node && typeof node === "object" ? (node as Obj).config : null;
        const pool = cfg && typeof cfg === "object" ? String((cfg as Obj).pool || "").trim() : "";
        if (pool) poolIds.add(pool.toLowerCase());
      }
    }
    const lib = state.library;
    const defaultId = surface.packId && !String(surface.packId).startsWith("guild-") ? `guild-${surface.packId}` : String(surface.packId || `guild-${slugify(String(surface.label || "system"))}`);
    const packId = String(a.pack_id || defaultId).trim();
    const head = lib.find((p) => String(p.id) === packId);
    const version = String(a.version || (head ? bumpPatch(String(obj(head).latestVersion || "1.0.0")) : "1.0.0"));
    const pack = buildPackFromSystem({
      surface,
      defs,
      flows,
      meters: (meters || []).filter((m) => meterIds.has(String(m.id))),
      trackers: (trackers || []).filter((t) => refs.trackerNames.includes(String(t.name))),
      claimsPools: (pools || []).filter((p) => poolIds.has(String(p.name || "").toLowerCase())),
      packId,
      name: typeof a.name === "string" ? a.name : undefined,
      version,
      changelog: typeof a.changelog === "string" ? a.changelog : undefined,
    });
    const warnings = [
      ...(meters === null ? ["Meters couldn't be read (Trackers off or bot offline) — the pack has no meters."] : []),
      ...(trackers === null ? ["Trackers couldn't be read — the pack has no trackers."] : []),
      ...(pools === null ? ["Claims pools couldn't be read — the pack has no Claims lists."] : []),
    ];
    const exported = stripPackSnowflakes(pack);
    const unresolved = scanPackGuildRefs(exported);
    if (unresolved.length) {
      warnings.push(
        `Unresolved guild-specific Discord ids remain in ${unresolved.length} place${unresolved.length === 1 ? "" : "s"} (URLs, regex, or templates). Replace them with settings or {guild_id}/{channel_id} before publishing.`
      );
    }
    if (action === "export") {
      return okJson({
        schema: "stagehand_engines_pack_v1",
        exportedAt: new Date().toISOString(),
        pack: exported,
        ...(warnings.length ? { warnings } : {}),
        ...(unresolved.length ? { unresolvedGuildRefs: unresolved.slice(0, 40) } : {}),
        note: "Channels, roles and other Discord ids are stripped; staff rebind them after applying on another server. Live player claims are never exported.",
      });
    }
    if (head && comparePackVersions(version, String(head.latestVersion || "0.0.0")) < 0 && a.version) {
      return errText(`Version ${version} is older than the library's ${head.latestVersion}.`);
    }
    const saved = saveLibraryVersion(lib, exported, { draft: a.draft === true || a.draft === "true" });
    await client.postJson("/v1/stagehand/config/guild-update", {
      guild_id: guildId,
      section: "packLibrary",
      guild_payload: { packs: saved.packs },
    });
    return okJson({
      ok: true,
      packId,
      version,
      latestVersion: saved.head.latestVersion,
      draft: a.draft === true || a.draft === "true",
      counts: {
        flows: flows.length,
        meters: (pack.meters as Obj[]).length,
        trackers: (pack.trackers as Obj[]).length,
        claimsPools: Array.isArray(pack.claimsPools) ? (pack.claimsPools as Obj[]).length : 0,
      },
      ...(warnings.length ? { warnings } : {}),
      ...(unresolved.length ? { unresolvedGuildRefs: unresolved.slice(0, 40) } : {}),
      note: "Saved to this server's pack library (Advanced → Share your pack). Installed tabs get “Update available” and staff opt in.",
    });
  }

  return errText(`Unknown action "${action}". Use ${PACK_SYSTEM_ACTIONS.join(" | ")}.`);
}
