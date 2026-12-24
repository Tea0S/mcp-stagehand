import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { StagehandClient } from "../client.js";
import { trackersHandler } from "../compactHandlers.js";

type Call = { path: string; query?: Record<string, string> };

function fakeClient() {
  const calls: Call[] = [];
  const client = {
    resolveGuildId: (g?: string | null) => g || "123",
    getJson: async (path: string, query?: Record<string, string>) => {
      calls.push({ path, query });
      return { subjects: [{ muse_id: "m-1" }] };
    },
  } as unknown as StagehandClient;
  return { client, calls };
}

describe("stagehand_trackers meter_subjects", () => {
  it("lists every muse on a meter in one GET with paging/filter args", async () => {
    const { client, calls } = fakeClient();
    const res = await trackersHandler(
      { action: "meter_subjects", meter_id: "spell progress", args: { q: "ada", sort: "updated", limit: 500, junk: "x" } },
      client
    );
    assert.notEqual(res.isError, true);
    assert.deepEqual(calls, [
      {
        path: "/v1/stagehand/live/guilds/123/meters/spell%20progress/subjects",
        query: { q: "ada", sort: "updated", limit: "500" },
      },
    ]);
  });

  it("sends no query when no filters are given", async () => {
    const { client, calls } = fakeClient();
    await trackersHandler({ action: "meter_subjects", meter_id: "hunger" }, client);
    assert.deepEqual(calls, [{ path: "/v1/stagehand/live/guilds/123/meters/hunger/subjects", query: undefined }]);
  });

  it("requires meter_id before calling", async () => {
    const { client, calls } = fakeClient();
    assert.equal((await trackersHandler({ action: "meter_subjects" }, client)).isError, true);
    assert.equal(calls.length, 0);
  });
});
