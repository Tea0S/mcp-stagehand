import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { flowStateHandler } from "./flowState.js";
import type { StagehandClient } from "../client.js";

describe("flow_state", () => {
  it("repeats store and cooldown query keys", async () => {
    let seen = "";
    const client = {
      resolveGuildId: () => "9",
      getJson: async (path: string) => {
        seen = path;
        return { guildId: "9", store: {}, cooldowns: {} };
      },
    } as unknown as StagehandClient;
    const result = await flowStateHandler({ store: ["daily-m1", "practice-c1"], cooldown: "practice-c1" }, client);
    assert.notEqual(result.isError, true);
    assert.match(seen, /store=daily-m1/);
    assert.match(seen, /store=practice-c1/);
    assert.match(seen, /cooldown=practice-c1/);
  });
});
