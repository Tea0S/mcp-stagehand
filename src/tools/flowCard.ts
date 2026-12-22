import { z } from "zod";
import { errText, okJson, type ToolResult } from "./types.js";

/**
 * Mirror of StageHand `core/layout/adapters/flow_card.py` — the Components V2 card on
 * Flow `channel_message` / `forum_thread_create` nodes (`config.card`).
 */

export const FLOW_CARD_NODE_TYPES = ["channel_message", "forum_thread_create"] as const;

export const FLOW_CARD_MAX_BLOCKS = 20;
const MAX_TEXT = 2000;
const MAX_HEADING = 200;
const MAX_FIELDS = 12;
const MAX_FIELD_LABEL = 100;
const MAX_FIELD_VALUE = 500;
const MAX_BUTTONS = 5;
const MAX_GALLERY = 10;
const MAX_URL = 512;
const METER_WIDTH = { default: 10, min: 3, max: 20, emojiMax: 10 } as const;

export const MUSE_STYLES = ["list", "thumbnails", "gallery"] as const;
export const SIZES = ["small", "medium", "large"] as const;
export const SPACINGS = ["small", "large"] as const;
export const METER_STYLES = ["bar", "blocks", "dots", "squares", "hearts", "custom"] as const;
export const SHOW_IF_OPS = ["filled", "empty", "equals", "not_equals", "contains", "gt", "gte", "lt", "lte"] as const;
const NUMERIC_OPS = new Set(["gt", "gte", "lt", "lte"]);

export const FLOW_CARD_BLOCKS = {
  heading: {
    summary: "Markdown heading.",
    keys: { text: "required", level: "1 | 2 | 3 (default 1)" },
    example: { type: "heading", text: "⭐ Level up!", level: 1 },
  },
  text: {
    summary: "Any Discord markdown. Use -# for small grey text.",
    keys: { text: "required" },
    example: { type: "text", text: "{user} fed **{selected_muses}**." },
  },
  fields: {
    summary: "Label / value rows (stat sheet). Rows whose value is blank after Variables are skipped.",
    keys: {
      items: `[{label, value}] up to ${MAX_FIELDS}`,
      inline: "true → one line joined with ·",
    },
    example: {
      type: "fields",
      items: [
        { label: "Level", value: "{meter_level}" },
        { label: "XP", value: "{meter_xp}/{meter_xp_next}" },
      ],
    },
  },
  meter: {
    summary:
      "Progress bar from a number, e.g. **Hunger** ▰▰▰▱▱ 3/5. A value that isn't a number shows as plain text instead.",
    keys: {
      label: "optional",
      value: "required — usually a tracker Variable like {meter_hunger}",
      max: 'number or Variable (default "100")',
      style: `${METER_STYLES.join(" | ")} (default bar)`,
      width: `${METER_WIDTH.min}–${METER_WIDTH.max} segments (default ${METER_WIDTH.default}; squares/hearts cap at ${METER_WIDTH.emojiMax})`,
      fill: 'custom style only — filled glyph/emoji (default "■")',
      empty: 'custom style only — empty glyph/emoji (default "□")',
      show_numbers: "default true — appends value/max",
    },
    example: { type: "meter", label: "Hunger", value: "{meter_hunger}", max: "5", style: "blocks", width: 5 },
  },
  muses: {
    summary:
      "Muses with their MultiMuse pictures. Default = the muses picked earlier in the run (server_muse_pick / muse picks). Set keys to list specific muses instead (e.g. party slots).",
    keys: {
      heading: "optional line above",
      style: `${MUSE_STYLES.join(" | ")} (default list)`,
      size: `${SIZES.join(" | ")} thumbnail size (default small)`,
      show_owners: "default true — mentions each owner",
      auto_button: "default true — adds one Auto-proxy button so each owner can auto-proxy their muse here",
      keys: '"|"-separated muse keys, e.g. "{party_attacker_key}|{party_defender_key}"',
      names: '"|"-separated display names in the same order (optional; falls back to the pick labels)',
      owners: '"|"-separated owner ids or mentions in the same order (optional)',
    },
    example: { type: "muses", style: "thumbnails", size: "small" },
  },
  spotlight: {
    summary:
      "One muse front and centre: bold name + text, with the muse's picture beside it when key is a muse key. Great for level-ups and status checks.",
    keys: {
      name: "required — display name, e.g. {selected_muses} or {party_winner_label}",
      key: "muse key for the picture, e.g. {selected_muse_key} or {party_winner_key}",
      text: "optional body",
      owner: "optional owner id/mention → pinged under the text",
      size: `${SIZES.join(" | ")} picture size (default medium)`,
    },
    example: {
      type: "spotlight",
      key: "{selected_muse_key}",
      name: "{selected_muses}",
      text: "reached level **{meter_level}**!",
    },
  },
  section: {
    summary: "Text with a thumbnail picture OR a link button beside it (thumbnail wins when both are set).",
    keys: {
      text: "required",
      thumbnail_url: "optional https image",
      size: `${SIZES.join(" | ")} thumbnail size (default small)`,
      button_label: "optional link button label",
      button_url: "optional https link",
    },
    example: {
      type: "section",
      text: "**The Blood Moon rises.** All hunger checks are at +1 tonight.",
      thumbnail_url: "https://example.com/moon.png",
    },
  },
  image: {
    summary: "One large picture.",
    keys: { url: "required https image", alt: "optional description" },
    example: { type: "image", url: "https://example.com/banner.png" },
  },
  gallery: {
    summary: `Up to ${MAX_GALLERY} pictures side by side.`,
    keys: { items: `[{url, alt}] up to ${MAX_GALLERY}` },
    example: { type: "gallery", items: [{ url: "https://example.com/1.png" }, { url: "https://example.com/2.png" }] },
  },
  buttons: {
    summary: `Up to ${MAX_BUTTONS} link buttons (open a URL — wiki, BackDrop map, sheet).`,
    keys: { items: `[{label, url, emoji}] — url must start with https:// or http:// after Variables` },
    example: { type: "buttons", items: [{ label: "Feeding rules", url: "https://example.com/wiki/feeding", emoji: "📖" }] },
  },
  details: {
    summary: "Collapsible section — tuck rules, breakdowns, or spoilers away.",
    keys: { label: "required", text: "required", expanded: "default false" },
    example: { type: "details", label: "How hunger works", text: "Each night without feeding adds 1. At 5 the Beast takes over." },
  },
  divider: {
    summary: "Line / gap between blocks.",
    keys: { spacing: `${SPACINGS.join(" | ")} (default small)`, visible: "default true — false = gap only" },
    example: { type: "divider" },
  },
} as const;

