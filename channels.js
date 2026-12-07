export const FALLBACK_CHANNELS = [
  { chan: 0, title: "The Main Mix", type: "block" },
  { chan: 1, title: "Mellow Mix", type: "block" },
  { chan: 2, title: "RockIt!", type: "block" },
  { chan: 3, title: "The Globe", type: "block" },
  { chan: 5, title: "Beyond...", type: "block" },
  { chan: 9, title: "Velvet", type: "block" },
  { chan: 11, title: "Sanctuary", type: "stream", image: "https://img.radioparadise.com/channels/0/11/cover_512x512/0.jpg" },
  { chan: 13, title: "ParaSoul", type: "block" },
  { chan: 42, title: "Serenity", type: "block" },
  { chan: 945, title: "KFAT", type: "block" },
  { chan: 2050, title: "Radio 2050", type: "block", mode: "episodic_radio", image: "https://img.radioparadise.com/channels/0/2050/cover_512x512/0.jpg" }
];

export function normalizeChannels(catalog) {
  if (!Array.isArray(catalog)) throw new Error("Invalid channel catalog");
  const seen = new Set();
  const channels = [];
  for (const entry of catalog) {
    if (!entry || !/^(0|[1-9]\d*)$/.test(String(entry.chan)) || !["block", "stream"].includes(entry.type) || typeof entry.title !== "string" || !entry.title.trim()) continue;
    const chan = Number(entry.chan);
    if (!Number.isSafeInteger(chan) || seen.has(chan)) continue;
    seen.add(chan);
    const channel = { chan, title: entry.title.trim(), type: entry.type };
    if (entry.modes?.type === "episodic_radio") channel.mode = "episodic_radio";
    if (typeof entry.image === "string" && /^https:\/\/img\.radioparadise\.com\//.test(entry.image)) channel.image = entry.image;
    channels.push(channel);
  }
  if (!channels.length || !seen.has(0)) throw new Error("Invalid channel catalog");
  return channels;
}