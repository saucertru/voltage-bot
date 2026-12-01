import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export async function loadCommands(dir) {
  const commands = new Map();
  for (const category of readdirSync(dir)) {
    const folder = join(dir, category);
    if (!statSync(folder).isDirectory()) continue;
    for (const file of readdirSync(folder).filter((f) => f.endsWith('.js'))) {
      const { default: cmd } = await import(pathToFileURL(join(folder, file)).href);
      if (!cmd?.data || typeof cmd.execute !== 'function') {
        throw new Error(`${category}/${file} must export default { data, execute }`);
      }
      if (commands.has(cmd.data.name)) throw new Error(`Duplicate command name: ${cmd.data.name}`);
      cmd.category = category;
      commands.set(cmd.data.name, cmd);
    }
  }
  return commands;
}

export async function loadEvents(client, dir) {
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.js'))) {
    const { default: event } = await import(pathToFileURL(join(dir, file)).href);
    const run = (...args) =>
      Promise.resolve(event.execute(...args)).catch((err) => console.error(`[event:${event.name}]`, err));
    client[event.once ? 'once' : 'on'](event.name, run);
  }
}