export type FlowCardBlockType = keyof typeof FLOW_CARD_BLOCKS;
const BLOCK_TYPES = Object.keys(FLOW_CARD_BLOCKS) as FlowCardBlockType[];

export const FLOW_CARD_SHOW_IF = {
  shape: '{"value": "{meter_hunger}", "op": "gte", "to": "4"} — or just a string (= op filled)',
  ops: {
    filled: 'value is not blank / "0" / "false" / "no" / "none" / "off" (default)',
    empty: "value is blank",
    equals: "value equals to (case-insensitive)",
    not_equals: "value differs from to (case-insensitive)",
    contains: "value contains to (case-insensitive)",
    gt: "number > to",
    gte: "number ≥ to",
    lt: "number < to",
    lte: "number ≤ to",
  },
  note: "Any block may carry show_if. Variables are filled in first; numeric ops hide the block when either side isn't a number.",
} as const;

export const FLOW_CARD_VARIABLES = [
  { token: "{user}", from: "trigger", description: "Mention of the member who triggered the Flow" },
  { token: "{selected_muses}", from: "server_muse_pick / muse picks", description: "Picked muse display names" },
  { token: "{selected_muse_key}", from: "server_muse_pick", description: "First picked muse key (spotlight key / tracker subject)" },
  { token: "{selected_muse_keys}", from: "server_muse_pick", description: '"|"-joined keys of every picked muse' },
  { token: "{selected_muse_owners}", from: "server_muse_pick", description: "Owner mentions of the picked muses" },
  { token: "{party_<slot>_key} / {party_<slot>_label} / {party_<slot>_owner}", from: "muse pick with store_as slot", description: "One named muse slot (attacker, winner, challenger1, …)" },
  { token: "{meter_<field>}", from: "tracker_lookup / tracker events", description: "Tracker meter values, e.g. {meter_hunger}, {meter_level}, {meter_xp}" },
  { token: "{meter_label}", from: "tracker_lookup", description: "Subject label of the meter row" },
  { token: "{meter_warning}", from: "tracker_lookup", description: "Threshold warning text (blank when none) — pair with show_if filled" },
  { token: "{color}", from: "pick_color (store_as)", description: "Picked hex color — use as accent_color" },
  { token: "{<option>}", from: "custom_slash_command options", description: "Slash option values by option name" },
] as const;

