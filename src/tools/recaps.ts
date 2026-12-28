import { StagehandApiError, type StagehandClient } from "../client.js";
import { errText, okJson, type ToolResult } from "./types.js";

function asRecord(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return raw as Record<string, unknown>;
}

const ALIASES: Record<string, string> = {
  recap_status: "status",
  recap_collect: "collect",
  recap_publish: "publish",
  recap_retry: "retry",
  recap_config: "config",
  recap_config_set: "config_set",
};

function truthy(raw: unknown): boolean {
  return raw === true || raw === "true" || raw === 1 || raw === "1";
}

function copy(src: Record<string, unknown>, keys: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of keys) {
    if (src[key] !== undefined && src[key] !== "") out[key] = src[key];
  }
  return out;
}

/** Keep each collect page comfortably small for MCP hosts. */
const COLLECT_PAGE_CHARS = 12000;
const COLLECT_PAGE_CHARS_MAX = 16000;

function collectMaxChars(raw: unknown): number {
  const n = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isFinite(n) || n <= 0) return COLLECT_PAGE_CHARS;
  return Math.max(8000, Math.min(COLLECT_PAGE_CHARS_MAX, Math.trunc(n)));
}

/**
 * ChatGPT shows a JSON tool result as `{}` when the payload has a top-level `content` key,
 * so the collected page text is exposed to MCP callers as `material`.
 */
function withoutContentKey(data: Record<string, unknown>): Record<string, unknown> {
  if (!("content" in data)) return data;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (key === "content") out.material = value;
    else if (key === "content_chars") out.material_chars = value;
    else out[key] = value;
  }
  return out;
}

function okJsonCompact(data: Record<string, unknown>): ToolResult {
  return { content: [{ type: "text", text: JSON.stringify(withoutContentKey(data)) }] };
}

function collectLooksBlank(data: Record<string, unknown>): boolean {
  const status = String(data.status || "");
  if (status === "published" || status === "collecting" || status === "waiting") return false;
  const pages = Number(data.total_pages);
  const content = data.content;
  if (Number.isFinite(pages) && pages > 0 && (typeof content !== "string" || !content.trim())) return true;
  return false;
}

/** 409 / 422 / 502 bodies carry `problems` and `next_action` the writer needs — return them as data, flagged. */
export function apiFailure(e: StagehandApiError): ToolResult {
  try {
    const data = JSON.parse(e.body);
    return { ...okJson({ http_status: e.status, ...asRecord(data) }), isError: true };
  } catch {
    return errText(e.message);
  }
}

export async function recapsHandler(args: unknown, client: StagehandClient): Promise<ToolResult> {
  try {
    const top = asRecord(args);
    const a = { ...top, ...asRecord(top.args) };
    const raw = String(a.action || "status").trim().replace(/^stagehand_/, "");
    const action = ALIASES[raw] || raw;
    const guildId = client.resolveGuildId(typeof a.guild_id === "string" ? a.guild_id : null);
    const base = `/v1/stagehand/live/guilds/${guildId}/recaps`;
    const recapId = String(a.recap_id || "").trim();
    const period = String(a.period || "").trim();

    if (action === "status") {
      const query: Record<string, string> = {};
      if (recapId) query.recap_id = recapId;
      if (period) query.period = period;
      return okJson(await client.getJson(base, query));
    }
    if (action === "config") return okJson(await client.getJson(`${base}/config`));
    if (action === "config_set") {
      const cfg = asRecord(a.config);
      const body = Object.keys(cfg).length ? cfg : copy(a, ["recaps", "recap", "replace", "delete"]);
      if (!Object.keys(body).length) return errText("config_set needs recaps:[...], recap:{...} or delete:[ids]");
      return okJson(await client.putJson(`${base}/config`, body));
    }
    if (!["collect", "publish", "retry"].includes(action)) {
      return errText("Unknown action. Use status|collect|publish|retry|config|config_set.");
    }
    if (!recapId) return errText("recap_id required (see action=status)");
    const url = `${base}/${encodeURIComponent(recapId)}/${action}`;
    let body: Record<string, unknown>;
    if (action === "collect") {
      body = copy(a, ["period", "page", "wait_seconds"]);
      body.max_chars = collectMaxChars(a.max_chars);
      if (truthy(a.allow_partial)) body.allow_partial = true;
    } else if (action === "retry") {
      body = copy(a, ["period", "wait_seconds"]);
      if (truthy(a.recollect)) body.recollect = true;
    } else {
      body = copy(a, ["period", "sections", "body"]);
      if (!body.sections && !body.body) return errText("publish needs sections:[{title, entries:[{title, body, sources}]}] or body (markdown)");
      if (truthy(a.force)) body.force = true;
      if (truthy(a.allow_unknown_sources)) body.allow_unknown_sources = true;
    }
    const data = asRecord(await client.postJson(url, body));
    if (action === "collect" && collectLooksBlank(data)) {
      return {
        ...okJsonCompact({
          ...data,
          error: "blank_page",
          detail: "Collect returned a page with no material. Call collect again for the same page; do not treat this as the end of the material.",
        }),
        isError: true,
      };
    }
    return okJsonCompact(data);
  } catch (e) {
    if (e instanceof StagehandApiError && e.status >= 400 && e.status !== 401 && e.status !== 403) return apiFailure(e);
    return errText(e instanceof Error ? e.message : String(e));
  }
}
