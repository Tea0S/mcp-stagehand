import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  FLOW_CARD_BLOCKS,
  FLOW_CARD_STARTERS,
  flowCardHelpHandler,
  flowNodeCardWarnings,
  normalizeFlowCard,
} from "./flowCard.js";

function text(res: ReturnType<typeof flowCardHelpHandler>): string {
  const first = res.content?.[0];
  return first && "text" in first ? String(first.text) : "";
}

describe("normalizeFlowCard", () => {
  it("keeps every block type from its own example", () => {
    const blocks = Object.values(FLOW_CARD_BLOCKS).map((b) => b.example);
    const out = normalizeFlowCard({ accent_color: "#ff6fb5", blocks });
    assert.equal(out.ok, true, JSON.stringify(out));
    assert.equal((out.card?.blocks as unknown[]).length, blocks.length);
  });

  it("every starter is clean", () => {
    for (const [name, starter] of Object.entries(FLOW_CARD_STARTERS)) {
      const out = normalizeFlowCard(starter.card);
      assert.equal(out.ok, true, name);
      assert.deepEqual(out.warnings, [], `${name}: ${out.warnings.join("; ")}`);
    }
  });

  it("drops unknown and empty blocks with a warning", () => {
    const out = normalizeFlowCard({ blocks: [{ type: "poll" }, { type: "text", text: " " }, { type: "divider" }] });
    assert.equal(out.ok, true);
    assert.deepEqual(out.card?.blocks, [{ type: "divider", spacing: "small", visible: true }]);
    assert.ok(out.warnings.some((w) => /unknown type "poll"/.test(w)));
    assert.ok(out.warnings.some((w) => /text is empty/.test(w)));
  });

  it("is an error when nothing usable is left", () => {
    const out = normalizeFlowCard({ blocks: [{ type: "image", url: "" }] });
    assert.equal(out.ok, false);
    assert.equal(normalizeFlowCard({ blocks: "x" }).ok, false);
  });

  it("flags literal mistakes but trusts Variables", () => {
    const out = normalizeFlowCard({
      accent_color: "pink",
      blocks: [
        { type: "meter", value: "lots", max: "0" },
        { type: "meter", value: "{meter_hunger}", max: "{meter_max}" },
        { type: "buttons", items: [{ label: "Wiki", url: "wiki.example.com" }, { label: "Map", url: "{map_url}" }] },
        { type: "text", text: "hi", show_if: { value: "{meter_hunger}", op: "gte", to: "four" } },
        { type: "text", text: "hi", show_if: { value: "{x}", op: "sometimes" } },
      ],
    });
    const all = out.warnings.join("\n");
    assert.match(all, /accent_color "pink"/);
    assert.match(all, /meter value "lots"/);
    assert.match(all, /meter max "0"/);
    assert.match(all, /"wiki.example.com" is not an https/);
    assert.doesNotMatch(all, /map_url/);
    assert.match(all, /needs a number in "to"/);
    assert.match(all, /unknown "sometimes"/);
  });

  it("accepts a string show_if", () => {
    const out = normalizeFlowCard({ blocks: [{ type: "text", text: "⚠️ {meter_warning}", show_if: "{meter_warning}" }] });
    assert.deepEqual((out.card?.blocks as Record<string, unknown>[])[0].show_if, {
      value: "{meter_warning}",
      op: "filled",
      to: "",
    });
  });

  it("muses block keeps named muses only with keys", () => {
    const out = normalizeFlowCard({
      blocks: [
        { type: "muses", keys: "{party_a_key}|{party_b_key}", names: "{party_a_label}|{party_b_label}" },
        { type: "muses", names: "Mira" },
      ],
    });
    const [named, picked] = out.card?.blocks as Record<string, unknown>[];
    assert.equal(named.keys, "{party_a_key}|{party_b_key}");
    assert.equal(picked.keys, undefined);
    assert.ok(out.warnings.some((w) => /names\/owners need keys/.test(w)));
  });
});

describe("flowNodeCardWarnings", () => {
  it("checks cards on message nodes only", () => {
    const bad = { blocks: [{ type: "poll" }] };
    assert.deepEqual(flowNodeCardWarnings({ id: "a", type: "dm", config: { card: bad } }), []);
    const out = flowNodeCardWarnings({ id: "post", type: "channel_message", config: { card: bad, message: "hi" } });
    assert.ok(out.some((w) => /reads config.content/.test(w)));
    assert.ok(out.some((w) => /^Node post card: card has no usable blocks/.test(w)));
  });
});

describe("flowCardHelpHandler", () => {
  it("returns the block reference", () => {
    const body = text(flowCardHelpHandler({ action: "card" }));
    for (const needle of ['"action": "card"', '"meter"', '"spotlight"', '"show_if"', "hunger_status", "level_up"]) {
      assert.ok(body.includes(needle), needle);
    }
  });

  it("returns one starter", () => {
    const body = JSON.parse(text(flowCardHelpHandler({ action: "card", args: { starter: "level_up" } })));
    assert.equal(body.starter, "level_up");
    assert.ok(Array.isArray(body.card.blocks));
    assert.equal(flowCardHelpHandler({ action: "card", starter: "nope" }).isError, true);
  });

  it("checks a draft card", () => {
    const body = JSON.parse(text(flowCardHelpHandler({ action: "card", card: { blocks: [{ type: "heading", text: "Hi" }] } })));
    assert.equal(body.check.ok, true);
  });
});