const HUNGER_STATUS = {
  accent_color: "#8b0000",
  blocks: [
    { type: "heading", text: "🩸 Hunger check", level: 2 },
    { type: "spotlight", key: "{selected_muse_key}", name: "{selected_muses}", text: "Last fed: {meter_last_feed_ymd}" },
    { type: "meter", label: "Hunger", value: "{meter_hunger}", max: "5", style: "blocks", width: 5 },
    { type: "text", text: "⚠️ {meter_warning}", show_if: { value: "{meter_warning}", op: "filled" } },
    {
      type: "text",
      text: "-# The Beast is at the door — feed soon.",
      show_if: { value: "{meter_hunger}", op: "gte", to: "4" },
    },
    { type: "details", label: "How hunger works", text: "Hunger rises each night without feeding. At 5 the Beast takes over." },
  ],
};

const LEVEL_UP = {
  accent_color: "#f5c542",
  blocks: [
    { type: "heading", text: "⭐ Level up!", level: 1 },
    {
      type: "spotlight",
      key: "{selected_muse_key}",
      name: "{selected_muses}",
      text: "is now level **{meter_level}**",
      owner: "{selected_muse_owners}",
      size: "large",
    },
    { type: "meter", label: "XP", value: "{meter_xp}", max: "{meter_xp_next}", style: "bar", width: 12 },
    {
      type: "fields",
      inline: true,
      items: [
        { label: "Level", value: "{meter_level}" },
        { label: "Skill points", value: "{meter_skill_points}" },
      ],
    },
    {
      type: "text",
      text: "🎉 **Milestone!** A new title unlocks.",
      show_if: { value: "{meter_level}", op: "gte", to: "10" },
    },
  ],
};

const MATCH_RESULT = {
  accent_color: "#5865f2",
  blocks: [
    { type: "heading", text: "🏆 {party_winner_label} wins!", level: 2 },
    {
      type: "muses",
      keys: "{party_challenger1_key}|{party_challenger2_key}",
      names: "{party_challenger1_label}|{party_challenger2_label}",
      owners: "{party_challenger1_owner}|{party_challenger2_owner}",
      style: "thumbnails",
      auto_button: false,
    },
    { type: "fields", items: [{ label: "Wins", value: "{meter_wins}" }, { label: "Streak", value: "{meter_streak}" }] },
  ],
};

const GROUP_INTRO = {
  accent_color: "{color}",
  blocks: [
    { type: "heading", text: "📱 New group text", level: 2 },
    { type: "text", text: "Started by {user}" },
    { type: "muses", style: "thumbnails", show_owners: true, auto_button: true },
  ],
};

const ANNOUNCEMENT = {
  accent_color: "#7c3aed",
  blocks: [
    { type: "image", url: "https://example.com/banner.png" },
    { type: "heading", text: "The Blood Moon rises", level: 1 },
    { type: "section", text: "Tonight every hunger check is at **+1**.", button_label: "Event page", button_url: "https://example.com/event" },
    { type: "divider" },
    { type: "details", label: "Full rules", text: "…" },
    { type: "buttons", items: [{ label: "Map", url: "https://example.com/map", emoji: "🗺️" }] },
  ],
};

