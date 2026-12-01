import { REST, Routes } from 'discord.js';
import { fileURLToPath } from 'node:url';
import { config, requireEnv } from './config.js';
import { loadCommands } from './lib/loader.js';

const token = requireEnv('DISCORD_TOKEN');
const clientId = requireEnv('CLIENT_ID');

const commands = await loadCommands(fileURLToPath(new URL('./commands', import.meta.url)));
const body = [...commands.values()].map((c) => c.data.toJSON());
const rest = new REST().setToken(token);

try {
  if (config.guildId) {
    await rest.put(Routes.applicationGuildCommands(clientId, config.guildId), { body });
    console.log(`✅ Registered ${body.length} commands to server ${config.guildId} (instant).`);
  } else {
    await rest.put(Routes.applicationCommands(clientId), { body });
    console.log(`✅ Registered ${body.length} commands globally (can take up to an hour to appear).`);
  }
} catch (err) {
  console.error('Failed to register commands:', err.message);
  process.exit(1);
}
