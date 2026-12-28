import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { StagehandClient } from "../client.js";
import { recapsHandler } from "./recaps.js";

function fakeClient(reply: unknown) {
  return {
    resolveGuildId: (g?: string | null) => g || "123",
    postJson: async () => reply,
  } as unknown as StagehandClient;
}

function parse(res: { content?: Array<{ text?: string }> }) {
  return JSON.parse(res.content?.[0]?.text ?? "{}");
}

describe("stagehand_recaps collect", () => {
  for (const action of ["collect", "recap_collect"]) {
    it(`${action} returns the page text as material, never a top-level content key`, async () => {
      const client = fakeClient({
        status: "ready",
        period: "2026-12-27",
        page: 1,
        total_pages: 5,
        content: "### <#1> Thread\n[Dec 27 12:17 AM] Mara: hello",
        content_chars: 46,
        sources_index: [{ thread_id: "1" }],
      });
      const res = await recapsHandler({ action, recap_id: "daily-brew" }, client);
      assert.notEqual(res.isError, true);
      const out = parse(res);
      assert.equal("content" in out, false);
      assert.equal("content_chars" in out, false);
      assert.equal(out.material, "### <#1> Thread\n[Dec 27 12:17 AM] Mara: hello");
      assert.equal(out.material_chars, 46);
      assert.equal(out.total_pages, 5);
      assert.deepEqual(out.sources_index, [{ thread_id: "1" }]);
    });
  }

  it("flags a blank page without a top-level content key", async () => {
    const client = fakeClient({ status: "ready", page: 2, total_pages: 5, content: "", content_chars: 0 });
    const res = await recapsHandler({ action: "collect", recap_id: "daily-brew", page: 2 }, client);
    assert.equal(res.isError, true);
    const out = parse(res);
    assert.equal(out.error, "blank_page");
    assert.equal("content" in out, false);
  });

  it("passes collecting replies through unchanged", async () => {
    const reply = { status: "collecting", retry_after_seconds: 30, job: { period: "2026-12-27" } };
    const res = await recapsHandler({ action: "collect", recap_id: "daily-brew" }, fakeClient(reply));
    assert.deepEqual(parse(res), reply);
  });
});
