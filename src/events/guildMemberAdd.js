import { Events } from 'discord.js';
import { db } from '../lib/db.js';
import { buildWelcome } from '../lib/welcome.js';

// Only fires when ENABLE_WELCOME=true (needs the Server Members Intent).
export default {
  name: Events.GuildMemberAdd,
  async execute(member) {
    const { settings } = db.guild(member.guild.id);
    if (!settings.welcomeChannel) return;
    const channel = member.guild.channels.cache.get(settings.welcomeChannel);
    if (!channel?.isTextBased()) return;

    await channel
      .send({
        content: settings.welcomePing ? `${member}` : undefined,
        embeds: [buildWelcome(member, settings)],
        allowedMentions: { users: [member.id] },
      })
      .catch((err) => console.error('[welcome] could not send:', err.message));
  },
};
