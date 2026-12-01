import { Events } from 'discord.js';
import { db } from '../lib/db.js';

// If someone deletes a ticket channel by hand, forget about that ticket.
export default {
  name: Events.ChannelDelete,
  execute(channel) {
    if (!channel.guildId) return;
    const g = db.guild(channel.guildId);
    if (g.openTickets[channel.id]) {
      delete g.openTickets[channel.id];
      db.save();
    }
  },
};
