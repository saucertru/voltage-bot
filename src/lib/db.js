import { readFileSync, writeFileSync, renameSync, mkdirSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// Tiny JSON store. No native modules, so it installs anywhere.
// Writes are batched and atomic (write temp file, then rename) so a crash
// mid-save can't corrupt your data.
class JsonStore {
  constructor(file) {
    this.file = file;
    this.timer = null;
    this.data = { guilds: {} };
    mkdirSync(dirname(file), { recursive: true });
    if (existsSync(file)) {
      try {
        this.data = JSON.parse(readFileSync(file, 'utf8'));
        this.data.guilds ??= {};
      } catch (err) {
        const backup = `${file}.corrupt-${Date.now()}`;
        console.error(`Couldn't read ${file} (${err.message}). Moved it to ${backup} and started fresh.`);
        renameSync(file, backup);
      }
    }
  }

  guild(id) {
    const g = (this.data.guilds[id] ??= {});
    g.settings ??= {};
    g.warnings ??= {};
    g.xp ??= {};
    g.nextWarnId ??= 1;
    g.openTickets ??= {};
    g.ticketCount ??= 0;
    g.afk ??= {};
    g.modlog ??= [];
    g.voice ??= {};
    return g;
  }

  save() {
    if (this.timer) return;
    this.timer = setTimeout(() => this.flush(), 2000);
  }

  flush() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const tmp = `${this.file}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.data));
    renameSync(tmp, this.file);
  }
}

export const db = new JsonStore(fileURLToPath(new URL('../../data/db.json', import.meta.url)));