export const FLOW_CARD_STARTERS = {
  hunger_status: {
    when: "After tracker_lookup (meter_id hunger) + a muse pick — private /hunger check or a warning post.",
    card: HUNGER_STATUS,
  },
  level_up: {
    when: "After a tracker change / tracker_lookup on a level meter (fields level, xp, xp_next, skill_points).",
    card: LEVEL_UP,
  },
  match_result: {
    when: "Challenges / duels: muse picks stored in party slots challenger1, challenger2, winner.",
    card: MATCH_RESULT,
  },
  group_intro: {
    when: "Group text / scene kickoff after a multi muse pick; pick_color (store_as color) earlier for the accent.",
    card: GROUP_INTRO,
  },
  announcement: {
    when: "Staff announcement / event post — replace the example URLs with real ones (ask the user for images).",
    card: ANNOUNCEMENT,
  },
} as const;

const TIPS = [
  "Put the card on a channel_message or forum_thread_create node as config.card. Keep config.content as the short text fallback — the bot builds one automatically when it is blank.",
  "Every text value takes Flow Variables. Use the node catalog / earlier nodes to know which Variables exist — a Variable no earlier node sets stays blank.",
  "Read tracker values with a tracker_lookup node before the card (it sets {meter_<field>} and {meter_warning}).",
  "Muses are identified by key, never by name: spotlight.key and muses.keys take {selected_muse_key} / {party_<slot>_key}. Players only ever see display names.",
  "Pictures come from MultiMuse automatically for spotlight and muses blocks — don't invent image URLs; ask the user for banner/thumbnail images.",
  "Discord caps a card at 40 components; when a card is too full the bot shrinks thumbnails to names, then drops pictures, and finally falls back to plain text.",
  "Not used when the message is registered as a pending reminder.",
  "Pass args.card to this action to check a draft before saving with action=upsert.",
] as const;

function asRecord(v: unknown): Record<string, unknown> | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  return v as Record<string, unknown>;
}

function s(raw: unknown, limit: number): string {
  return String(raw ?? "").trim().slice(0, limit);
}

function truthy(raw: unknown, fallback = false): boolean {
  if (raw === undefined || raw === null) return fallback;
  if (typeof raw === "boolean") return raw;
  return ["1", "true", "yes", "on"].includes(String(raw).trim().toLowerCase());
}

function hasVar(text: string): boolean {
  return /\{[^{}]+\}/.test(text);
}

function isNumber(text: string): boolean {
  return /^-?\d+(?:\.\d+)?$/.test(text.replace(/,/g, "").trim());
}

function isHttp(text: string): boolean {
  return /^https?:\/\//i.test(text.trim());
}

function choice<T extends string>(
  raw: unknown,
  allowed: readonly T[],
  fallback: T,
  where: string,
  warnings: string[]
): T {
  const text = String(raw ?? "").trim().toLowerCase();
  if (!text) return fallback;
  if ((allowed as readonly string[]).includes(text)) return text as T;
  warnings.push(`${where}: unknown "${String(raw)}" — using "${fallback}" (${allowed.join("|")})`);
  return fallback;
}

function intIn(raw: unknown, fallback: number, lo: number, hi: number): number {
  const n = Math.trunc(Number(String(raw ?? "").trim()));
  if (raw === undefined || raw === null || raw === "" || !Number.isFinite(n)) return fallback;
  return Math.max(lo, Math.min(hi, n));
}

function items(raw: unknown, limit: number, where: string, warnings: string[]): Record<string, unknown>[] {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) {
    warnings.push(`${where}: items must be an array`);
    return [];
  }
  if (raw.length > limit) warnings.push(`${where}: only the first ${limit} items are used`);
  return raw.slice(0, limit).map(asRecord).filter((x): x is Record<string, unknown> => x !== null);
}

function checkUrl(url: string, where: string, warnings: string[]): void {
  if (url && !hasVar(url) && !isHttp(url)) {
    warnings.push(`${where}: "${url}" is not an https:// link — Discord will skip it`);
  }
}

