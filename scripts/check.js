// Validates every command without needing a token: loads them all and
// builds the exact JSON Discord would receive (discord.js validates it).
import { fileURLToPath } from 'node:url';
import { loadCommands } from '../src/lib/loader.js';
import { addXp, xpForNext } from '../src/lib/util.js';

const commands = await loadCommands(fileURLToPath(new URL('../src/commands', import.meta.url)));
let ok = 0;
for (const [name, cmd] of commands) {
  const json = cmd.data.toJSON();
  if (!json.description || json.description.length > 100) throw new Error(`/${name}: description must be 1-100 chars`);
  ok++;
}

// Sanity-check the level maths
const e = { level: 0, xp: 0, total: 0 };
addXp(e, xpForNext(0) + xpForNext(1) + 5);
if (e.level !== 2 || e.xp !== 5) throw new Error('Level maths broken');

console.log(`✅ ${ok} commands valid: ${[...commands.keys()].map((n) => '/' + n).join(' ')}`);
