import test from "node:test";
import assert from "node:assert/strict";
import { BlockPlayer, resolveCoverUrl } from "../block-player.js";

test("resolves episode artwork to the original media and keeps ordinary covers unchanged", () => {
  const base = "https://img.radioparadise.com/";
  assert.equal(resolveCoverUrl("strapi-media/uploads/w_200/episode.jpg", base), "https://vsh-sdata.radioparadise.com/uploads/episode.jpg");
  assert.equal(resolveCoverUrl("covers/m/123.jpg", base), "https://img.radioparadise.com/covers/m/123.jpg");
  assert.equal(resolveCoverUrl("", base), "");
  assert.equal(resolveCoverUrl("https://other.example/strapi-media/uploads/w_200/episode.jpg", base), "https://other.example/strapi-media/uploads/w_200/episode.jpg");
});

class FakeAudio extends EventTarget {
  currentTime = 0;
  paused = true;
  load() { this.dispatchEvent(new Event("loadedmetadata")); }
  async play() { this.paused = false; }
  pause() { this.paused = true; }
}

function fixture(overrides = {}) {
  return {
    url: "https://audio.radioparadise.stream/block.m4a", cue: 125000,
    end_event: "12", length: "200", channel: { title: "The Main Mix" },
    song: {
      0: { event: "11", title: "First", elapsed: 100000, duration: 50000, rating: "7.2" },
      1: { event: "12", title: "Second", elapsed: 150000, duration: 50000, slice_num: "3", type: "M", episode_id: 0 }
    }, ...overrides
  };
}

function setup(request = async () => fixture()) {
  const audio = new FakeAudio();
  const tracks = [];
  const errors = [];
  const player = new BlockPlayer({ audio, request, sessionId: "test-session", onTrack: song => tracks.push(song), onError: error => errors.push(error) });
  return { audio, tracks, errors, player };
}

test("starts at the server cue and selects tracks using media time, not wall time", async () => {
  const { audio, tracks, player } = setup();
  assert.equal(await player.start(0), true);
  assert.equal(audio.currentTime, 125);
  assert.equal(player.position(), 25);
  assert.equal(tracks[0].title, "First");
  assert.equal(tracks[0].listener_rating, "7.2");
  audio.currentTime = 150;
  audio.dispatchEvent(new Event("timeupdate"));
  assert.equal(tracks[1].title, "Second");
  assert.equal(player.position(), 0);
});

test("prefetches and continues using end_event and the last slice", async () => {
  const requests = [];
  const { audio, player, tracks } = setup(async url => {
    requests.push(new URL(url));
    return requests.length === 1 ? fixture() : fixture({ cue: 0, song: { 0: { title: "Next block", elapsed: 0 } } });
  });
  await player.start(0);
  audio.currentTime = 175;
  player.update();
  await player.advance();
  assert.equal(requests[1].searchParams.get("action"), "play");
  assert.equal(requests[1].searchParams.get("event"), "12");
  assert.equal(requests[1].searchParams.get("slice_num"), "3");
  assert.equal(tracks.at(-1).title, "Next block");
  assert.equal(audio.currentTime, 0);
});

test("pause cancels a pending start without starting audio", async () => {
  let resolve;
  const { audio, player } = setup(() => new Promise(done => { resolve = done; }));
  const started = player.start(0);
  player.stop();
  resolve(fixture());
  assert.equal(await started, false);
  assert.equal(audio.paused, true);
});

test("a slow old channel cannot replace a newer channel", async () => {
  let resolve;
  const { audio, player } = setup(url => new URL(url).searchParams.get("chan") === "0"
    ? new Promise(done => { resolve = done; })
    : Promise.resolve(fixture({ url: "https://audio.radioparadise.stream/new.m4a" })));
  const first = player.start(0);
  await player.start(1);
  resolve(fixture());
  assert.equal(await first, false);
  assert.equal(audio.src, "https://audio.radioparadise.stream/new.m4a");
});

test("invalid block responses fail instead of falling back to an unsynchronized stream", async () => {
  const { player } = setup(async () => ({ error: "Unavailable" }));
  await assert.rejects(player.start(0), /invalid playback block/);
  assert.equal(player.active, false);
});

test("uses the requested block codec for start and continuation", async () => {
  const requests = [];
  const { player } = setup(async url => { requests.push(new URL(url)); return fixture(); });
  player.bitrate = 4;
  await player.start(0);
  await player.advance();
  assert.deepEqual(requests.map(url => url.searchParams.get("bitrate")), ["4", "4"]);
});

test("pause cancels a metadata load and ignores late media events", async () => {
  const { audio, player, tracks } = setup();
  audio.load = () => {};
  const started = player.start(0);
  await Promise.resolve();
  await Promise.resolve();
  player.stop();
  audio.dispatchEvent(new Event("loadedmetadata"));
  assert.equal(await started, false);
  assert.equal(audio.paused, true);
  assert.equal(tracks.length, 0);
});

test("a failed prefetch retries at the boundary and reports a terminal error", async () => {
  let requests = 0;
  const { player, errors } = setup(async () => {
    if (++requests > 1) throw new Error("Offline");
    return fixture();
  });
  await player.start(0);
  await player.prefetch();
  await player.advance();
  assert.equal(requests, 3);
  assert.equal(errors[0].message, "Offline");
  assert.equal(player.active, false);
});

test("pause prevents a prefetched continuation from restarting playback", async () => {
  let resolve;
  let requests = 0;
  const { player, audio } = setup(() => ++requests === 1
    ? Promise.resolve(fixture()) : new Promise(done => { resolve = done; }));
  await player.start(0);
  const advancing = player.advance();
  player.stop();
  resolve(fixture({ url: "https://audio.radioparadise.stream/next.m4a" }));
  await advancing;
  assert.equal(audio.paused, true);
  assert.equal(audio.src, fixture().url);
});

test("live streams play without seeking or block prefetch", async () => {
  let requests = 0;
  const { audio, player, tracks, errors } = setup(async () => {
    requests += 1;
    return fixture({ url: "https://stream.radioparadise.com/sanctuary", cue: 0, length: "0", song: [{ title: "Sanctuary", duration: "-1" }] });
  });
  Object.defineProperty(audio, "currentTime", { get: () => 0, set: () => { throw new Error("Live stream is not seekable"); } });
  assert.equal(await player.start(11, "stream"), true);
  assert.equal(audio.paused, false);
  assert.equal(tracks[0].title, "Sanctuary");
  audio.dispatchEvent(new Event("timeupdate"));
  assert.equal(requests, 1);
  assert.equal(player.position(), 0);
  audio.dispatchEvent(new Event("ended"));
  assert.equal(errors[0].message, "Live stream ended");
});

test("episodic blocks use media duration when the API reports zero length", async () => {
  let requests = 0;
  const { audio, player } = setup(async () => { requests += 1; return fixture({ length: 0 }); });
  audio.duration = 200;
  await player.start(2050);
  assert.equal(requests, 1);
  audio.currentTime = 175;
  player.update();
  await player.prefetch();
  assert.equal(requests, 2);
});