function normalizeShowIf(raw: unknown, where: string, warnings: string[]): Record<string, string> | null {
  if (raw === undefined || raw === null || raw === "") return null;
  const o = typeof raw === "string" ? { value: raw } : asRecord(raw);
  if (!o) {
    warnings.push(`${where}.show_if: must be an object or a string — ignored`);
    return null;
  }
  const op = choice(o.op, SHOW_IF_OPS, "filled", `${where}.show_if.op`, warnings);
  const value = s(o.value, 500);
  const to = s(o.to, 500);
  if (!value && !["empty", "equals", "not_equals"].includes(op)) {
    warnings.push(`${where}.show_if: no value — the block always shows`);
    return null;
  }
  if (value && !hasVar(value)) {
    warnings.push(`${where}.show_if.value has no {Variable} — the test never changes`);
  }
  if (NUMERIC_OPS.has(op) && to && !hasVar(to) && !isNumber(to)) {
    warnings.push(`${where}.show_if: op ${op} needs a number in "to" — the block will always hide`);
  }
  if ((op === "contains" || NUMERIC_OPS.has(op)) && !to) {
    warnings.push(`${where}.show_if: op ${op} needs "to"`);
  }
  return { value, op, to };
}

function normalizeBody(
  kind: FlowCardBlockType,
  raw: Record<string, unknown>,
  where: string,
  warnings: string[]
): Record<string, unknown> | null {
  const drop = (why: string) => {
    warnings.push(`${where} (${kind}) dropped: ${why}`);
    return null;
  };
  switch (kind) {
    case "heading": {
      const text = s(raw.text, MAX_HEADING);
      return text ? { type: kind, text, level: intIn(raw.level, 1, 1, 3) } : drop("text is empty");
    }
    case "text": {
      const text = s(raw.text, MAX_TEXT);
      return text ? { type: kind, text } : drop("text is empty");
    }
    case "fields": {
      const rows = items(raw.items, MAX_FIELDS, where, warnings)
        .map((it) => ({ label: s(it.label, MAX_FIELD_LABEL), value: s(it.value, MAX_FIELD_VALUE) }))
        .filter((it) => it.value);
      return rows.length ? { type: kind, items: rows, inline: truthy(raw.inline) } : drop("no item has a value");
    }
    case "meter": {
      const value = s(raw.value, 100);
      if (!value) return drop("value is empty");
      const max = s(raw.max, 100) || "100";
      if (!hasVar(value) && !isNumber(value)) warnings.push(`${where}: meter value "${value}" isn't a number — it shows as text`);
      if (!hasVar(max) && (!isNumber(max) || Number(max) <= 0)) warnings.push(`${where}: meter max "${max}" must be a number above 0`);
      const style = choice(raw.style, METER_STYLES, "bar", `${where}.style`, warnings);
      const out: Record<string, unknown> = {
        type: kind,
        label: s(raw.label, MAX_FIELD_LABEL),
        value,
        max,
        style,
        width: intIn(raw.width, METER_WIDTH.default, METER_WIDTH.min, METER_WIDTH.max),
        show_numbers: truthy(raw.show_numbers, true),
      };
      if (style === "custom") {
        out.fill = s(raw.fill, 8) || "■";
        out.empty = s(raw.empty, 8) || "□";
      } else if (raw.fill != null || raw.empty != null) {
        warnings.push(`${where}: fill/empty only apply when style is "custom"`);
      }
      return out;
    }
    case "muses": {
      const out: Record<string, unknown> = {
        type: kind,
        heading: s(raw.heading, MAX_HEADING),
        style: choice(raw.style, MUSE_STYLES, "list", `${where}.style`, warnings),
        size: choice(raw.size, SIZES, "small", `${where}.size`, warnings),
        show_owners: truthy(raw.show_owners, true),
        auto_button: truthy(raw.auto_button, true),
      };
      const keys = s(raw.keys, 2000);
      if (keys) {
        out.keys = keys;
        if (raw.names != null) out.names = s(raw.names, 2000);
        if (raw.owners != null) out.owners = s(raw.owners, 1000);
      } else if (raw.names != null || raw.owners != null) {
        warnings.push(`${where}: names/owners need keys — without keys the block lists the muses picked earlier`);
      }
      return out;
    }
    case "spotlight": {
      const name = s(raw.name, MAX_HEADING);
      if (!name) return drop("name is empty");
      const key = s(raw.key, 200);
      if (!key) warnings.push(`${where}: spotlight has no key — no picture, just the name`);
      return {
        type: kind,
        key,
        name,
        text: s(raw.text, MAX_TEXT),
        owner: s(raw.owner, 100),
        size: choice(raw.size, SIZES, "medium", `${where}.size`, warnings),
      };
    }
    case "section": {
      const text = s(raw.text, MAX_TEXT);
      if (!text) return drop("text is empty");
      const thumbnail_url = s(raw.thumbnail_url, 2048);
      const button_url = s(raw.button_url, MAX_URL);
      const button_label = s(raw.button_label, 80);
      checkUrl(thumbnail_url, `${where}.thumbnail_url`, warnings);
      checkUrl(button_url, `${where}.button_url`, warnings);
      if (thumbnail_url && button_url) warnings.push(`${where}: thumbnail and button both set — the thumbnail wins`);
      if (button_url && !button_label) warnings.push(`${where}: button_url needs button_label`);
      return {
        type: kind,
        text,
        thumbnail_url,
        size: choice(raw.size, SIZES, "small", `${where}.size`, warnings),
        button_label,
        button_url,
      };
    }
    case "image": {
      const url = s(raw.url, 2048);
      if (!url) return drop("url is empty");
      checkUrl(url, `${where}.url`, warnings);
      return { type: kind, url, alt: s(raw.alt, 1024) };
    }
    case "gallery": {
      const pics = items(raw.items, MAX_GALLERY, where, warnings)
        .map((it) => ({ url: s(it.url, 2048), alt: s(it.alt, 1024) }))
        .filter((it) => it.url);
      pics.forEach((p, i) => checkUrl(p.url, `${where}.items[${i}].url`, warnings));
      return pics.length ? { type: kind, items: pics } : drop("no item has a url");
    }
    case "buttons": {
      const links = items(raw.items, MAX_BUTTONS, where, warnings)
        .map((it) => ({ label: s(it.label, 80), url: s(it.url, MAX_URL), emoji: s(it.emoji, 64) }))
        .filter((it, i) => {
          if (!it.url || !(it.label || it.emoji)) {
            warnings.push(`${where}.items[${i}]: needs url and a label or emoji — skipped`);
            return false;
          }
          return true;
        });
      links.forEach((b, i) => checkUrl(b.url, `${where}.items[${i}].url`, warnings));
      return links.length ? { type: kind, items: links } : drop("no usable link buttons");
    }
    case "details": {
      const label = s(raw.label, 100);
      const text = s(raw.text, MAX_TEXT);
      if (!label || !text) return drop("needs both label and text");
      if (String(raw.label ?? "").trim().length > 100) warnings.push(`${where}: label cut to 100 characters`);
      return { type: kind, label, text, expanded: truthy(raw.expanded) };
    }
    case "divider":
      return {
        type: kind,
        spacing: choice(raw.spacing, SPACINGS, "small", `${where}.spacing`, warnings),
        visible: truthy(raw.visible, true),
      };
  }
}

