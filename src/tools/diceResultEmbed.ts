import { z } from "zod";
import { errText, okJson, type ToolResult } from "./types.js";

/** Mirror of stagehand-web / StageHand bot custom dice result embed contract. */

export const DICE_RESULT_FORMATS = [
  { value: "embed", label: "Embed", description: "Full stock embed with dice image" },
  { value: "medium", label: "Medium", description: "Compact embed with image" },
  { value: "simple", label: "Simple", description: "Plain text: Label ⇒ Result" },
  {
    value: "custom",
    label: "Custom",
    description: "Editable Discord embed via result_embed template + {{variables}}",
  },
] as const;

export const DICE_IMAGE_SLOTS = [
  { value: "none", label: "None", description: "No dice face on the embed" },
  { value: "image", label: "Large image", description: "Dice faces as the embed image" },
  { value: "thumbnail", label: "Thumbnail", description: "Dice faces as the embed thumbnail" },
] as const;

export const DICE_THUMBNAIL_SIZES = ["large_responsive", "large", "medium_responsive", "medium", "small"] as const;

/** Optional card output keys on result_embed (everything else stays an embed). */
export const DICE_CARD_OPTIONS = {
  render: '"container" → post a Components V2 card instead of an embed (omit for the classic embed)',
  breakdown_collapsible:
    'true | { label?: string (default "Roll breakdown"), expanded?: boolean } → fields that use {{rolls}} move into one collapsible item (implies the card). If no field uses {{rolls}}, the formula + rolls are collapsed instead.',
  thumbnail_size: `${DICE_THUMBNAIL_SIZES.join(" | ")} → size of the dice-face thumbnail when image_slot is "thumbnail" (card only)`,
  fallback: "If the card cannot be built or sent, the roll falls back to the classic embed automatically.",
} as const;

export const DICE_EMBED_VARIABLES = [
  { token: "{{button}}", key: "button", description: "Button label" },
  { token: "{{total}}", key: "total", description: "Numeric total (grand total for multi-dice)" },
  { token: "{{outcome}}", key: "outcome", description: "Custom outcome text for that total, else empty" },
  { token: "{{result}}", key: "result", description: "Outcome if set, else total (display-ready)" },
  { token: "{{rolls}}", key: "rolls", description: "Face / modifier breakdown" },
  { token: "{{formula}}", key: "formula", description: "Display notation" },
  { token: "{{modifier}}", key: "modifier", description: "Modifier as shown" },
  { token: "{{roller}}", key: "roller", description: "Discord display name" },
  { token: "{{character}}", key: "character", description: "Muse / character name when present" },
] as const;

export const DEFAULT_RESULT_EMBED = {
  title: "{{button}}",
  author: "{{character}}",
  show_author_icon: true,
  footer: "Rolled by {{roller}}",
  show_timestamp: true,
  fields: [
    { name: "Rolls", value: "**{{formula}}**\n{{rolls}}", inline: false },
    { name: "Total", value: "**{{result}}**", inline: true },
  ],
  image_slot: "image",
} as const;

const EXAMPLE_CUSTOM_PRESET = {
  name: "Custom Attack",
  description: "Example custom result layout",
  result_embed: DEFAULT_RESULT_EMBED,
  buttons: [
    {
      label: "Attack",
      dice: "1d20",
      modifier: 5,
      format: "custom",
      // omit result_embed → uses preset.result_embed
    },
    {
      label: "Crit check",
      dice: "1d20",
      modifier: 0,
      format: "custom",
      result_embed: {
        title: "Crit?",
        description: "**{{result}}** from {{formula}}",
        footer: "{{roller}}",
        show_timestamp: true,
        image_slot: "thumbnail",
        fields: [],
      },
    },
  ],
} as const;

const TIPS = [
  "Button format values: embed | medium | simple | custom (default → embed).",
  "When format is custom: resolve button.result_embed → preset.result_embed → built-in default layout.",
  "Write via stagehand_guild_update section=dicePresets (merge_from_surface). Do not invent image URLs — image_slot is dice faces only (none|image|thumbnail).",
  "Call stagehand_dice action=result_embed before authoring custom layouts. Pass args.result_embed to normalize/validate a draft.",
  "Reuse existing presets when possible; only add custom embeds when the user asked to customize the roll message.",
] as const;

type ImageSlot = "none" | "image" | "thumbnail";

function asRecord(v: unknown): Record<string, unknown> | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  return v as Record<string, unknown>;
}

