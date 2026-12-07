# Radio Paradise WebWidget

A Kilroy webwidget for Radio Paradise now-playing data and lightweight player control. It shows the current track, cover art, listener rating, recent tracks, channel selector, playback controls, and volume control while participating in the Kilroy webwidget swarm through the master WebWidget SDK.

## Files

- `index.html` - The widget UI and runtime logic.
- `block-player.js` - Cue-based block playback, song timing, and block continuation.
- `channels.js` - Catalog validation and fallback channel definitions.
- `tests/` - Playback and command-routing regression tests (`node --test tests/*.test.mjs`).
- `INTEGRATION_PLAN.md` - Implementation notes and design history.

## How It Works

The widget imports the master SDK from the `kilroy.groups` app:

```javascript
import { initWebWidget } from "/apps/kilroy.utils/lib/kilroy/js/webwidget_sdk.js";
```

It initializes the SDK with `focusBridgeEnabled: true`, receives Kilroy runtime bootstrap values from the URL, and registers `/ww.rp` message filters for slash-command handling.

The info dialog displays `WIDGET_VERSION` and `WIDGET_BUILD` from `index.html`. Increment the version and update the UTC build timestamp when releasing an updated widget; these values do not change automatically when the page reloads.

Radio Paradise API requests use the Kilroy `get_url` webhook. The selector loads Radio Paradise's `/api/list_chan?source=24` catalog at startup, falling back to the known channel list if discovery fails. Playback uses `/api/play`, the same playback API used by Radio Paradise's web player. For block channels, the returned audio URL is loaded directly in an HTML `Audio` object and sought to the server's `cue` (milliseconds). Track changes, ratings, and progress follow the song offsets (`elapsed`, also milliseconds) against `audio.currentTime`, not the computer clock.

At a block boundary, the widget continues with `action=play`, the previous `end_event`, and the last song's episode/slice/type fields. It prefetches continuation metadata near the end of each block. A new play/resume starts at the current live cue. Pause stops audio and cancels pending playback work, but the display keeps following live channel status and wall-clock progress. Channel changes also cancel pending playback work.

The progress row shows elapsed time on the left and total duration on the right. When the progress panel is 260px wide or narrower, it shows only remaining time on the right (for example, `-2:14`). These values follow media position during playback and the live broadcast clock while paused. At compact widths (640px and below), progress and player controls each span the full content width below the artwork, song details, and rating.

The requested block format is 320 kbps AAC, or FLAC when the browser lacks AAC support and supports FLAC. Radio Paradise may limit formats/bitrates for individual channels. Sanctuary is a continuous AAC stream and requires a browser that can decode it; it has no song progress or recent-track list. Radio 2050 is episodic: while playing, the widget shows the episode and its progress; when paused, it shows the channel rather than an unrelated track history. Other block channels do not fall back to continuous streams, which can lag their status by multiple songs.

The channel-wide `nowplaying_list_v2022` endpoint is still polled for recent history and for the live display when audio is not playing. During playback, this polling cannot replace the audio-selected current track. Playback uses a randomly generated, page-session Radio Paradise player ID, separate from the user-configured Kilroy command-routing ID. Playback state, current channel, audio URL, current track metadata, and volume remain exposed through `/ww.rp.status`.

## Adding It To `kilroy.groups/chat_agent_linkshare`

The widget fills its iframe height. Expanded recent tracks occupy the space below the player and scroll internally, with a minimum height measured from the first track row. Collapsing recent tracks removes that row minimum and leaves only the history header. The iframe itself scrolls only when it is too short to fit the player and the currently required history minimum.

Use the Kilroy public web root URL and include the bootstrap placeholder so `kilroy.groups` can inject the widget alias, GUID, auth, routing, and swarm parameters:

```text
/kilroypublic/webwidgets/radio-paradise/index.html?{{bootstrap_args}}
```

To preconfigure the player ID in the URL, append it after the bootstrap args with `&id=...`:

```text
/kilroypublic/webwidgets/radio-paradise/index.html?{{bootstrap_args}}&id=<player-id>
```

Use `&{{bootstrap_args}}` instead of `?{{bootstrap_args}}` only if the URL already has query parameters before the bootstrap placeholder.

Do not point the widget at a local SDK file. The SDK source of truth is the `kilroy.groups` app at:

```text
/apps/kilroy.utils/lib/kilroy/js/webwidget_sdk.js
```

## Player ID