export function normalizeFlowCard(raw: unknown): {
  ok: boolean;
  card?: Record<string, unknown>;
  warnings: string[];
  errors: string[];
} {
  const warnings: string[] = [];
  const errors: string[] = [];
  const o = asRecord(raw);
  if (!o) return { ok: false, warnings, errors: ["card must be an object {accent_color?, blocks: [...]}"] };
  if (o.enabled !== undefined && !truthy(o.enabled)) {
    warnings.push("card.enabled is false — the node sends its plain content instead");
  }
  if (!Array.isArray(o.blocks)) return { ok: false, warnings, errors: ["card.blocks must be an array"] };
  if (o.blocks.length > FLOW_CARD_MAX_BLOCKS) {
    warnings.push(`only the first ${FLOW_CARD_MAX_BLOCKS} blocks are used`);
  }

  const accent = s(o.accent_color, 64);
  if (accent && !hasVar(accent) && !/^#?[0-9a-f]{6}$/i.test(accent)) {
    warnings.push(`accent_color "${accent}" is not a #RRGGBB hex — the card uses no accent`);
  }

  const blocks: Record<string, unknown>[] = [];
  o.blocks.slice(0, FLOW_CARD_MAX_BLOCKS).forEach((entry, i) => {
    const where = `blocks[${i}]`;
    const b = asRecord(entry);
    if (!b) {
      warnings.push(`${where}: not an object — skipped`);
      return;
    }
    const kind = String(b.type ?? "").trim().toLowerCase() as FlowCardBlockType;
    if (!BLOCK_TYPES.includes(kind)) {
      warnings.push(`${where}: unknown type "${String(b.type ?? "")}" — skipped (${BLOCK_TYPES.join("|")})`);
      return;
    }
    const out = normalizeBody(kind, b, where, warnings);
    if (!out) return;
    const cond = normalizeShowIf(b.show_if, where, warnings);
    if (cond) out.show_if = cond;
    blocks.push(out);
  });

  if (!blocks.length) errors.push("card has no usable blocks — the node would send plain content only");

  const autoButtons = blocks.filter((b) => b.type === "muses" && b.auto_button !== false).length;
  if (autoButtons > 1) warnings.push("several muses blocks want the Auto-proxy button — the card shows one for all of them");
  const thumbs = blocks.filter((b) => b.type === "muses" && b.style === "thumbnails").length;
  if (blocks.length >= 15 && thumbs) {
    warnings.push("large card with picture rows — with many muses the bot may shrink pictures to names to fit Discord's limit");
  }

  const card: Record<string, unknown> = { blocks };
  if (accent) card.accent_color = accent;
  return { ok: errors.length === 0, card, warnings, errors };
}

