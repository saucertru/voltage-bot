import { Events, ActivityType } from 'discord.js';
import { resumeAll } from '../lib/voice.js';

export default {
  name: Events.ClientReady,
  once: true,
  execute(client) {
    console.log(`✅ Logged in as ${client.user.tag} in ${client.guilds.cache.size} server(s).`);
    client.user.setActivity('/help', { type: ActivityType.Watching });
    const giphy = process.env.GIPHY_API_KEY?.trim();
    console.log(giphy ? `🎞️  GIPHY key loaded (ends in …${giphy.slice(-4)})` : '🎞️  No GIPHY_API_KEY found in .env, so tag commands will only use gifs.json');
    resumeAll(client); // start counting VC time for people already in calls
  },
};
