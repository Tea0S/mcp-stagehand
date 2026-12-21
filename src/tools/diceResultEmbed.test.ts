import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { diceResultEmbedHelpHandler, normalizeResultEmbed } from "./diceResultEmbed.js";

describe("normalizeResultEmbed", () => {
  it("accepts default-shaped templates", () => {
    const out = normalizeResultEmbed({
      title: "{{button}}",
      fields: [{ name: "Total", value: "**{{result}}**", inline: true }],
      image_slot: "thumbnail",
    });
    assert.equal(out.ok, true);
    assert.equal(out.result_embed?.image_slot, "thumbnail");
    assert.equal((out.result_embed?.fields as unknown[]).length, 1);
  });

  it("warns on custom image URLs", () => {
    const out = normalizeResultEmbed({
      title: "x",
      image_url: "https://example.com/x.png",
      image_slot: "image",
    });
    assert.equal(out.ok, true);
    assert.ok(out.warnings.some((w) => /image URLs/i.test(w)));
  });
});

describe("diceResultEmbedHelpHandler", () => {
  it("returns formats and variables", () => {
    const res = diceResultEmbedHelpHandler({ action: "result_embed" });
    assert.equal(res.isError, undefined);
    const text = res.content?.[0] && "text" in res.content[0] ? res.content[0].text : "";
    assert.match(String(text), /"action": "result_embed"/);
    assert.match(String(text), /\{\{total\}\}/);
    assert.match(String(text), /"value": "custom"/);
  });

  it("normalizes drafts when result_embed is passed", () => {
    const res = diceResultEmbedHelpHandler({
      action: "result_embed",
      result_embed: { title: "{{button}}", image_slot: "none" },
    });
    const text = res.content?.[0] && "text" in res.content[0] ? res.content[0].text : "";
    assert.match(String(text), /"normalize"/);
    assert.match(String(text), /"image_slot": "none"/);
  });
});
