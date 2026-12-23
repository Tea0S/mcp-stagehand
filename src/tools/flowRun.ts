import { StagehandApiError, type StagehandClient } from "../client.js";
import { apiFailure } from "./recaps.js";
import { errText, okJson, type ToolResult } from "./types.js";

export const FLOW_RUN_ACTIONS = ["run", "run_status"] as const;

function asRecord(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return raw as Record<string, unknown>;
}

function str(raw: unknown): string {
  return raw == null ? "" : String(raw).trim();
}

function waitSeconds(raw: unknown): number | undefined {
  if (raw === undefined || raw === null || raw === "") return undefined;
  const n = Number(raw);
  if (!Number.isFinite(n)) throw new Error("wait_seconds must be a number from 0 to 25.");
  return n;
}

/** 202 `running` → tell the caller exactly how to poll. */
function runResult(data: unknown, flowId: string): ToolResult {
  const out = asRecord(data);
  if (out.status !== "running") return okJson(data);
  return okJson({
    ...out,
    next_action: `Still running. Call stagehand_flows action=run_status with flow_id=${flowId} and request_id=${str(out.requestId)} (optional wait_seconds up to 25).`,
  });
}

/** Run a Flow whose trigger is "API request" (api_call), or poll a run that answered 202. */
export async function flowRunHandler(args: unknown, client: StagehandClient): Promise<ToolResult> {
  try {
    const top = asRecord(args);
    const a = { ...top, ...asRecord(top.args) };
    const action = str(a.action);
    const guildId = client.resolveGuildId(typeof a.guild_id === "string" ? a.guild_id : null);
    const flowId = str(a.flow_id ?? a.flowId);
    if (!flowId) return errText('flow_id required (see action=list; the Flow\'s trigger must be "API request").');
    const base = `/v1/stagehand/live/guilds/${guildId}/flows/${encodeURIComponent(flowId)}/run`;
    const requestId = str(a.request_id ?? a.requestId);
    const wait = waitSeconds(a.wait_seconds ?? a.waitSeconds);

    if (action === "run_status") {
      if (!requestId) return errText("request_id required (the requestId from action=run).");
      const query = wait !== undefined ? { wait_seconds: String(wait) } : undefined;
      return runResult(await client.getJson(`${base}/${encodeURIComponent(requestId)}`, query), flowId);
    }

    const body: Record<string, unknown> = {};
    const museId = str(a.muse_id ?? a.museId);
    if (museId) body.muse_id = museId;
    if (a.variables !== undefined && a.variables !== null) {
      if (typeof a.variables !== "object" || Array.isArray(a.variables)) {
        return errText("variables must be an object {name: value} of strings, numbers or booleans, using the Flow's declared inputs.");
      }
      body.variables = a.variables;
    }
    if (requestId) body.request_id = requestId;
    for (const [snake, camel] of [
      ["user_id", "userId"],
      ["channel_id", "channelId"],
      ["thread_id", "threadId"],
    ] as const) {
      const id = str(a[snake] ?? a[camel]);
      if (id) body[snake] = id;
    }
    if (wait !== undefined) body.wait_seconds = wait;
    return runResult(await client.postJson(base, body), flowId);
  } catch (e) {
    if (e instanceof StagehandApiError && e.status >= 400 && e.status !== 401 && e.status !== 403) return apiFailure(e);
    return errText(e instanceof Error ? e.message : String(e));
  }
}
