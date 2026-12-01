# Discord Bot

An all-in-one bot built with discord.js v14 and slash commands.

| Category | Commands |
|---|---|
| 🛡️ Moderation | `/mute` `/unmute` `/kick` `/ban` `/unban` `/timeout` `/purge` `/warn add·list·remove·clear`, plus a mod log |
| 🎙️ Voice | `/vctime [user]` shows total time in voice channels, rank and top 5 (also on the dashboard) |
| 🎵 Evi | `/eviplaying [user]` shows the song, artist, album art and a progress bar from Evi (evi.wtf) |
| ⭐ Levels | `/rank` `/leaderboard` (members earn XP for chatting, once per minute so spam doesn't count) |
| 🏷️ Tags | `/femboy` `/catboy` `/tomgirl` `/eboy` (pick a user → "@user is a femboy 🎀" with a GIF) |
| 🎫 Tickets | `/ticket setup·close·add·remove` with a "Create Ticket" button, private channels and transcripts |
| 📢 Announce | `/announce` opens a text box, posts a styled embed with optional ping/image |
| 💤 AFK | `/afk [reason]` adds [AFK] to your name, tells people who ping you, clears when you talk |
| 🎲 Fun | `/poll` (native Discord polls) `/8ball` `/roll` `/coinflip` |
| 🛠️ Utility | `/help` `/ping` `/userinfo` `/serverinfo` `/avatar` |
| ⚙️ Config | `/settings view·welcome·welcome-test·welcome-off·levels·levelup-messages` |

Built-in safety: role-hierarchy checks (mods can't punish people above them), per-user cooldowns, no `@everyone` pings from user input, crash-safe saving, and friendly error messages.

## Setup (about 5 minutes)

1. **Install Node.js 18 or newer** from https://nodejs.org.
2. **Create the bot:** go to https://discord.com/developers/applications → *New Application*.
   - **General Information** tab: copy the **Application ID**.
   - **Bot** tab: click *Reset Token* and copy the **token**. Never share it.
3. **Invite it:** *OAuth2 → URL Generator* → tick `bot` and `applications.commands`, then under Bot Permissions tick
   Kick Members, Ban Members, Moderate Members, Manage Messages, Manage Channels, Manage Roles, Mention Everyone, Read Message History, Send Messages, Embed Links, Attach Files, Send Polls, View Channels.
   (Already invited it? Just add the missing permissions to the bot's role in Server Settings → Roles.)
   Open the generated link and add it to your server.
4. **Configure:** in this folder, copy `.env.example` to `.env` and paste in your token and Application ID.
   For testing, also paste your server ID into `GUILD_ID` so commands show up instantly
   (turn on Developer Mode in Discord settings, then right-click your server → *Copy Server ID*).
5. **Run it:**
   ```bash
   npm install
   npm run deploy   # registers the slash commands (rerun whenever you add/change commands)
   npm start
   ```

## Welcome messages

Looks like: yellow bar, **Welcome, @user!!**, member count, username, their avatar, then your message.

1. Developer portal → **Bot** tab → turn on **Server Members Intent**.
2. Set `ENABLE_WELCOME=true` in `.env` and restart.
3. In Discord: `/settings welcome channel:#welcome`
   - Optional `message:` changes the bottom line (default: "Please make sure to read the rules…"). You can use `{user}`, `{server}`, `{count}`, and `\n` for a new line.
   - Optional `ping:True` also pings them above the embed (mentions inside embeds don't notify).
4. `/settings welcome-test` shows you a preview using yourself.

## Tickets

1. Make sure the bot's role has **Manage Channels** and **Manage Roles**.
2. Run `/ticket setup channel:#support staff_role:@Staff` and optionally `category:` (where ticket channels go) and `log_channel:` (where transcripts go).
3. Members click **Create Ticket** → they get a private channel only they, staff and the bot can see. One open ticket per person.
4. Close with the 🔒 button or `/ticket close`. A `.txt` transcript goes to the log channel, then the channel is deleted.
5. Staff can use `/ticket add` / `/ticket remove` to bring people in or out.

For transcripts to include the actual message text, turn on **Message Content Intent** in the portal and set `ENABLE_TRANSCRIPTS=true`.

## Announcements

`/announce channel:#announcements` (optional `ping`, `role`, `image`, `color`) → a text box pops up for the title and message (multi-line, up to 4000 characters) → posted as an embed. Needs **Manage Server**.

## Mute / unmute and mod log

- `/mute user:@someone duration:1h30m reason:spam` uses Discord's built-in timeout, so no mute role is needed. Durations look like `30s`, `10m`, `2h`, `1d` or `1h30m`, up to `28d`.
- `/unmute user:@someone` lifts it early.
- Every kick, ban, unban, mute, unmute, warn and purge is recorded. You can see the log on the dashboard, and you can pick a channel on the dashboard's Settings page to have them posted there as well.

## AFK

`/afk reason:eating` puts `[AFK]` in front of your nickname. Anyone who pings you is told you're away, and it all clears when you send a message.
For the nickname tag, the bot needs **Manage Nicknames**, and its role must be above yours. Server owners can't be renamed by bots.

## Voice time

Time tracking starts automatically and needs no setup. Time in the server's AFK channel and time spent by bots don't count. Time is saved every 5 minutes and when the bot shuts down. See it with `/vctime` or on the dashboard's 🎙️ Voice page, which also shows who's in a call right now and lets you reset times.

## /eviplaying

Evi doesn't have a public API, so the bot reads the song from your **Discord status**, the "Listening to Evi" activity that shows on your profile.
1. In the developer portal, open the **Bot** tab and turn on **Presence Intent**.
2. Set `ENABLE_PRESENCES=true` in `.env` and restart.
3. Make sure Evi is showing on your Discord profile, and that Discord → Settings → Activity Privacy → "Share your detected activities" is on.

If Evi doesn't appear on your Discord profile at all, the bot has nothing to read. This typically happens on phones, which can't set Discord statuses. The command will then say you're not playing anything.

## Web dashboard

Staff log in with their Discord account. Only people with **Manage Server** in a server can manage that server. From the dashboard you can:
- see an overview of members, open tickets, warnings, AFK and top members
- moderate (mute, unmute, kick, ban, unban by user ID), remove warnings, clear AFK, and read the mod log
- close open tickets and post the ticket panel
- view the leaderboard and reset XP
- send announcements
- change welcome, levels, tickets and mod log settings
- edit the GIF lists (bot owner only)

**Turning it on:**
1. In the developer portal, open **OAuth2**, copy the **Client Secret**, and add a Redirect of `http://localhost:3000/callback`. On a host, use your host's address instead, e.g. `https://mybot.up.railway.app/callback`.
2. In `.env`, set `DASHBOARD_ENABLED=true`, `CLIENT_SECRET=...`, and `DASHBOARD_URL=http://localhost:3000` (or your host's address, without `/callback`).
3. Restart the bot and open the URL it prints.

On a host, the dashboard needs a public web address. Railway gives you one (Settings → Networking → Generate Domain). Pterodactyl-style hosts such as Bot-Hosting.net give you an `IP:port` instead. Set `DASHBOARD_URL` to that, e.g. `http://123.45.67.89:25565`. The bot automatically uses the port the host gives it.

## GIFs for the tag commands

You have two options (you can use both):

- **Pick your own GIFs (recommended):** open `gifs.json` and paste GIF links into each list, e.g.
  `"femboy": ["https://media.tenor.com/xxxx.gif", "https://media.giphy.com/media/xxxx/giphy.gif"]`.
  On Tenor or GIPHY, right-click a GIF → *Copy image address* to get a link ending in `.gif`.
  A random one is used each time, and edits apply without restarting.
- **Automatic:** get a free key at https://developers.giphy.com (*Create an App* → *API*), paste it into
  `GIPHY_API_KEY` in `.env`, and restart. Any command with an empty list will search GIPHY (PG-rated only).

To add another tag command, copy `src/commands/tags/eboy.js`, change the word, emoji and colour, then run `npm run deploy`.

## Important: the bot's role position

Discord only lets the bot moderate people whose highest role is **below** the bot's role.
In *Server Settings → Roles*, drag the bot's role above the roles it should moderate.

## Adding your own command

Create a file in any folder under `src/commands/`, e.g. `src/commands/fun/hello.js`:

```js
import { SlashCommandBuilder } from 'discord.js';

export default {
  data: new SlashCommandBuilder().setName('hello').setDescription('Say hi'),
  async execute(interaction) {
    await interaction.reply(`Hi ${interaction.user}!`);
  },
};
```

Then run `npm run check`, `npm run deploy` and restart. The folder name becomes its category in `/help`.

## Hosting 24/7

Your PC has to stay on while `npm start` runs. To keep it online all the time, host it on a VPS or a service
that runs Node apps continuously (e.g. Railway or a cheap VPS with `pm2`). Data is saved in `data/db.json`;
back that file up.
