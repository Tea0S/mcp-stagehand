import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { StagehandApiError, type StagehandClient } from "../client.js";
import { flowsHandler } from "../compactHandlers.js";

type Call = { method: string; path: string; body?: Record<string, unknown>; query?: Record<string, string> };

function fakeClient(reply: (call: Call) => unknown) {
  const calls: Call[] = [];
  const answer = async (call: Call) => {
    calls.push(call);
    const out = reply(call);
    if (out instanceof Error) throw out;
    return out;
  };
  const client = {
    resolveGuildId: (g?: string | null) => g || "123",
    resolveActorId: (a?: string | null) => a || "456",
    getJson: (path: string, query?: Record<string, string>) => answer({ method: "GET", path, query }),
    postJson: (path: string, body: Record<string, unknown>) => answer({ method: "POST", path, body }),
  } as unknown as StagehandClient;
  return { client, calls };
}

function parse(res: { content?: Array<{ text?: string }> }) {
  return JSON.parse(res.content?.[0]?.text ?? "{}");
}

describe("stagehand_flows run", () => {
  it("POSTs the run body to the live route", async () => {
    const { client, calls } = fakeClient(() => ({ ok: true, status: "completed", requestId: "r1", variables: { total: 3 } }));
    const res = await flowsHandler(
      {
        action: "run",
        flow_id: "hunger feed",
        muse_id: "m-1",
        variables: { amount: 2 },
        args: { request_id: "r1", channel_id: "111", thread_id: "222", wait_seconds: "10", label: "ignored" },
      },
      client
    );
    assert.notEqual(res.isError, true);
    assert.equal(parse(res).status, "completed");
    assert.deepEqual(calls, [
      {
        method: "POST",
        path: "/v1/stagehand/live/guilds/123/flows/hunger%20feed/run",
        body: {
          muse_id: "m-1",
          variables: { amount: 2 },
          request_id: "r1",
          channel_id: "111",
          thread_id: "222",
          wait_seconds: 10,
        },
      },
    ]);
  });

  it("points a 202 running reply at run_status", async () => {
    const { client } = fakeClient(() => ({ ok: false, status: "running", requestId: "r9", flowId: "f" }));
    const out = parse(await flowsHandler({ action: "run", flow_id: "f" }, client));
    assert.equal(out.status, "running");
    assert.match(out.next_action, /action=run_status .*flow_id=f .*request_id=r9/);
  });

  it("run_status polls with wait_seconds", async () => {
    const { client, calls } = fakeClient(() => ({ ok: true, status: "failed", error: { code: "x", message: "y" } }));
    const out = parse(await flowsHandler({ action: "run_status", flow_id: "f", args: { request_id: "a:b", wait_seconds: 5 } }, client));
    assert.equal(out.status, "failed");
    assert.deepEqual(calls[0], {
      method: "GET",
      path: "/v1/stagehand/live/guilds/123/flows/f/run/a%3Ab",
      query: { wait_seconds: "5" },
    });
  });

  it("returns 4xx bodies as flagged data", async () => {
    const body = JSON.stringify({ error: "not_api_flow", detail: "Trigger is not API request" });
    const { client } = fakeClient(() => new StagehandApiError("StageHand API 409", 409, body));
    const res = await flowsHandler({ action: "run", flow_id: "f" }, client);
    assert.equal(res.isError, true);
    assert.deepEqual(parse(res), { http_status: 409, error: "not_api_flow", detail: "Trigger is not API request" });
  });

  it("checks required ids and variables shape before calling", async () => {
    const { client, calls } = fakeClient(() => ({}));
    assert.equal((await flowsHandler({ action: "run" }, client)).isError, true);
    assert.equal((await flowsHandler({ action: "run_status", flow_id: "f" }, client)).isError, true);
    assert.equal((await flowsHandler({ action: "run", flow_id: "f", variables: ["x"] }, client)).isError, true);
    assert.equal(calls.length, 0);
  });
});
