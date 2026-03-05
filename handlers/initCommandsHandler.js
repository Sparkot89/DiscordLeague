const fs = require('fs'); 

module.exports = {
    async initCommands(client) {
        const commandFiles = fs.readdirSync('./commands').filter(file => file.endsWith('.js'));
        for (const file of commandFiles) {
            const command = require(`../commands/${file}`);
            client.slashCommands.set(command.name, command);
        }
        await client.application.commands.set(client.slashCommands.map(cmd => cmd));

    }   
}