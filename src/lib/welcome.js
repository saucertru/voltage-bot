import { EmbedBuilder } from 'discord.js';

export const DEFAULT_WELCOME = 'Please make sure to read the rules before interacting with the community!';

// Matches the style: yellow bar, bold welcome line, member count + username, avatar on the right.
export function buildWelcome(member, settings) {
  const text = (settings.welcomeMessage || DEFAULT_WELCOME)
    .replaceAll('{user}', `${member}`)
    .replaceAll('{server}', member.guild.name)
    .replaceAll('{count}', String(member.guild.memberCount));

  return new EmbedBuilder()
    .setColor(0xf1c40f)
    .setDescription(
      `**Welcome, ${member}!!**\n\n` +
        `**Member Count:** \`${member.guild.memberCount}\`\n` +
        `**Username:** \`${member.user.username}\`\n\n` +
        text,
    )
    .setThumbnail(member.displayAvatarURL({ size: 256 }));
}
