import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SERVER_INSTRUCTIONS } from "./instructions.js";
import {
  NATIVE_ENGINE_INSTRUCTION_LINES,
  NATIVE_ENGINES_CATALOG,
  mergeAgentInstructions,
  overlayEnginesMap,
  overlayFeatureGuidance,
  withNativeEngines,
} from "./nativeEngines.js";
import { renderPrompt } from "./prompts.js";
import { ENGINE_MAP } from "./tools/engines.js";
import { FLOW_NODE_CATALOG } from "./tools/nodeCatalog.js";
import { SETUP_REQUIREMENTS } from "./tools/sections.js";
import { compactToolList } from "./compactTools.js";

describe("native engines first", () => {
  it("server instructions carry the engine map and diagnose rules", () => {
    assert.match(SERVER_INSTRUCTIONS, /Native engines first/);
    assert.match(SERVER_INSTRUCTIONS, /persistent records → Claims/);
    assert.match(SERVER_INSTRUCTIONS, /Never ask players for internal muse ids/);
    assert.match(SERVER_INSTRUCTIONS, /Flow Store is lightweight orchestration/);
    assert.match(SERVER_INSTRUCTIONS, /HTTP success is not the same/);
    assert.match(SERVER_INSTRUCTIONS, /stagehand_discord edit_message/);
    assert.match(SERVER_INSTRUCTIONS, /Missing MCP exposure/);
    for (const line of NATIVE_ENGINE_INSTRUCTION_LINES) {
      assert.equal(SERVER_INSTRUCTIONS.includes(line), true, line);
    }
  });

  it("catalog overlay keeps live instructions and adds native-engine rules", () => {
    const merged = mergeAgentInstructions(["Call this catalog"]);
    assert.equal(merged[0], "Call this catalog");
    assert.ok(merged.some((line) => line.includes("Native engines first")));
    const payload = withNativeEngines({ source: "live", agent_instructions: ["Keep me"] });
    assert.equal(payload.native_engines, NATIVE_ENGINES_CATALOG);
    assert.ok(payload.agent_instructions.includes("Keep me"));
    assert.ok(payload.native_engines.requirement_map.some((row) => row.engine === "claims"));
    const engines = overlayEnginesMap(
      { compose: ["Prefer Flows to trigger, read, or write other engines."] },
      { compose: ["Native engines first: inspect catalog."] }
    );
    assert.ok((engines.compose as string[]).includes("Native engines first: inspect catalog."));
    assert.ok(Array.isArray(engines.requirement_map));
    const feature = overlayFeatureGuidance(
      { id: "trackers", write_via: ["GET/POST /v1/stagehand/live/guilds/{guild_id}/trackers"], tips: ["Prefer muse_id"] },
      { write_via: ["stagehand_trackers action=list"], tips: ["Trackers own enrollment and numerical state."] }
    );
    assert.deepEqual(feature.write_via, ["stagehand_trackers action=list"]);
    assert.ok((feature.tips as string[]).includes("Trackers own enrollment and numerical state."));
  });

  it("fallback catalog and setup rows no longer send agents to Flow Store or missing tracker tools", () => {
    assert.ok(ENGINE_MAP.compose.some((line) => /Native engines first/.test(line)));
    assert.ok(FLOW_NODE_CATALOG.some((n) => n.type === "tracker_lookup"));
    assert.ok(FLOW_NODE_CATALOG.some((n) => n.type === "tracker_adjust"));
    assert.ok(FLOW_NODE_CATALOG.some((n) => n.type === "api_call"));
    assert.ok(FLOW_NODE_CATALOG.some((n) => n.type === "thread_create"));
    const trackerTips = SETUP_REQUIREMENTS.trackers.tips.join(" ");
    assert.match(trackerTips, /stagehand_catalog|meter_subjects|muse_id/);
    assert.doesNotMatch(
      SETUP_REQUIREMENTS.trackers.discord_first_publish_notes.join(" "),
      /Dedicated MCP CRUD tools are not shipped yet/
    );
    assert.doesNotMatch(SETUP_REQUIREMENTS.claims.tips.join(" "), /Prefer Flows to assign/);
  });

  it("build_flow prompt maps the goal onto native engines first", () => {
    const text = renderPrompt("build_flow", { goal: "enroll a character and show hunger" }).messages[0]
      ?.content.text;
    assert.ok(text);
    assert.match(text!, /Map the goal onto native engines first/);
    assert.match(text!, /never ask players for a muse UUID/);
    assert.match(text!, /Flow Store/);
  });

  it("advertised tools name native engines instead of inventing write paths", () => {
    const byName = Object.fromEntries(compactToolList.map((t) => [t.name, t.description || ""]));
    assert.match(byName.stagehand_catalog || "", /native-engine requirement map/);
    assert.match(byName.stagehand_flows || "", /do not reimplement Claims/);
    assert.match(byName.stagehand_claims || "", /persistent structured records/);
    assert.match(byName.stagehand_trackers || "", /enrollment and numerical state/);
    assert.match(byName.stagehand_discord || "", /simulate a stateful engine card/);
  });
});
