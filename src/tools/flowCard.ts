import { z } from "zod";
import { NATIVE_ENGINE_CARD_TIPS } from "../nativeEngines.js";
import { errText, okJson, type ToolResult } from "./types.js";

/**
 * Mirror of StageHand `core/layout/adapters/flow_card.py` — the Components V2 card on Flow
 * nodes that post, redraw, or extend a message (`config.card`).
 */

export const FLOW_CARD_NODE_TYPES = [
  "channel_message",
  "forum_thread_create",
  "message_edit",
  "message_upsert_pinned",
  "card_attach",
  "generate_number",
  "enter_claim",
  "assign_claim",
  "post_claim_list",
] as const;

export const FLOW_CARD_MAX_BLOCKS = 20;
const MAX_TEXT = 2000;
const MAX_HEADING = 200;
const MAX_FIELDS = 12;
const MAX_FIELD_LABEL = 100;
const MAX_FIELD_VALUE = 500;
const MAX_BUTTONS = 5;
const MAX_MENU_ITEMS = 8;
const MAX_OPTIONS = 25;
const MAX_VARS = 20;
const ACTION_ID_RE = /^[A-Za-z0-9_-]{1,40}$/;
const VAR_NAME_RE = /^[a-z][a-z0-9_]{0,31}$/;
const MAX_GALLERY = 10;
const MAX_URL = 512;
const METER_WIDTH = { default: 10, min: 3, max: 20, emojiMax: 10 } as const;