Each running widget instance should have a player ID so slash commands can target one person's player without controlling someone else's music in the same group `-ww` swarm.

The widget resolves its player ID in this order:

1. URL search arg: `id`
2. SDK persistent KV value: `player_id`
3. Empty/unset state

If no ID is set, the heading shows `ID Not Set`. Click it to open a small dialog and save an ID interactively. Pressing Enter in the field saves it. If an ID is already set, the heading shows `[id]`; click it to edit the ID.

An unset/empty player ID or the ID `*` puts the widget in wildcard mode: it accepts every valid Radio Paradise slash command regardless of the target ID in that command. A nonempty ID other than `*` accepts only commands addressed to that ID, compared case-insensitively.

The widget stores the ID with the SDK using the exact key `player_id`:

```javascript
sdk.setKV("player_id", playerId);
sdk.getKV("player_id", "");
```

## Restored Player Settings

The widget also persists channel, volume, and whether playback was active in one SDK KV object using the exact key `player_settings`:

```json
{
  "channel_number": 1,
  "volume_percent": 40,
  "player_state": "playing"
}
```

On page load or reload, the widget attempts to restore `player_settings`. It applies the saved channel and volume first, then attempts to resume playback if `player_state` was `playing`. Browser autoplay policy may still block automatic playback; in that case the widget remains loaded and reports an error state.

## Slash Commands

All commands use the `/ww.rp` namespace. Control/status commands take the target player ID as their first argument. A specifically identified player silently ignores commands for other IDs; an unset or `*` player accepts any target.

| Command | Format | Description |
| --- | --- | --- |
| Play | `/ww.rp.play <id> [local]` | Start playback on player `<id>`. |
| Pause | `/ww.rp.pause <id> [local]` | Pause playback on player `<id>`. |
| Channel | `/ww.rp.channel <id> <chan> [local]` | Switch player `<id>` to channel `<chan>`. |
| Volume | `/ww.rp.volume <id> <percent> [local]` | Set player `<id>` volume to `0` through `100`. |
| Status | `/ww.rp.status <id> [local]` | Return player state, volume, channel, stream URL, and now-playing data. |
| Help | `/ww.rp.help [id] [local]` | Return markdown help for the slash commands. |

Channel values are the same numeric values used by the widget dropdown:

| Value | Channel |
| --- | --- |
| `0` | The Main Mix |
| `1` | Mellow Mix |
| `2` | RockIt! |
| `3` | The Globe |
| `5` | Beyond... |
| `9` | Velvet |
| `11` | Sanctuary |
| `13` | ParaSoul |
| `42` | Serenity |
| `945` | KFAT |
| `2050` | Radio 2050 |

## Responses

Commands respond with `/ww.rp.results` and a JSON object containing `id`, `status`, and `msg`.

By default, responses are prefixed with `/wa` so they route back to the parent/agent swarm:

```text
/wa /ww.rp.results {"id":"kitchen","status":"OK","msg":"Playback paused"}
```

If the final argument is `local`, the widget omits the `/wa` prefix and keeps the response in the local `-ww` swarm:

```text
/ww.rp.results {"id":"kitchen","status":"OK","msg":"Playback paused"}
```

`status` is `OK` or `ERR`. `msg` is a human-readable message for control commands. For `/ww.rp.status`, `msg` is a JSON-stringified object containing the current player status.

Example status `msg` payload:

```json
{
  "id": "kitchen",
  "channel": "The Main Mix",
  "channel_number": 0,
  "stream_url": "https://audio.radioparadise.stream/audio/blocks/0/x/1445/3/b/1445-0.m4a",
  "is_playing": true,
  "player_state": "playing",
  "volume_percent": 30,
  "title": "Song Title",
  "artist": "Artist Name",
  "album": "Album Name",
  "year": "2024",
  "song_id": "12345",
  "listener_rating": "7.8",
  "cover_url": "https://img.radioparadise.com/...",
  "progress": {
    "elapsed": 45,
    "duration": 240
  }
}
```

## Examples

Ask for help:

```text
/ww.rp.help local
```

Pause the player whose confirmed ID is `kitchen`:

```text
/ww.rp.pause kitchen
```

Switch that player to Mellow Mix:

```text
/ww.rp.channel kitchen 1
```

Set that player's volume to 40 percent:

```text
/ww.rp.volume kitchen 40
```

Get that player's status locally:

```text
/ww.rp.status kitchen local
```
