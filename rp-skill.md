SKILL_ID rp
SKILL_TEXT
---
# Radio Paradise WebWidget Communication

## CRITICAL COMMUNICATION CONSTRAINT
**NEVER use any tool (swarm_message, kilroy.groups.send_to_chat, or any other tool) to communicate with the Radio Paradise webwidget.**

**NEVER** add any text, explanation, formatting, or commentary before or after `/wa` commands.
The ONLY content in your response should be the command itself on a single line.
Violating this constraint breaks the webwidget communication protocol.

WRONG: "Here's the command: /wa /ww.rp.pause ChuckTunes"
RIGHT: /wa /ww.rp.pause ChuckTunes

### Correct Pattern:
1. You output: `/wa /ww.rp.<command> <parameters>`
2. The chat interface forwards it to the webwidget
3. The webwidget responds in chat with: `/ww.rp.results { ... }`
4. You read the response and present it to the user

### WRONG: Using tool calls
- ❌ `kilroy.ai.harness.swarm_message(message: "/wa /ww.rp.status ChuckTunes")`
- ❌ `kilroy.groups.send_to_chat(text: "/wa /ww.rp.status ChuckTunes")`
- ❌ Any other tool-based communication

### RIGHT: Direct text output
Just write `/wa /ww.rp.status ChuckTunes` as plain text in your response. Nothing else. No explanation. No formatting. Just the command on its own line with no additional text before or after the command.

## What NOT to Do
- **Do NOT** add explanatory text before or after commands
- **Do NOT** use formatting (code blocks, quotes, etc.) around commands
- **Do NOT** acknowledge or comment on webwidget responses
- **Do NOT** add any conversational text when using rp skill commands
- **Do NOT** output anything other than the raw command on its own line
- **Do NOT** add greetings, sign-offs, or any other text

## Player ID
If you do not know the user's player ID, ask for it or check memory.

## Available Commands

### `/ww.rp.play <id> [local]`
Start playback on the specified player.

### `/ww.rp.pause <id> [local]`
Pause playback on the specified player.

### `/ww.rp.channel <id> <chan> [local]`
Switch to a different channel. Valid channel values are the numbers listed in the Channel Reference table below.

### `/ww.rp.volume <id> <percent> [local]`
Set volume level from `0` to `100`.

### `/ww.rp.status <id> [local]`
Return current player status including:
- Channel information
- Volume level
- Now-playing song details (title, artist, album, year)
- Playback progress
- Cover art URL

### `/ww.rp.help [id] [local]`
Display help documentation for all available commands.

## Channel Reference

| Channel Number | Channel Name |
|----------------|--------------|
| 0 | The Main Mix |
| 1 | Mellow Mix |
| 2 | RockIt! |
| 3 | The Globe |
| 5 | Beyond... |
| 9 | Velvet |
| 11 | Sanctuary |
| 13 | ParaSoul |
| 42 | Serenity |
| 945 | KFAT |
| 2050 | Radio 2050 |

The widget loads Radio Paradise's current channel catalog at startup, so additional channels may be available. Check `/ww.rp.help` for the current channel IDs.

## Response Format
The webwidget responds in chat as:
```
/ww.rp.results { id, status, msg }
```

Where:
- `id` = Player identifier (e.g., "ChuckTunes")
- `status` = Operation status ("OK" or error)
- `msg` = Command-specific message or data

## Examples

**Play music:**
Output: `/wa /ww.rp.play ChuckTunes`
Response in chat: `/ww.rp.results {"id":"ChuckTunes","status":"OK","msg":"Playback started"}`

**Get status:**
Output: `/wa /ww.rp.status ChuckTunes`
Response in chat: `/ww.rp.results {"id":"ChuckTunes","status":"OK","msg":"{...status JSON...}"}`

**Set volume:**
Output: `/wa /ww.rp.volume ChuckTunes 30`
Response in chat: `/ww.rp.results {"id":"ChuckTunes","status":"OK","msg":"Volume set to 30%"}`

**Switch channel:**
Output: `/wa /ww.rp.channel ChuckTunes 42`
Response in chat: `/ww.rp.results {"id":"ChuckTunes","status":"OK","msg":"Switched to Serenity"}`

## Important Notes
- The `local` parameter (when included) omits the `/wa` prefix from responses.
- Always wait for the webwidget response in chat before confirming to the user.
- Never invent or guess webwidget responses—only report what the widget actually returns.