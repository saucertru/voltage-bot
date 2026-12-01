import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';

// Always load the .env next to package.json, no matter which folder the bot is started from.
dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)), quiet: true });

export function requireEnv(name) {
  const value = process.env[name]?.trim();
  if (!value || value.startsWith('paste-')) {
    console.error(`Missing ${name}. Copy .env.example to .env and fill it in.`);
    process.exit(1);
  }
  return value;
}

export const config = {
  guildId: process.env.GUILD_ID?.trim() || null,
  enableWelcome: process.env.ENABLE_WELCOME?.trim().toLowerCase() === 'true',
  enablePresences: process.env.ENABLE_PRESENCES?.trim().toLowerCase() === 'true',
  enableTranscripts: process.env.ENABLE_TRANSCRIPTS?.trim().toLowerCase() === 'true',
  color: 0x5865f2,
  dashboard: {
    enabled: process.env.DASHBOARD_ENABLED?.trim().toLowerCase() === 'true',
    // Hosting panels often give you a port in PORT or SERVER_PORT.
    port: Number(process.env.DASHBOARD_PORT || process.env.PORT || process.env.SERVER_PORT || 3000),
    url: process.env.DASHBOARD_URL?.trim().replace(/\/+$/, '') || null,
  },
  xp: { min: 15, max: 25, cooldownMs: 60_000 },
};
