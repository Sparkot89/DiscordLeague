const { discord, Client, GatewayIntentBits, Collection, SlashCommandBuilder, ChatInputCommandInteraction } = require('discord.js');
const client = new Client({ intents: 53608447 });
const { initCommands } = require('./handlers/initCommandsHandler');
const { EmbedBuilder } = require('discord.js');
require('dotenv').config();



(async () => {
    client.login(process.env.token)
        .catch(error =>
            console.error('Error logging in:', error));
})();

client.on('interactionCreate', async (interaction) => {
    if (!interaction.isChatInputCommand()) return;
    const command = client.slashCommands.get(interaction.commandName);
    if (!command) return;
    try {
        await command.execute(interaction);
    } catch (error) {
        console.error('Error executing command:', error);
        await interaction.reply({ content: 'There was an error while executing this command!', ephemeral: true });
    }
});


client.slashCommands = new Collection();


client.on('ready', async (a, b, c) => {
    //type hello world in general chat when the bot is ready
    await initCommands(client).then(() => {
        console.log('Comandos inicializados');
    }).catch(error => {
        console.error('Error al inicializar comandos:', error);
    });

    console.log('Ready!');
});


