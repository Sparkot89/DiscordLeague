const { SlashCommandBuilder, ChatInputCommandInteraction } = require('discord.js');
//crear comando de ping
module.exports = {
    name: 'ping',
    description: 'Responde con Pong!',
    async execute(interaction) {

        await interaction.reply(interaction.createdTimestamp - Date.now() + ' ms');
    }
};