export const MUSE_STYLES = ["list", "thumbnails", "gallery"] as const;
export const SIZES = ["small", "medium", "large"] as const;
export const SPACINGS = ["small", "large"] as const;
export const METER_STYLES = ["bar", "blocks", "dots", "squares", "hearts", "custom"] as const;
export const SHOW_IF_OPS = ["filled", "empty", "equals", "not_equals", "contains", "gt", "gte", "lt", "lte"] as const;
export const ACTION_STYLES = ["secondary", "primary", "success", "danger"] as const;
export const WHO = ["owner", "anyone", "staff"] as const;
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
    summary: `Up to ${MAX_BUTTONS} buttons. Each opens a link or starts a Flow (trigger: card_action).`,
    keys: {
      items: "link: {label, url, emoji}; action: {id, label, flow_id, style, who, vars, emoji}. url wins when both are set",
      id: "letters, digits, _ or - (max 40), unique on the card. Posted cards remember it, so keep it stable",
      flow_id: "the Flow to start",
      style: `${ACTION_STYLES.join(" | ")} (default secondary)`,
      who: `${WHO.join(" | ")} (default owner). Staff can always use owner actions`,
      vars: `optional {name: value} up to ${MAX_VARS}; the started Flow gets each as {name}`,
    },
    example: {
      type: "buttons",
      items: [
        { label: "Feeding rules", url: "https://example.com/wiki/feeding", emoji: "📖" },
        { id: "feed", label: "Feed", flow_id: "hunger-feed", style: "primary", who: "owner" },
      ],
    },
  },
  menu: {
    summary: `A line of text with a ⋯ menu beside it, up to ${MAX_MENU_ITEMS} actions. Best for edit / replace / remove on a saved record.`,
    keys: {
      text: "optional text beside the menu",
      items: "same items as buttons, plus description; label is required",
    },
    example: {
      type: "menu",
      text: "-# Manage this entry",
      items: [
        { id: "edit", label: "Edit", flow_id: "record-edit", emoji: "✏️" },
        { id: "remove", label: "Remove", flow_id: "record-remove", emoji: "🗑️", style: "danger" },
      ],
    },
  },
  select: {
    summary: `Dropdown with up to ${MAX_OPTIONS} options. Picking one starts a Flow with {card_choice}.`,
    keys: {
      id: "as on buttons",
      placeholder: "optional text before anyone picks",
      flow_id: "the Flow every option starts, unless an option has its own",
      who: `${WHO.join(" | ")} (default owner)`,
      vars: "optional, as on buttons",
      options: "[{label, value, description, emoji, flow_id, vars}]; value defaults to label and must be unique",
    },
    example: {
      type: "select",
      id: "status",
      placeholder: "Change status…",
      flow_id: "record-status",
      options: [{ label: "Learning", value: "Learning" }, { label: "Mastered", value: "Mastered" }],
    },
  },
  details: {
    summary: "Collapsible section — tuck rules, breakdowns, or spoilers away.",
    keys: { label: "required", text: "required", expanded: "default false" },
    example: { type: "details", label: "How hunger works", text: "Each night without feeding adds 1. At 5 the Beast takes over." },
  },
  claim_list: {
    summary:
      "A living slice of a Post claim list pool. Each block has its own field_filters, line_format, sort_by, empty_message, and show_count. Two blocks plus a divider make two lists on one card. Search and Prev/Next stay on the card.",
    keys: {
      heading: "optional title above this list",
      field_filters: "[{key, value}] — this block only; node field_filters still apply to the plain list and {claim_list}",
      line_format: "optional; {claim_value} shows the claim without repeating muse names. Blank uses the node line format",
      sort_by: "muse or a claim field key. Blank uses the node sort",
      empty_message: "shown when this filtered list is empty",
      show_count: "default true — prints the filtered count under the heading",
    },
    example: {
      type: "claim_list",
      heading: "Public",
      field_filters: [{ key: "Visibility", value: "Public" }],
      line_format: "{claim_value}",
      sort_by: "muse",
      empty_message: "Nothing public yet.",
      show_count: true,
    },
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

export const FLOW_CARD_CONTEXT = {
  shape: '{"owner": "{selected_muse_owners}", "record_id": "{claim_id}", "vars": {"working": "{claim_value}"}}',
  keys: {
    muse: "muse key; default = the muse picked in this run",
    muse_name: "display name",
    owner: "owner id or mention; who counts as owner for who=owner",
    record_id: "claim id the card shows; the started Flow gets it as {claim_id} and {card_record_id}",
    pool: "claims pool of that record",
    vars: "values every action passes on",
    staff_roles: "role ids (or a Variable) that count as staff on this card",
  },
  note: "Blank keys come from the run that posts the card. Redrawing a card with message_edit keeps what it already had.",
} as const;

export const FLOW_CARD_VARIABLES = [
  { token: "{field_<key>}", from: "enter_claim / lookup_claim / claim_update", description: "A Claim field. Upload fields give a lasting link for image, thumbnail_url, or gallery; {field_<key>_all} puts every file in one gallery item, {field_<key>_count} is how many" },
  { token: "{card_message_id} / {card_link}", from: "card_action", description: "The card that was clicked. message_edit with message_id {card_message_id} redraws it in place" },
  { token: "{card_action} / {card_choice}", from: "card_action", description: "Which action was used, and the picked select value" },
  { token: "{claim_id} / {card_owner}", from: "card_action", description: "The card's saved record and its owner" },
  { token: "{user}", from: "trigger", description: "Mention of the member who triggered the Flow" },
  { token: "{guild_id} / {channel_id}", from: "run context", description: "This server and the channel of this run, so packs do not hard-code Discord ids" },
  { token: "{selected_muses}", from: "server_muse_pick / muse picks", description: "Picked muse display names" },
  { token: "{selected_muse_key}", from: "server_muse_pick", description: "First picked muse key (spotlight key / tracker subject)" },
  { token: "{selected_muse_keys}", from: "server_muse_pick", description: '"|"-joined keys of every picked muse' },
  { token: "{selected_muse_owners}", from: "server_muse_pick", description: "Owner mentions of the picked muses" },
  { token: "{party_<slot>_key} / {party_<slot>_label} / {party_<slot>_owner}", from: "muse pick with store_as slot", description: "One named muse slot (attacker, winner, challenger1, …)" },
  { token: "{meter_<field>}", from: "tracker_lookup / tracker events", description: "Tracker meter values, e.g. {meter_hunger}, {meter_level}, {meter_xp}" },
  { token: "{meter_label}", from: "tracker_lookup", description: "Subject label of the meter row" },
  { token: "{meter_warning}", from: "tracker_lookup", description: "Threshold warning text (blank when none) — pair with show_if filled" },
  { token: "{claim_list}", from: "post_claim_list", description: "Directory text for this pool. Put it on a Post claim list card so living posts stay current. Prefer claim_list blocks when each slice needs its own filters." },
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

const RECORD_CARD = {
  accent_color: "#7953a0",
  blocks: [
    { type: "heading", text: "{claim_value}", level: 2 },
    { type: "spotlight", key: "{selected_muse_key}", name: "{selected_muses}", text: "", size: "small" },
    { type: "image", url: "{field_image}", show_if: { value: "{field_image}", op: "filled" } },
    { type: "divider" },
    {
      type: "menu",
      text: "-# Manage this entry",
      items: [
        { id: "edit", label: "Edit", emoji: "✏️", flow_id: "record-edit" },
        { id: "picture", label: "Replace picture", emoji: "🖼️", flow_id: "record-picture" },
        { id: "remove", label: "Remove", emoji: "🗑️", style: "danger", flow_id: "record-remove" },
      ],
    },
  ],
  context: { record_id: "{claim_id}", owner: "{selected_muse_owners}" },
};

export const FLOW_CARD_STARTERS = {
  record_card: {
    when: "A saved claim with its picture and an owner menu. Replace the flow_ids with real card_action Flows; those end in message_edit on {card_message_id}.",
    card: RECORD_CARD,
  },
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
  phone_result: {
    when: "Confirmation on generate_number / enter_claim after a muse pick. Put this on config.card; keep config.message as the fallback.",
    card: {
      blocks: [
        { type: "heading", text: "PHONE NUMBER", level: 3 },
        { type: "spotlight", key: "{selected_muse_key}", name: "{selected_muses}", text: "{phone}", size: "small" },
        { type: "divider" },
        { type: "text", text: "-# Updated character profile" },
      ],
    },
  },
  claim_list: {
    when: "Post claim list directory. Use claim_list blocks for filtered slices that stay current on living posts; {claim_list} still works for one unfiltered page. Keep the text list as the fallback.",
    card: {
      blocks: [
        { type: "heading", text: "Directory", level: 2 },
        {
          type: "claim_list",
          heading: "Public",
          field_filters: [{ key: "Visibility", value: "Public" }],
          line_format: "{claim_value}",
          sort_by: "muse",
          empty_message: "Nothing public yet.",
          show_count: true,
        },
        { type: "divider" },
        {
          type: "claim_list",
          heading: "Private",
          field_filters: [{ key: "Visibility", value: "Private" }],
          line_format: "{claim_value}",
          sort_by: "muse",
          empty_message: "Nothing private yet.",
          show_count: true,
        },
      ],
    },
  },
  claim_result: {
    when: "Confirmation on assign_claim / enter_claim. Household picks list every resident with their picture.",
    card: {
      blocks: [
        { type: "heading", text: "SAVED", level: 3 },
        { type: "muses", style: "thumbnails", size: "small", show_owners: false, auto_button: false },
        { type: "text", text: "{claim_value}" },
        { type: "divider" },
        { type: "text", text: "-# Updated character profile" },
      ],
    },
  },
} as const;

const TIPS = [
  ...NATIVE_ENGINE_CARD_TIPS,
  "Actions: give a buttons / menu / select entry a flow_id whose Flow starts with card_action. To change the card, end that Flow with message_edit, message_id {card_message_id}, and the full card again (including its actions).",
  "card_attach adds actions to a card already posted without touching what it shows — use it to bring older cards up to date.",
  "Put the card on a channel_message or forum_thread_create node as config.card. Keep config.content as the short text fallback — the bot builds one automatically when it is blank.",
  "Generate number, Enter a claim, and Assign claim can post the same card as the confirmation (config.card). config.card_kept is the card when they already have that claim. Keep config.message as the text fallback. Muse names link to the public MultiMuse profile when one exists.",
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

function normalizeVars(raw: unknown, where: string, warnings: string[]): Record<string, string> | undefined {
  if (raw === undefined || raw === null) return undefined;
  const o = asRecord(raw);
  if (!o) {
    warnings.push(`${where}.vars: must be an object {name: value} — ignored`);
    return undefined;
  }
  const out: Record<string, string> = {};
  for (const [name, value] of Object.entries(o)) {
    if (!VAR_NAME_RE.test(name)) warnings.push(`${where}.vars: "${name}" is not a valid name (a-z, 0-9, _) — skipped`);
    else if (Object.keys(out).length >= MAX_VARS) warnings.push(`${where}.vars: only the first ${MAX_VARS} are used`);
    else out[name] = s(value, 500);
  }
  return Object.keys(out).length ? out : undefined;
}

/** id / flow_id / who / vars shared by Flow buttons, menu items, and selects. */
function normalizeAction(raw: Record<string, unknown>, where: string, warnings: string[]): Record<string, unknown> {
  const id = s(raw.id, 80);
  if (!id) warnings.push(`${where}: no id — the bot numbers it by position, so later edits may mismatch. Set a stable id`);
  else if (!ACTION_ID_RE.test(id)) warnings.push(`${where}: id "${id}" may only use letters, digits, _ and - (max 40)`);
  const vars = normalizeVars(raw.vars, where, warnings);
  return {
    ...(id ? { id } : {}),
    flow_id: s(raw.flow_id, 100),
    who: choice(raw.who, WHO, "owner", `${where}.who`, warnings),
    ...(vars ? { vars } : {}),
  };
}

function normalizeButtons(raw: unknown, menu: boolean, where: string, warnings: string[]): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  items(raw, menu ? MAX_MENU_ITEMS : MAX_BUTTONS, where, warnings).forEach((it, i) => {
    const at = `${where}.items[${i}]`;
    const base: Record<string, unknown> = { label: s(it.label, 80), emoji: s(it.emoji, 64) };
    if (menu) base.description = s(it.description, 100);
    const url = s(it.url, MAX_URL);
    const flow = s(it.flow_id, 100);
    if (!(base.label || (!menu && base.emoji)) || !(url || flow)) {
      warnings.push(`${at}: needs ${menu ? "a label" : "a label or emoji"} and a url or flow_id — skipped`);
      return;
    }
    if (url) {
      if (flow) warnings.push(`${at}: url and flow_id both set — the link wins`);
      checkUrl(url, `${at}.url`, warnings);
      out.push({ ...base, url });
      return;
    }
    out.push({
      ...base,
      style: choice(it.style, ACTION_STYLES, "secondary", `${at}.style`, warnings),
      ...normalizeAction(it, at, warnings),
    });
  });
  return out;
}

function normalizeContext(raw: unknown, warnings: string[]): Record<string, unknown> | undefined {
  if (raw === undefined || raw === null) return undefined;
  const o = asRecord(raw);
  if (!o) {
    warnings.push("context: must be an object — ignored");
    return undefined;
  }
  const out: Record<string, unknown> = {};
  for (const key of ["muse", "muse_name", "owner", "record_id", "pool"]) if (s(o[key], 300)) out[key] = s(o[key], 300);
  for (const key of Object.keys(o)) if (!(key in FLOW_CARD_CONTEXT.keys)) warnings.push(`context.${key}: unknown key — ignored`);
  const vars = normalizeVars(o.vars, "context", warnings);
  if (vars) out.vars = vars;
  if (Array.isArray(o.staff_roles)) out.staff_roles = o.staff_roles.map(String);
  else if (s(o.staff_roles, 500)) out.staff_roles = s(o.staff_roles, 500);
  return Object.keys(out).length ? out : undefined;
}

/** Every action on a card that starts a Flow. */
function actionIds(blocks: Record<string, unknown>[]): string[] {
  return blocks.flatMap((b) => {
    if (b.type === "select") return [String(b.id ?? "")];
    if (b.type !== "buttons" && b.type !== "menu") return [];
    return (b.items as Record<string, unknown>[]).filter((it) => it.flow_id).map((it) => String(it.id ?? ""));
  });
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
      const rows = normalizeButtons(raw.items, false, where, warnings);
      return rows.length ? { type: kind, items: rows } : drop("no usable buttons");
    }
    case "menu": {
      const rows = normalizeButtons(raw.items, true, where, warnings);
      return rows.length ? { type: kind, text: s(raw.text, MAX_TEXT), items: rows } : drop("no usable menu items");
    }
    case "select": {
      const action = normalizeAction(raw, where, warnings);
      const seen = new Set<string>();
      const options = items(raw.options, MAX_OPTIONS, `${where}.options`, warnings).flatMap((it, i) => {
        const at = `${where}.options[${i}]`;
        const label = s(it.label, 100) || s(it.value, 100);
        const value = s(it.value, 100) || label;
        const flow = s(it.flow_id, 100);
        if (!label || !(flow || action.flow_id)) {
          warnings.push(`${at}: needs a label and a flow_id (its own or the select's) — skipped`);
          return [];
        }
        if (seen.has(value)) {
          warnings.push(`${at}: value "${value}" is already used — skipped`);
          return [];
        }
        seen.add(value);
        const vars = normalizeVars(it.vars, at, warnings);
        return [
          {
            label,
            value,
            description: s(it.description, 100),
            emoji: s(it.emoji, 64),
            ...(flow ? { flow_id: flow } : {}),
            ...(vars ? { vars } : {}),
          },
        ];
      });
      return options.length
        ? { type: kind, placeholder: s(raw.placeholder, 150), options, ...action }
        : drop("no usable options");
    }
    case "details": {
      const label = s(raw.label, 100);
      const text = s(raw.text, MAX_TEXT);
      if (!label || !text) return drop("needs both label and text");
      if (String(raw.label ?? "").trim().length > 100) warnings.push(`${where}: label cut to 100 characters`);
      return { type: kind, label, text, expanded: truthy(raw.expanded) };
    }
    case "claim_list": {
      const field_filters = items(raw.field_filters ?? raw.fieldFilters, 16, `${where}.field_filters`, warnings)
        .map((it) => ({ key: s(it.key ?? it.field, 32), value: s(it.value, 1000) }))
        .filter((it) => it.key);
      return {
        type: kind,
        heading: s(raw.heading, MAX_HEADING),
        field_filters,
        line_format: s(raw.line_format ?? raw.lineFormat ?? raw.directory_line_format, 200),
        sort_by: s(raw.sort_by ?? raw.sortBy ?? raw.directory_sort_by, 40),
        empty_message: s(raw.empty_message ?? raw.emptyMessage, 500),
        show_count: truthy(raw.show_count ?? raw.showCount, true),
      };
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

  const ids = actionIds(blocks).filter(Boolean);
  for (const id of new Set(ids.filter((x, i) => ids.indexOf(x) !== i))) {
    errors.push(`action id "${id}" is used twice — each action needs its own`);
  }
  const context = normalizeContext(o.context, warnings);

  const card: Record<string, unknown> = { blocks };
  if (accent) card.accent_color = accent;
  if (context) card.context = context;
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
  if (type === "channel_message" && String(cfg.delivery ?? "") === "webhook") {
    const card = asRecord(cfg.card);
    const blocks = Array.isArray(card?.blocks) ? card!.blocks : [];
    const interactive = blocks.some((b) => {
      const row = asRecord(b);
      const kind = String(row?.type ?? "");
      return kind === "buttons" || kind === "menu" || kind === "select" || (kind === "muses" && row?.auto_button);
    });
    if (interactive) {
      out.push(`Node ${id}: webhook delivery cannot send interactive card actions — post as StageHand or remove the actions.`);
    }
    if (!String(cfg.webhook_id ?? "").trim()) {
      out.push(`Node ${id}: webhook delivery needs webhook_id (a publishing identity or Variable).`);
    }
  }
  if (cfg.card === undefined || cfg.card === null || cfg.card === false) {
    if (type === "card_attach") out.push(`Node ${id}: card_attach needs config.card with at least one action.`);
  } else {
    const res = normalizeFlowCard(cfg.card);
    if (type === "card_attach" && !actionIds((res.card?.blocks as Record<string, unknown>[]) ?? []).length) {
      out.push(`Node ${id}: card_attach needs a buttons, menu, or select entry with a flow_id.`);
    }
    for (const e of res.errors) out.push(`Node ${id} card: ${e}`);
    for (const w of res.warnings) out.push(`Node ${id} card: ${w}`);
  }
  if (cfg.card_kept !== undefined && cfg.card_kept !== null && cfg.card_kept !== false) {
    const kept = normalizeFlowCard(cfg.card_kept);
    for (const e of kept.errors) out.push(`Node ${id} kept card: ${e}`);
    for (const w of kept.warnings) out.push(`Node ${id} kept card: ${w}`);
  }
  return out;
}

function helpPayload(extra?: Record<string, unknown>) {
  return {
    action: "card",
    applies_to: FLOW_CARD_NODE_TYPES.map((t) => `${t}.config.card`),
    shape: { accent_color: '"#RRGGBB" or a Variable like "{color}"', blocks: `[block, …] up to ${FLOW_CARD_MAX_BLOCKS}`, context: "optional — what an action passes on" },
    blocks: FLOW_CARD_BLOCKS,
    context: FLOW_CARD_CONTEXT,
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
