import test from "node:test";
import assert from "node:assert/strict";
import { FALLBACK_CHANNELS, normalizeChannels } from "../channels.js";

test("fallback includes all known channels and Sanctuary's stream type", () => {
  assert.deepEqual(FALLBACK_CHANNELS.map(channel => channel.chan), [0, 1, 2, 3, 5, 9, 11, 13, 42, 945, 2050]);
  assert.equal(FALLBACK_CHANNELS.find(channel => channel.chan === 11).type, "stream");
  assert.equal(FALLBACK_CHANNELS.find(channel => channel.chan === 2050).mode, "episodic_radio");
});

test("normalizes catalog IDs and types while skipping invalid and duplicate entries", () => {
  assert.deepEqual(normalizeChannels([
    { chan: "0", title: "Main", type: "block" },
    { chan: "11", title: " Sanctuary ", type: "stream", image: "https://img.radioparadise.com/channels/11.jpg" },
    { chan: "11", title: "Duplicate", type: "block" },
    { chan: "x", title: "Invalid", type: "block" },
    { chan: "99", title: "Unsupported", type: "other" },
    { chan: "2050", title: "Radio 2050", type: "block", modes: { type: "episodic_radio" } }
  ]), [{ chan: 0, title: "Main", type: "block" }, { chan: 11, title: "Sanctuary", type: "stream", image: "https://img.radioparadise.com/channels/11.jpg" }, { chan: 2050, title: "Radio 2050", type: "block", mode: "episodic_radio" }]);
});

test("rejects malformed or incomplete catalogs so the caller can use its fallback", () => {
  for (const catalog of [null, {}, [], [{ chan: "11", title: "Sanctuary", type: "stream" }]]) {
    assert.throws(() => normalizeChannels(catalog), /Invalid channel catalog/);
  }
});