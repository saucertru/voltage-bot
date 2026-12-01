import { ActionRowBuilder, ButtonBuilder, ButtonStyle, AttachmentBuilder } from 'discord.js';
import { db } from './db.js';
import { config } from '../config.js';
import { embed, ts } from './util.js';

export const ticketButton = (id, label, style, emoji) =>
  new ButtonBuilder().setCustomId(`ticket:${id}`).setLabel(label).setStyle(style).setEmoji(emoji);

export function buildPanel(title, message) {
  return {
    embeds: [
      embed()
        .setTitle(title || '🎫 Support Tickets')
        .setDescription(
          message?.replaceAll('\\n', '\n') ||
            'Need help, want to report someone, or have a question for staff?\nClick the button below to open a private ticket.',
        ),
    ],
    components: [new ActionRowBuilder().addComponents(ticketButton('open', 'Create Ticket', ButtonStyle.Primary, '🎫'))],
  };
}

async function buildTranscript(channel) {
  const all = [];
  let before;
  while (all.length < 2000) {
    const batch = await channel.messages.fetch({ limit: 100, before });
    if (!batch.size) break;
    all.push(...batch.values());
    before = batch.lastKey();
    if (batch.size < 100) break;
  }
  const hidden = config.enableTranscripts ? '' : '(text hidden: turn on Message Content intent + ENABLE_TRANSCRIPTS)';
  return all
    .reverse()
    .map((m) => {
      const time = new Date(m.createdTimestamp).toISOString().replace('T', ' ').slice(0, 19);
      const parts = [m.content || (m.author.bot ? '' : hidden)];
      for (const e of m.embeds) parts.push(`[embed] ${e.title ?? ''} ${e.description ?? ''}`.trim());
      for (const a of m.attachments.values()) parts.push(`[file] ${a.url}`);
      return `[${time}] ${m.author.tag}: ${parts.filter(Boolean).join(' ')}`;
    })
    .join('\n');
}

/**
 * Closes a ticket: saves a transcript to the log channel, forgets the ticket,
 * then deletes the channel after `delayMs`. Returns false if it wasn't an open ticket.
 */
export async function closeTicketChannel(guild, channelId, closedBy, delayMs = 5000) {
  const g = db.guild(guild.id);
  const ticket = g.openTickets[channelId];
  if (!ticket) return false;
  delete g.openTickets[channelId]; // removed first so double-clicks can't close twice
  db.save();

  const channel = guild.channels.cache.get(channelId);
  const logChannel = guild.channels.cache.get(g.settings.tickets?.logChannel);
  if (channel && logChannel?.isTextBased()) {
    try {
      const text = await buildTranscript(channel);
      await logChannel.send({
        embeds: [
          embed()
            .setTitle(`🎫 Ticket #${ticket.number} closed`)
            .addFields(
              { name: 'Opened by', value: `<@${ticket.owner}>`, inline: true },
              { name: 'Closed by', value: `${closedBy.tag ?? closedBy.username}`, inline: true },
              { name: 'Opened', value: ts(ticket.at), inline: true },
            ),
        ],
        files: [new AttachmentBuilder(Buffer.from(text || '(empty)', 'utf8'), { name: `ticket-${ticket.number}.txt` })],
        allowedMentions: { parse: [] },
      });
    } catch (err) {
      console.error('[ticket] transcript failed:', err.message);
    }
  }
  if (channel) setTimeout(() => channel.delete(`Ticket closed by ${closedBy.tag ?? closedBy.username}`).catch(() => {}), delayMs);
  return true;
}
