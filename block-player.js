export function resolveCoverUrl(path, base) {
  if (!path) return "";
  const url = new URL(path, base);
  if (url.hostname === "img.radioparadise.com" && /^\/strapi-media\/uploads\/w_\d+\//.test(url.pathname)) {
    url.hostname = "vsh-sdata.radioparadise.com";
    url.pathname = url.pathname.replace(/^\/strapi-media\/uploads\/w_\d+\//, "/uploads/");
  }
  return url.href;
}

export class BlockPlayer {
  constructor({ audio, request, sessionId, onTrack, onError, bitrate = 3 }) {
    this.audio = audio;
    this.request = request;
    this.sessionId = sessionId;
    this.bitrate = bitrate;
    this.onTrack = onTrack;
    this.onError = onError;
    this.generation = 0;
    this.active = false;
    this.block = null;
    this.track = null;
    this.nextBlock = null;
    this.cancelLoad = null;
    audio.addEventListener("timeupdate", () => this.update());
    audio.addEventListener("ended", () => { void this.advance(); });
    audio.addEventListener("error", () => {
      if (this.active && this.block) this.fail(new Error("Audio playback failed"));
    });
  }

  async fetchBlock(channel, previous) {
    const songs = previous ? this.songs(previous) : [];
    const last = songs[songs.length - 1];
    const url = new URL("https://api.radioparadise.com/api/play");
    const params = {
      event: previous ? previous.end_event : "0",
      elapsed: "1", bitrate: String(this.bitrate), action: previous ? "play" : "start",
      player_id: this.sessionId, info: "true", chan: String(channel),
      audio_type: last?.type || "", source: "24"
    };
    if (previous) {
      if (!previous.end_event) throw new Error("Playback block has no continuation event");
      params.episode_id = last?.episode_id || 0;
      params.slice_num = last?.slice_num || 0;
    }
    Object.entries(params).forEach(([name, value]) => url.searchParams.set(name, String(value)));
    const block = await this.request(url.toString());
    if (block.error || !block.url || !this.songs(block).length || !Number.isFinite(Number(block.cue))) {
      throw new Error("Radio Paradise returned an invalid playback block");
    }
    return block;
  }

  songs(block = this.block) {
    return Object.values(block?.song || {}).sort((left, right) => Number(left.elapsed) - Number(right.elapsed));
  }

  async start(channel, type = "block") {
    this.stop();
    const generation = this.generation;
    this.channel = channel;
    this.isStream = type === "stream";
    this.active = true;
    this.block = null;
    this.track = null;
    try {
      const block = await this.fetchBlock(channel);
      if (!this.isCurrent(generation)) return false;
      return await this.load(block, generation);
    } catch (error) {
      if (!this.isCurrent(generation)) return false;
      this.stop();
      throw error;
    }
  }

  isCurrent(generation) {
    return this.active && generation === this.generation;
  }

  async load(block, generation) {
    this.block = block;
    this.track = null;
    this.nextBlock = null;
    const ready = new Promise((resolve, reject) => {
      const cleanup = () => {
        this.audio.removeEventListener("loadedmetadata", loaded);
        this.audio.removeEventListener("error", failed);
        this.cancelLoad = null;
      };
      const loaded = () => { cleanup(); resolve(true); };
      const failed = () => { cleanup(); reject(new Error("Could not load playback audio")); };
      this.cancelLoad = () => { cleanup(); resolve(false); };
      this.audio.addEventListener("loadedmetadata", loaded);
      this.audio.addEventListener("error", failed);
    });
    this.audio.src = block.url;
    this.audio.load();
    if (!await ready || !this.isCurrent(generation)) return false;
    if (!this.isStream) this.audio.currentTime = Number(block.cue) / 1000;
    await this.audio.play();
    if (!this.isCurrent(generation)) return false;
    this.update();
    return true;
  }

  update() {
    if (!this.active || !this.block) return;
    const position = this.audio.currentTime * 1000;
    const songs = this.songs();
    const song = this.isStream ? songs[0] : songs.filter(candidate => Number(candidate.elapsed) <= position).pop();
    if (song && song !== this.track) {
      this.track = song;
      this.onTrack({
        ...song, listener_rating: song.rating,
        play_time: song.sched_time_millis, cover_med: song.cover_medium,
        channel: this.block.channel, chan: this.channel
      }, (this.block.image_base || "https://img.radioparadise.com/").replace(/^\/\//, "https://"));
    }
    const blockDuration = Number(this.block.length) > 0 ? Number(this.block.length) : this.audio.duration;
    if (!this.isStream && Number.isFinite(blockDuration) && blockDuration > 0 && blockDuration * 1000 - position <= 30000) this.prefetch();
  }

  position() {
    return this.track && !this.isStream ? Math.max(0, this.audio.currentTime - Number(this.track.elapsed) / 1000) : 0;
  }

  prefetch() {
    if (!this.nextBlock) {
      this.nextBlock = this.fetchBlock(this.channel, this.block)
        .then(block => ({ block }), error => ({ error }));
    }
    return this.nextBlock;
  }

  async advance() {
    if (!this.active || !this.block || this.advancing) return;
    if (this.isStream) {
      this.fail(new Error("Live stream ended"));
      return;
    }
    const generation = this.generation;
    this.advancing = true;
    try {
      let next = await this.prefetch();
      if (!this.isCurrent(generation)) return;
      if (next.error) next = { block: await this.fetchBlock(this.channel, this.block) };
      if (!this.isCurrent(generation)) return;
      await this.load(next.block, generation);
    } catch (error) {
      if (this.isCurrent(generation)) this.fail(error);
    } finally {
      if (generation === this.generation) this.advancing = false;
    }
  }

  stop() {
    this.generation += 1;
    this.active = false;
    this.advancing = false;
    if (this.cancelLoad) this.cancelLoad();
    this.audio.pause();
    this.nextBlock = null;
  }

  fail(error) {
    this.stop();
    this.onError(error);
  }
}