import { SlashCommandBuilder, InteractionContextType } from 'discord.js';
import { db } from '../../lib/db.js';
import { embed } from '../../lib/util.js';

export default {
  cooldown: 10,
  data: new SlashCommandBuilder()
    .setName('afk')
    .setDescription("Set yourself AFK. People who ping you will see why you're away")
    .setContexts(InteractionContextType.Guild)
    .addStringOption((o) => o.setName('reason').setDescription('Why you are away').setMaxLength(200)),
  async execute(interaction) {
    const reason = interaction.options.getString('reason') ?? 'AFK';
    const member = interaction.member;
    const g = db.guild(interaction.guildId);
    const entry = { reason, at: Date.now(), nickChanged: false, prevNick: member.nickname };

    // Add an [AFK] tag to their nickname if the bot is allowed to.
    if (member.manageable && !member.displayName.startsWith('[AFK]')) {
      try {
        await member.setNickname(`[AFK] ${member.displayName}`.slice(0, 32), 'AFK');
        entry.nickChanged = true;
      } catch {
        /* no Manage Nicknames permission; that's fine */
      }
    }

    g.afk[interaction.user.id] = entry;
    db.save();
    await interaction.reply({
      embeds: [embed().setColor(0x99aab5).setDescription(`💤 ${interaction.user} is now AFK: **${reason}**\nSend any message to come back.`)],
      allowedMentions: { parse: [] },
    });
  },
};