/** Upsert-time checks for every card / content mistake on a Flow node. */
export function flowNodeCardWarnings(node: { id?: unknown; type?: unknown; config?: unknown }): string[] {
  const type = String(node.type ?? "");
  if (!(FLOW_CARD_NODE_TYPES as readonly string[]).includes(type)) return [];
  const cfg = asRecord(node.config) ?? {};
  const id = String(node.id ?? "?");
  const out: string[] = [];
  if (type === "channel_message" && cfg.message != null && cfg.content == null) {
    out.push(`Node ${id}: channel_message reads config.content (not message) — rename it.`);
  }
  if (cfg.card === undefined || cfg.card === null || cfg.card === false) return out;
  const res = normalizeFlowCard(cfg.card);
  for (const e of res.errors) out.push(`Node ${id} card: ${e}`);
  for (const w of res.warnings) out.push(`Node ${id} card: ${w}`);
  return out;
}

function helpPayload(extra?: Record<string, unknown>) {
  return {
    action: "card",
    applies_to: FLOW_CARD_NODE_TYPES.map((t) => `${t}.config.card`),
    shape: { accent_color: '"#RRGGBB" or a Variable like "{color}"', blocks: `[block, …] up to ${FLOW_CARD_MAX_BLOCKS}` },
    blocks: FLOW_CARD_BLOCKS,
    show_if: FLOW_CARD_SHOW_IF,
    variables: FLOW_CARD_VARIABLES,
    starters: FLOW_CARD_STARTERS,
    write_via: "stagehand_flows action=upsert (node config.card)",
    tips: TIPS,
    ...extra,
  };
}

const HelpSchema = z
  .object({
    action: z.string().optional(),
    card: z.unknown().optional(),
    starter: z.string().optional(),
    args: z.record(z.unknown()).optional(),
  })
  .passthrough();

/** Local card reference + optional check of a draft card (no network call). */
export function flowCardHelpHandler(args: unknown): ToolResult {
  try {
    const a = HelpSchema.parse(args ?? {});
    const starter = String(a.starter ?? a.args?.starter ?? "").trim();
    if (starter) {
      const hit = (FLOW_CARD_STARTERS as Record<string, unknown>)[starter];
      if (!hit) {
        return errText(`Unknown starter "${starter}". Use one of: ${Object.keys(FLOW_CARD_STARTERS).join(", ")}`);
      }
      return okJson({ action: "card", starter, ...(hit as Record<string, unknown>), tips: TIPS });
    }
    const draft = a.card ?? a.args?.card;
    if (draft !== undefined) return okJson(helpPayload({ check: normalizeFlowCard(draft) }));
    return okJson(helpPayload());
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}
