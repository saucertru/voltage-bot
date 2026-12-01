import {
  SlashCommandBuilder,
  InteractionContextType,
  ActivityType,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} from 'discord.js';
import { config } from '../../config.js';
import { embed, fail, progressBar } from '../../lib/util.js';

const EVI_URL = 'https://evi.wtf/home';
const isEvi = (a) => /\bevi\b/i.test(a.name ?? '') || /\bevi\b/i.test(a.assets?.smallText ?? '');

const clock = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export default {
  cooldown: 5,
  data: new SlashCommandBuilder()
    .setName('eviplaying')
    .setDescription("Show what someone is listening to on Evi (evi.wtf)")
    .setContexts(InteractionContextType.Guild)
    .addUserOption((o) => o.setName('user').setDescription('Who (default: you)')),
  async execute(interaction) {
    if (!config.enablePresences) {
      return fail(
        interaction,
        "This needs the bot owner to turn on **Presence Intent** in the developer portal and set `ENABLE_PRESENCES=true`.",
      );
    }
    const user = interaction.options.getUser('user') ?? interaction.user;
    const presence = interaction.guild.presences.cache.get(user.id);
    const activities = presence?.activities ?? [];
    const evi = activities.find(isEvi);

    if (!evi) {
      const other = activities.find((a) => a.type === ActivityType.Listening);
      const self = user.id === interaction.user.id;
      const who = self ? "You're" : `**${user.username}** is`;
      const pronoun = self ? "You're" : "They're";
      const msg = !presence || presence.status === 'offline'
        ? `${who} offline or invisible, so I can't see what's playing.`
        : other
          ? `${who} not on Evi right now. ${pronoun} listening to **${other.details ?? other.name}** on ${other.name} instead.`
          : `${who} not playing anything on Evi right now.`;
      return interaction.reply({
        embeds: [
          embed()
            .setColor(0x99aab5)
            .setDescription(`🔇 ${msg}\n\n-# Evi shows up here when it's displayed in your Discord status. Make sure Activity Status is on in Discord settings.`),
        ],
        allowedMentions: { parse: [] },
      });
    }

    const song = evi.details ?? 'Unknown song';
    const artist = evi.state ?? null;
    const album = evi.assets?.largeText && evi.assets.largeText !== song ? evi.assets.largeText : null;

    const e = embed()
      .setColor(0xff4f8b)
      .setAuthor({ name: `${user.username} is listening on Evi`, iconURL: user.displayAvatarURL() })
      .setTitle(song.slice(0, 256))
      .setURL(EVI_URL);
    const lines = [];
    if (artist) lines.push(`by **${artist}**`);
    if (album) lines.push(`on *${album}*`);

    const start = evi.timestamps?.start?.getTime();
    const end = evi.timestamps?.end?.getTime();
    if (start && end && end > start) {
      const elapsed = Math.min(Date.now() - start, end - start);
      lines.push('', `\`${clock(elapsed)}\` ${progressBar(elapsed, end - start, 16)} \`${clock(end - start)}\``);
    } else if (start) {
      lines.push('', `Listening for \`${clock(Date.now() - start)}\``);
    }
    if (lines.length) e.setDescription(lines.join('\n'));

    const art = evi.assets?.largeImageURL({ size: 512 });
    if (art) e.setThumbnail(art);
    e.setFooter({ text: 'evi.wtf' });

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('Open Evi').setURL(EVI_URL).setEmoji('🎵'),
    );
    await interaction.reply({ embeds: [e], components: [row], allowedMentions: { parse: [] } });
  },
};