export function normalizeResultEmbed(raw: unknown): {
  ok: boolean;
  result_embed?: Record<string, unknown>;
  warnings: string[];
  errors: string[];
} {
  const warnings: string[] = [];
  const errors: string[] = [];
  const o = asRecord(raw);
  if (!o) {
    return { ok: false, warnings, errors: ["result_embed must be an object"] };
  }

  const fieldsIn = Array.isArray(o.fields) ? o.fields : [];
  if (o.fields != null && !Array.isArray(o.fields)) {
    errors.push("fields must be an array");
  }
  if (fieldsIn.length > 25) {
    warnings.push("fields truncated to Discord max of 25");
  }

  const fields: Array<Record<string, unknown>> = [];
  for (const f of fieldsIn.slice(0, 25)) {
    const row = asRecord(f);
    if (!row) {
      warnings.push("skipped non-object field entry");
      continue;
    }
    const name = String(row.name ?? "").slice(0, 256);
    const value = String(row.value ?? "").slice(0, 1024);
    if (!name.trim() && !value.trim()) {
      warnings.push("skipped empty field");
      continue;
    }
    fields.push({
      name: name || "\u200b",
      value: value || "\u200b",
      inline: Boolean(row.inline),
    });
  }

  const slotRaw = String(o.image_slot ?? "image").trim().toLowerCase();
  let image_slot: ImageSlot = "image";
  if (slotRaw === "none" || slotRaw === "thumbnail" || slotRaw === "image") {
    image_slot = slotRaw;
  } else {
    warnings.push(`unknown image_slot "${slotRaw}" — using "image"`);
  }

  if (o.image_url != null || o.thumbnail_url != null || o.url != null) {
    warnings.push(
      "Custom image URLs are not supported — use image_slot none|image|thumbnail for dice faces only."
    );
  }

  const out: Record<string, unknown> = {
    show_author_icon: o.show_author_icon !== false,
    show_timestamp: o.show_timestamp !== false,
    image_slot,
  };
  if (o.title != null) out.title = String(o.title).slice(0, 256);
  if (o.description != null) out.description = String(o.description).slice(0, 4096);
  if (o.author != null) out.author = String(o.author).slice(0, 256);
  if (o.footer != null) out.footer = String(o.footer).slice(0, 2048);
  if (fields.length) out.fields = fields;

  // Optional card output (Components V2). Only written when present.
  if (String(o.render ?? "").trim().toLowerCase() === "container") out.render = "container";
  const bc = o.breakdown_collapsible;
  if (bc === true) {
    out.breakdown_collapsible = { label: "Roll breakdown", expanded: false };
  } else if (bc && typeof bc === "object" && !Array.isArray(bc)) {
    const b = bc as Record<string, unknown>;
    out.breakdown_collapsible = {
      label: String(b.label ?? "").trim().slice(0, 100) || "Roll breakdown",
      expanded: Boolean(b.expanded),
    };
  }
  const sizeRaw = String(o.thumbnail_size ?? "").trim().toLowerCase();
  if ((DICE_THUMBNAIL_SIZES as readonly string[]).includes(sizeRaw)) {
    out.thumbnail_size = sizeRaw;
  } else if (o.thumbnail_size != null) {
    warnings.push(`unknown thumbnail_size "${String(o.thumbnail_size)}" — ignored (${DICE_THUMBNAIL_SIZES.join("|")})`);
  }

  const hasText =
    Boolean(String(out.title ?? "").trim()) ||
    Boolean(String(out.description ?? "").trim()) ||
    Boolean(String(out.author ?? "").trim()) ||
    Boolean(String(out.footer ?? "").trim()) ||
    fields.length > 0;
  if (!hasText) {
    warnings.push("template has no text fields — bot will fall back to the default layout");
  }

  return { ok: errors.length === 0, result_embed: out, warnings, errors };
}

function helpPayload(extra?: Record<string, unknown>) {
  return {
    action: "result_embed",
    formats: DICE_RESULT_FORMATS,
    image_slots: DICE_IMAGE_SLOTS,
    variables: DICE_EMBED_VARIABLES,
    card_options: DICE_CARD_OPTIONS,
    default_result_embed: DEFAULT_RESULT_EMBED,
    example_preset: EXAMPLE_CUSTOM_PRESET,
    resolve_order: ["button.result_embed", "preset.result_embed", "built-in default"],
    write_via: "stagehand_guild_update(section=dicePresets, merge_from_surface=true)",
    tips: TIPS,
    ...extra,
  };
}

const HelpSchema = z
  .object({
    action: z.string().optional(),
    result_embed: z.unknown().optional(),
    args: z.record(z.unknown()).optional(),
  })
  .passthrough();

/** Local catalog + optional normalize of a draft result_embed (no control-plane call). */
export function diceResultEmbedHelpHandler(args: unknown): ToolResult {
  try {
    const a = HelpSchema.parse(args ?? {});
    const draft = a.result_embed ?? a.args?.result_embed;
    if (draft !== undefined) {
      const normalized = normalizeResultEmbed(draft);
      return okJson(
        helpPayload({
          normalize: normalized,
        })
      );
    }
    return okJson(helpPayload());
  } catch (e) {
    return errText(e instanceof Error ? e.message : String(e));
  }
}
