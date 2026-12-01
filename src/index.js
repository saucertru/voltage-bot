import { Client, GatewayIntentBits, Collection } from 'discord.js';
import { fileURLToPath } from 'node:url';
import { config, requireEnv } from './config.js';
import { loadCommands, loadEvents } from './lib/loader.js';
import { db } from './lib/db.js';
import { stopAll as saveVoiceTime } from './lib/voice.js';

const token = requireEnv('DISCORD_TOKEN');

// Only non-privileged intents by default, so the bot works without extra
// portal settings. Message XP doesn't need message content.
const intents = [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.GuildVoiceStates];
if (config.enableWelcome) intents.push(GatewayIntentBits.GuildMembers);
if (config.enableTranscripts) intents.push(GatewayIntentBits.MessageContent);
if (config.enablePresences) intents.push(GatewayIntentBits.GuildPresences);

const client = new Client({
  intents,
  // Never let user input ping @everyone/@here or roles.
  allowedMentions: { parse: ['users'], repliedUser: false },
});

client.commands = await loadCommands(fileURLToPath(new URL('./commands', import.meta.url)));
client.cooldowns = new Collection();
await loadEvents(client, fileURLToPath(new URL('./events', import.meta.url)));

process.on('unhandledRejection', (err) => console.error('[unhandledRejection]', err));

const shutdown = async () => {
  console.log('Shutting down…');
  saveVoiceTime();
  db.flush();
  await client.destroy();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

if (config.dashboard.enabled) {
  const { startDashboard } = await import('./dashboard/server.js');
  startDashboard(client, {
    clientId: requireEnv('CLIENT_ID'),
    clientSecret: requireEnv('CLIENT_SECRET'),
  });
}

client.login(token).catch((err) => {
  if (err.message?.includes('disallowed intents')) {
    console.error(
      'Login failed: in the developer portal (Bot tab) turn on "Server Members Intent" (for ENABLE_WELCOME) ' +
        '"Message Content Intent" (for ENABLE_TRANSCRIPTS) and/or "Presence Intent" (for ENABLE_PRESENCES), ' +
        'or set those to false in .env.',
    );
  } else if (err.code === 'TokenInvalid') {
    console.error('Login failed: DISCORD_TOKEN is wrong. Reset it in the developer portal and paste the new one.');
  } else {
    console.error('Login failed:', err);
  }
  process.exit(1);
});
